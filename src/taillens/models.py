"""Flagship TailLens models: Volatility-scaled HAR-ML + Adaptive Conformal Inference (ACI).

Architecture:
- Stage 1 (Volatility scale): LightGBM trained on log(r_t^2 + eps) using strictly lagged
  HAR volatility, downside semi-vol, leverage, VIX/VRP, rates, correlation-flip, and
  Absorption Ratio features. Converted to unbiased conditional variance via Duan's
  non-parametric smearing estimator (zero Gaussian assumption).
- Stage 2 (Tail shape): Filtered empirical quantile & ES on trailing standardized
  residuals z_t = r_t / sigma_hat_t (model `har_ml`, ablation without ACI).
- Stage 3 (Online adaptation): Adaptive Conformal Inference (Gibbs & Candes, 2021)
  adjusts target miscoverage alpha_t online after breaches (model `har_ml_aci`).
- Explainability: Exact LightGBM TreeSHAP contributions (pred_contrib=True) comparing
  the forecast day against the trailing baseline mean.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd

from taillens.baselines import RiskForecast
from taillens.calibration import AdaptiveConformalState, AgAciEnsemble, quantile_and_es
from taillens.features import FEATURE_LABELS, build_features


@dataclass
class HarMlBundle:
    har_ml: RiskForecast
    har_ml_aci: RiskForecast
    har_ml_agaci: RiskForecast
    feature_names: list[str]
    latest_shap: list[dict[str, Any]]
    latest_vol_baseline_pct: float | None
    latest_vol_forecast_pct: float | None
    latest_alpha_eff: float | None
    aci_alpha_path: pd.Series


def _train_lgb_vol(
    X_train: np.ndarray,
    y_train: np.ndarray,
    r2_train: np.ndarray,
    cfg: dict[str, Any],
    seed: int,
) -> tuple[lgb.Booster, float]:
    n_samples = len(X_train)
    params = {
        "objective": "regression",
        "metric": "l2",
        "learning_rate": float(cfg.get("learning_rate", 0.04)),
        "max_depth": int(cfg.get("max_depth", 3)),
        "num_leaves": int(cfg.get("num_leaves", 7)),
        "min_child_samples": min(int(cfg.get("min_child_samples", 80)), max(25, n_samples // 15)),
        "subsample": float(cfg.get("subsample", 0.8)),
        "subsample_freq": 1,
        "colsample_bytree": float(cfg.get("colsample_bytree", 0.75)),
        "reg_alpha": float(cfg.get("reg_alpha", 1.0)),
        "reg_lambda": float(cfg.get("reg_lambda", 10.0)),
        "seed": int(seed),
        "deterministic": True,
        "force_row_wise": True,
        "verbosity": -1,
        "n_jobs": 1,
    }
    dtrain = lgb.Dataset(X_train, label=y_train, free_raw_data=False)
    booster = lgb.train(
        params,
        dtrain,
        num_boost_round=int(cfg.get("n_estimators", 90)),
    )
    # Duan non-parametric smearing factor to remove Jensen's bias exp(E[log RV]) -> E[r^2]
    pred_log = np.clip(booster.predict(X_train), -18.0, -2.0)
    raw_var = np.exp(pred_log)
    ratios = r2_train / np.maximum(raw_var, 1e-10)
    smear = float(np.clip(np.mean(np.minimum(ratios, np.quantile(ratios, 0.99))), 0.5, 4.0))
    return booster, smear


def forecast_har_ml_multi_alpha(
    returns: pd.Series,
    alphas: list[float],
    cfg: dict[str, Any],
    seed: int = 20261231,
    context: pd.DataFrame | None = None,
    returns_core: pd.DataFrame | None = None,
    include_cross_asset: bool = True,
) -> dict[float, HarMlBundle]:
    """Fit LightGBM HAR-ML volatility + TreeSHAP ONCE and run conformal layers across all alphas."""
    feats = build_features(
        returns,
        context=context,
        returns_core=returns_core,
        include_cross_asset=include_cross_asset,
    )
    feature_names = list(feats.columns)
    X_all = feats.to_numpy(dtype=float)
    r_all = returns.to_numpy(dtype=float)
    r2_all = r_all * r_all
    eps = 1e-8
    # Noise-reduced 5-day realized variance target (Corsi 2009 HAR spirit).
    # STRICTLY CAUSAL: during refit at day t, only rows i with i + rv_h <= t (labels <= t-1) are used.
    rv_h = 5
    n = len(returns)
    rv5_fwd = np.full(n, np.nan)
    for i in range(n - rv_h + 1):
        rv5_fwd[i] = float(np.mean(r2_all[i : i + rv_h]))
    y_all = np.log(rv5_fwd + eps)

    refit_every = int(cfg.get("refit_every", 63))
    min_train = min(int(cfg.get("min_train_days", 750)), max(300, n // 3))
    max_train = int(cfg.get("max_train_days", 2000))
    res_window = int(cfg.get("residual_window", 500))

    valid_feat = np.all(np.isfinite(X_all), axis=1) & np.isfinite(r_all)
    valid_indices = np.flatnonzero(valid_feat)
    if len(valid_indices) < min_train + 50:
        raise ValueError(
            f"Not enough complete feature rows ({len(valid_indices)}) for HAR-ML; "
            f"need at least {min_train + 50}."
        )
    start_idx = int(valid_indices[min_train])

    sigma_arr = np.full(n, np.nan)
    z_arr = np.full(n, np.nan)
    # Per-alpha conformal buffers (strictly decoupled so alphas never interact)
    per_a: dict[float, dict[str, Any]] = {}
    for a in alphas:
        gamma = float(cfg.get("aci_gamma_01", 0.008)) if a <= 0.02 else float(cfg.get("aci_gamma_05", 0.025))
        per_a[a] = {
            "var_ml": np.full(n, np.nan),
            "es_ml": np.full(n, np.nan),
            "var_aci": np.full(n, np.nan),
            "es_aci": np.full(n, np.nan),
            "var_agaci": np.full(n, np.nan),
            "es_agaci": np.full(n, np.nan),
            "aci_alpha": np.full(n, np.nan),
            "agaci_alpha": np.full(n, np.nan),
            "aci": AdaptiveConformalState.create(target_alpha=a, gamma=gamma),
            "agaci": AgAciEnsemble.create(target_alpha=a),
        }

    booster: lgb.Booster | None = None
    smear = 1.0
    last_train_end = -1
    block_preds = np.full(n, np.nan)

    for t in range(start_idx, n):
        if not valid_feat[t]:
            continue

        if booster is None or (t - last_train_end) >= refit_every:
            tr_end = max(0, t - rv_h + 1)
            tr_mask = valid_feat[:tr_end] & np.isfinite(y_all[:tr_end])
            tr_idx = np.flatnonzero(tr_mask)
            if len(tr_idx) > max_train:
                tr_idx = tr_idx[-max_train:]
            booster, smear = _train_lgb_vol(
                X_all[tr_idx], y_all[tr_idx], rv5_fwd[tr_idx], cfg=cfg, seed=seed
            )
            last_train_end = t

            block_end = min(t + refit_every, n)
            b_idx = np.flatnonzero(valid_feat[t:block_end]) + t
            if len(b_idx) > 0:
                block_preds[b_idx] = np.clip(booster.predict(X_all[b_idx]), -18.0, -2.0)

            if np.sum(np.isfinite(z_arr[:t])) < 60:
                p_tr = np.clip(booster.predict(X_all[tr_idx]), -18.0, -2.0)
                s_tr = np.sqrt(np.maximum(smear * np.exp(p_tr), 1e-10))
                z_arr[tr_idx] = np.clip(r_all[tr_idx] / s_tr, -12.0, 12.0)

        pred_log_t = float(block_preds[t])
        sig_t = float(np.sqrt(max(smear * np.exp(pred_log_t), 1e-10)))
        sigma_arr[t] = sig_t

        past_z = z_arr[:t]
        past_z = past_z[np.isfinite(past_z)]
        if len(past_z) > res_window:
            past_z = past_z[-res_window:]

        for a in alphas:
            st = per_a[a]
            aci: AdaptiveConformalState = st["aci"]
            agaci: AgAciEnsemble = st["agaci"]

            q_var_s, q_es_s = quantile_and_es(past_z, a, a)
            q_var_a, q_es_a = quantile_and_es(past_z, aci.current_alpha, a)
            cur_ag_alpha = agaci.current_alpha
            q_var_ag, q_es_ag = quantile_and_es(past_z, cur_ag_alpha, a)

            v_ml = max(q_var_s * sig_t, 1e-6)
            e_ml = max(q_es_s * sig_t, v_ml)
            st["var_ml"][t] = v_ml
            st["es_ml"][t] = e_ml

            v_aci = max(q_var_a * sig_t, 1e-6)
            e_aci = max(q_es_a * sig_t, v_aci)
            st["var_aci"][t] = v_aci
            st["es_aci"][t] = e_aci
            st["aci_alpha"][t] = aci.current_alpha

            v_ag = max(q_var_ag * sig_t, 1e-6)
            e_ag = max(q_es_ag * sig_t, v_ag)
            st["var_agaci"][t] = v_ag
            st["es_agaci"][t] = e_ag
            st["agaci_alpha"][t] = cur_ag_alpha

            # Strictly causal update AFTER emitting day-t forecast
            aci.update(r_all[t], v_aci)
            agaci.step_experts_and_update(r_all[t], sig_t, past_z)

        z_arr[t] = float(np.clip(r_all[t] / sig_t, -12.0, 12.0))

    # Exact TreeSHAP contributions for latest valid forecast vs trailing 250-day baseline
    latest_shap: list[dict[str, Any]] = []
    latest_vol_baseline_pct: float | None = None
    latest_vol_forecast_pct: float | None = None
    valid_pred = np.flatnonzero(np.isfinite(sigma_arr))
    last_t: int | None = None
    if booster is not None and len(valid_pred) > 0:
        last_t = int(valid_pred[-1])
        latest_vol_forecast_pct = round(float(sigma_arr[last_t] * 100.0), 3)
        recent_slice = valid_pred[-min(len(valid_pred), 250) :]
        latest_vol_baseline_pct = round(float(np.mean(sigma_arr[recent_slice]) * 100.0), 3)

        contrib_last = booster.predict(X_all[last_t : last_t + 1], pred_contrib=True)[0]
        contrib_base = np.mean(booster.predict(X_all[recent_slice], pred_contrib=True), axis=0)
        deltas = contrib_last[:-1] - contrib_base[:-1]
        for j, fname in enumerate(feature_names):
            latest_shap.append(
                {
                    "feature": fname,
                    "label": FEATURE_LABELS.get(fname, fname),
                    "value": round(float(X_all[last_t, j]), 5),
                    "baseline_value": round(float(np.mean(X_all[recent_slice, j])), 5),
                    "log_var_contrib": round(float(deltas[j]), 4),
                    "approx_vol_pct_effect": round(float((np.exp(0.5 * deltas[j]) - 1.0) * 100.0), 2),
                }
            )
        latest_shap.sort(key=lambda d: abs(d["log_var_contrib"]), reverse=True)

    idx = returns.index
    out: dict[float, HarMlBundle] = {}
    for a in alphas:
        st = per_a[a]
        latest_alpha_eff = round(float(st["agaci_alpha"][last_t]), 5) if last_t is not None else None
        out[a] = HarMlBundle(
            har_ml=RiskForecast(
                model_id="har_ml",
                var=pd.Series(st["var_ml"], index=idx),
                es=pd.Series(st["es_ml"], index=idx),
                vol=pd.Series(sigma_arr, index=idx),
            ),
            har_ml_aci=RiskForecast(
                model_id="har_ml_aci",
                var=pd.Series(st["var_aci"], index=idx),
                es=pd.Series(st["es_aci"], index=idx),
                vol=pd.Series(sigma_arr, index=idx),
                extra={"alpha_eff": pd.Series(st["aci_alpha"], index=idx)},
            ),
            har_ml_agaci=RiskForecast(
                model_id="har_ml_agaci",
                var=pd.Series(st["var_agaci"], index=idx),
                es=pd.Series(st["es_agaci"], index=idx),
                vol=pd.Series(sigma_arr, index=idx),
                extra={"alpha_eff": pd.Series(st["agaci_alpha"], index=idx)},
            ),
            feature_names=feature_names,
            latest_shap=latest_shap,
            latest_vol_baseline_pct=latest_vol_baseline_pct,
            latest_vol_forecast_pct=latest_vol_forecast_pct,
            latest_alpha_eff=latest_alpha_eff,
            aci_alpha_path=pd.Series(st["agaci_alpha"], index=idx),
        )
    return out


def forecast_har_ml_bundle(
    returns: pd.Series,
    alpha: float,
    cfg: dict[str, Any],
    seed: int = 20261231,
    context: pd.DataFrame | None = None,
    returns_core: pd.DataFrame | None = None,
    include_cross_asset: bool = True,
) -> HarMlBundle:
    """Run strictly walk-forward HAR-ML volatility + filtered residual + ACI/AgACI backtest."""
    return forecast_har_ml_multi_alpha(
        returns=returns,
        alphas=[alpha],
        cfg=cfg,
        seed=seed,
        context=context,
        returns_core=returns_core,
        include_cross_asset=include_cross_asset,
    )[alpha]
