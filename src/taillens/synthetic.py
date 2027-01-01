"""Synthetic Truth Lab v4: 5 seeded mathematical worlds with known true VaR & ES.

Tests all 7 estimators (incl. asymmetric GJR-GARCH-t and parameter-free HAR-ML + AgACI)
against exact analytical / Monte-Carlo conditional VaR & ES at FRTB 97.5% (alpha=0.025)
and legacy 99% (alpha=0.01) using FZ0 joint loss + MAE vs. oracle truth.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from taillens.baselines import (
    forecast_ewma,
    forecast_garch_t_multi_alpha,
    forecast_gjr_garch_t_multi_alpha,
    forecast_historical_sim,
    forecast_normal_rolling,
    normal_es_factor,
    student_t_factors,
)
from taillens.config import load_config
from taillens.models import forecast_har_ml_multi_alpha
from taillens.stats import evaluate_series


@dataclass
class SyntheticWorld:
    world_id: str
    label: str
    description: str
    hypothesis: str
    returns: pd.Series
    true_var_01: pd.Series
    true_es_01: pd.Series
    true_var_025: pd.Series
    true_es_025: pd.Series


def _make_dates(n_days: int, start: str = "2015-01-01") -> pd.DatetimeIndex:
    return pd.bdate_range(start=start, periods=n_days)


def generate_synthetic_worlds(n_days: int = 3000, seed: int = 20261231) -> list[SyntheticWorld]:
    rng = np.random.default_rng(seed)
    idx = _make_dates(n_days)
    z01_n, es01_n = -float(stats.norm.ppf(0.01)), normal_es_factor(0.01)
    z025_n, es025_n = -float(stats.norm.ppf(0.025)), normal_es_factor(0.025)

    worlds: list[SyntheticWorld] = []

    # 1. IID Gaussian control
    sig1 = 0.01
    r1 = rng.normal(0.0, sig1, size=n_days)
    worlds.append(
        SyntheticWorld(
            world_id="iid_gaussian",
            label="IID Gaussian (Control)",
            description="Calm bell-curve daily returns with constant 1.0% daily volatility.",
            hypothesis="Sanity check: Parametric Normal VaR/ES should pass Kupiec, Christoffersen & FZ0 cleanly.",
            returns=pd.Series(r1, index=idx),
            true_var_01=pd.Series(np.full(n_days, z01_n * sig1), index=idx),
            true_es_01=pd.Series(np.full(n_days, es01_n * sig1), index=idx),
            true_var_025=pd.Series(np.full(n_days, z025_n * sig1), index=idx),
            true_es_025=pd.Series(np.full(n_days, es025_n * sig1), index=idx),
        )
    )

    # 2. Student-t Fat Tails (df = 4)
    nu2 = 4.0
    sig2 = 0.012
    scale2 = np.sqrt((nu2 - 2.0) / nu2)
    r2 = rng.standard_t(df=nu2, size=n_days) * scale2 * sig2
    v01_t, e01_t = student_t_factors(nu2, 0.01)
    v025_t, e025_t = student_t_factors(nu2, 0.025)
    worlds.append(
        SyntheticWorld(
            world_id="student_t_fat_tail",
            label="Fat-Tail Student-t (df=4)",
            description="Same variance as a calm market, but extreme crashes occur far more often.",
            hypothesis="Normal VaR/ES under-estimates heavy tails; Student-t & AgACI adapt cleanly.",
            returns=pd.Series(r2, index=idx),
            true_var_01=pd.Series(np.full(n_days, v01_t * sig2), index=idx),
            true_es_01=pd.Series(np.full(n_days, e01_t * sig2), index=idx),
            true_var_025=pd.Series(np.full(n_days, v025_t * sig2), index=idx),
            true_es_025=pd.Series(np.full(n_days, e025_t * sig2), index=idx),
        )
    )

    # 3. GARCH(1,1)-t Volatility Clustering
    nu3 = 5.0
    scale3 = np.sqrt((nu3 - 2.0) / nu3)
    omega, a1, b1 = 2.0e-6, 0.09, 0.89
    r3 = np.zeros(n_days)
    sig3 = np.zeros(n_days)
    cur_v = omega / (1.0 - a1 - b1)
    for t in range(n_days):
        sig3[t] = np.sqrt(cur_v)
        innov = rng.standard_t(df=nu3) * scale3
        r3[t] = sig3[t] * innov
        cur_v = omega + a1 * (r3[t] ** 2) + b1 * cur_v
    v01_g, e01_g = student_t_factors(nu3, 0.01)
    v025_g, e025_g = student_t_factors(nu3, 0.025)
    worlds.append(
        SyntheticWorld(
            world_id="garch_clustering",
            label="GARCH(1,1)-t Volatility Clustering",
            description="Calm periods alternate with self-reinforcing storm regimes (real-market analog).",
            hypothesis="Static Historical Simulation & Normal lag storms and fail Christoffersen independence.",
            returns=pd.Series(r3, index=idx),
            true_var_01=pd.Series(v01_g * sig3, index=idx),
            true_es_01=pd.Series(e01_g * sig3, index=idx),
            true_var_025=pd.Series(v025_g * sig3, index=idx),
            true_es_025=pd.Series(e025_g * sig3, index=idx),
        )
    )

    # 4. Regime-Switching Correlation Flip (60/40 portfolio)
    r4 = np.zeros(n_days)
    sig4 = np.zeros(n_days)
    w_eq, w_bd = 0.6, 0.4
    for t in range(n_days):
        stressed = (t // 500) % 2 == 1
        s_eq = 0.016 if stressed else 0.010
        s_bd = 0.011 if stressed else 0.006
        rho = 0.65 if stressed else -0.45
        z_a, z_b = rng.normal(), rng.normal()
        e_eq = s_eq * z_a
        e_bd = s_bd * (rho * z_a + np.sqrt(1.0 - rho * rho) * z_b)
        r4[t] = w_eq * e_eq + w_bd * e_bd
        var_p = (w_eq * s_eq) ** 2 + (w_bd * s_bd) ** 2 + 2 * w_eq * w_bd * rho * s_eq * s_bd
        sig4[t] = np.sqrt(var_p)
    worlds.append(
        SyntheticWorld(
            world_id="correlation_flip",
            label="Correlation Flip (2022 Analog)",
            description="Every 500 days, equity-bond correlation flips from -0.45 (hedge) to +0.65 (double hit).",
            hypothesis="Models relying on long calm lookbacks miss sudden loss of diversification.",
            returns=pd.Series(r4, index=idx),
            true_var_01=pd.Series(z01_n * sig4, index=idx),
            true_es_01=pd.Series(es01_n * sig4, index=idx),
            true_var_025=pd.Series(z025_n * sig4, index=idx),
            true_es_025=pd.Series(es025_n * sig4, index=idx),
        )
    )

    # 5. Jump-Diffusion Flash Crash (unforecastable gap shocks)
    sig5 = 0.009
    jump_prob = 0.008
    jumps = rng.binomial(1, jump_prob, size=n_days)
    jump_sizes = np.where(jumps == 1, rng.normal(-0.06, 0.015, size=n_days), 0.0)
    r5 = rng.normal(0.0, sig5, size=n_days) + jump_sizes
    mc = rng.normal(0.0, sig5, size=400_000) + np.where(
        rng.binomial(1, jump_prob, size=400_000) == 1, rng.normal(-0.06, 0.015, size=400_000), 0.0
    )
    q01_mc = float(np.quantile(mc, 0.01))
    es01_mc = float(np.mean(mc[mc <= q01_mc]))
    q025_mc = float(np.quantile(mc, 0.025))
    es025_mc = float(np.mean(mc[mc <= q025_mc]))
    worlds.append(
        SyntheticWorld(
            world_id="jump_diffusion",
            label="Jump-Diffusion Flash Crash",
            description="Calm Gaussian days punctuated by random unannounced -6% average gap crashes.",
            hypothesis="Honesty test: ALL backward-looking & ML models miss instantaneous jump magnitude.",
            returns=pd.Series(r5, index=idx),
            true_var_01=pd.Series(np.full(n_days, -q01_mc), index=idx),
            true_es_01=pd.Series(np.full(n_days, -es01_mc), index=idx),
            true_var_025=pd.Series(np.full(n_days, -q025_mc), index=idx),
            true_es_025=pd.Series(np.full(n_days, -es025_mc), index=idx),
        )
    )
    return worlds


def evaluate_synthetic_suite(cfg: dict[str, Any] | None = None) -> dict[str, Any]:
    cfg = cfg or load_config()
    syn_cfg = cfg["synthetic_dgps"]
    worlds = generate_synthetic_worlds(n_days=int(syn_cfg["n_days"]), seed=int(syn_cfg["seed"]))
    har_cfg = dict(cfg["har_ml"])
    har_cfg["min_train_days"] = 600
    har_cfg["refit_every"] = 126
    har_cfg["n_estimators"] = 80
    alphas = [0.025, 0.01]

    worlds_by_alpha: dict[float, list[dict[str, Any]]] = {a: [] for a in alphas}
    for w in worlds:
        r = w.returns
        garch_map = forecast_garch_t_multi_alpha(r, alphas=alphas, window=750, refit_every=42)
        gjr_map = forecast_gjr_garch_t_multi_alpha(r, alphas=alphas, window=750, refit_every=42)
        bundle_map = forecast_har_ml_multi_alpha(
            r, alphas=alphas, cfg=har_cfg, seed=int(syn_cfg["seed"]), include_cross_asset=False
        )

        for a in alphas:
            b_norm = forecast_normal_rolling(r, alpha=a, window=250)
            b_hs = forecast_historical_sim(r, alpha=a, window=250)
            b_ewma = forecast_ewma(r, alpha=a, lam=0.94)
            b_garch = garch_map[a]
            b_gjr = gjr_map[a]
            bundle = bundle_map[a]
            all_fc = [b_norm, b_hs, b_ewma, b_garch, b_gjr, bundle.har_ml, bundle.har_ml_agaci]

            common = pd.Series(True, index=r.index)
            for fc in all_fc:
                common &= fc.var.notna() & fc.es.notna()

            tv_ser = w.true_var_025 if a == 0.025 else w.true_var_01
            te_ser = w.true_es_025 if a == 0.025 else w.true_es_01

            oracle_metrics = evaluate_series(r.loc[common], tv_ser.loc[common], te_ser.loc[common], alpha=a)
            oracle_metrics["model_id"] = "oracle_true"
            oracle_metrics["mae_vs_true_var_bps"] = 0.0
            oracle_metrics["mae_vs_true_es_bps"] = 0.0
            oracle_metrics["mean_bias_bps"] = 0.0

            models_out: list[dict[str, Any]] = [oracle_metrics]
            true_v = tv_ser.loc[common].to_numpy(dtype=float)
            true_e = te_ser.loc[common].to_numpy(dtype=float)
            for fc in all_fc:
                m = evaluate_series(r.loc[common], fc.var.loc[common], fc.es.loc[common], alpha=a)
                m["model_id"] = fc.model_id
                pred_v = fc.var.loc[common].to_numpy(dtype=float)
                pred_e = fc.es.loc[common].to_numpy(dtype=float)
                m["mae_vs_true_var_bps"] = round(float(np.mean(np.abs(pred_v - true_v)) * 10000.0), 2)
                m["mae_vs_true_es_bps"] = round(float(np.mean(np.abs(pred_e - true_e)) * 10000.0), 2)
                m["mean_bias_bps"] = round(float(np.mean(pred_v - true_v) * 10000.0), 2)
                models_out.append(m)

            tail_idx = r.loc[common].index[-400:]
            sample_series = [
                {
                    "date": str(d.date()),
                    "ret_pct": round(float(r.loc[d] * 100.0), 3),
                    "true_var_pct": round(float(-tv_ser.loc[d] * 100.0), 3),
                    "normal_var_pct": round(float(-b_norm.var.loc[d] * 100.0), 3),
                    "gjr_var_pct": round(float(-b_gjr.var.loc[d] * 100.0), 3),
                    "har_ml_agaci_var_pct": round(float(-bundle.har_ml_agaci.var.loc[d] * 100.0), 3),
                }
                for d in tail_idx
            ]

            worlds_by_alpha[a].append(
                {
                    "world_id": w.world_id,
                    "label": w.label,
                    "description": w.description,
                    "hypothesis": w.hypothesis,
                    "eval_days": int(common.sum()),
                    "alpha": a,
                    "models": models_out,
                    "sample_series": sample_series,
                }
            )

    return {
        "seed": int(syn_cfg["seed"]),
        "n_days_per_world": int(syn_cfg["n_days"]),
        "alpha": 0.025,
        "worlds": worlds_by_alpha[0.025],
        "worlds_99": worlds_by_alpha[0.01],
    }
