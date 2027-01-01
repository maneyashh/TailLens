"""Unified v4 evaluation pipeline shared identically by CLI reproduce() and FastAPI.

Upgrades over v3:
- Asymmetric GJR-GARCH(1,1)-t baseline (leverage effect)
- Parameter-free AgACI online calibration (Zaffran et al., ICML 2022)
- Fissler-Ziegel FZ0 strictly consistent joint (VaR, ES) scoring & DM tests
- Shared multi-alpha volatility fits (~3x faster reproduction with zero math change)
- Ledoit-Wolf shrinkage covariance + Meucci (2009) Effective Number of Bets + FRTB Liquidity
- Personalization analytics: Sleep-Line check & rolling Goal Horizon reality bands
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from taillens.baselines import (
    RiskForecast,
    forecast_ewma,
    forecast_garch_t_multi_alpha,
    forecast_gjr_garch_t_multi_alpha,
    forecast_historical_sim,
    forecast_normal_rolling,
)
from taillens.config import load_config
from taillens.data import MarketDataset, build_portfolio_returns
from taillens.diversification import compute_institutional_diversification
from taillens.explain import explain_failures, explain_latest_risk
from taillens.exposure import compute_peer_comparison, compute_risk_decomposition
from taillens.models import HarMlBundle, forecast_har_ml_multi_alpha
from taillens.personal import compute_horizon_reality, compute_sleep_line_check
from taillens.regimes import classify_vix_regime, compute_regime_snapshot
from taillens.stats import (
    diebold_mariano,
    evaluate_series,
    fz0_loss_series,
    pinball_loss_series,
)
from taillens.stress import run_historical_crisis_replays

MODEL_META: dict[str, dict[str, str]] = {
    "normal_250": {
        "label": "Normal (250d)",
        "family": "Classical Baseline",
        "description": "Rolling 250-day mean & standard deviation assuming bell-curve returns.",
    },
    "hs_250": {
        "label": "Historical Sim (250d)",
        "family": "Classical Baseline",
        "description": "Empirical quantile & tail mean over the past 250 trading days.",
    },
    "ewma": {
        "label": "EWMA (λ=0.94)",
        "family": "Adaptive Baseline",
        "description": "RiskMetrics exponentially weighted volatility with Normal tail assumption.",
    },
    "garch_t": {
        "label": "GARCH(1,1)-t",
        "family": "Econometric Baseline",
        "description": "Monthly-refit symmetric GARCH(1,1) with fat-tailed Student-t innovations.",
    },
    "gjr_garch_t": {
        "label": "GJR-GARCH(1,1)-t",
        "family": "Asymmetric Baseline",
        "description": "Glosten-Jagannathan-Runkle GARCH capturing downside leverage asymmetry with Student-t tails.",
    },
    "har_ml": {
        "label": "HAR-ML (Static)",
        "family": "ML Ablation",
        "description": "Portfolio-beta-aware LightGBM HAR-ML forecaster with static trailing residual quantiles.",
    },
    "har_ml_agaci": {
        "label": "HAR-ML + AgACI",
        "family": "TailLens v4 Flagship",
        "description": "HAR-ML wrapped with parameter-free multi-expert AgACI online calibration (Zaffran et al., 2022).",
    },
}

MODEL_ORDER = [
    "normal_250",
    "hs_250",
    "ewma",
    "garch_t",
    "gjr_garch_t",
    "har_ml",
    "har_ml_agaci",
]


def _macro_returns_subset(dataset: MarketDataset, cfg: dict[str, Any]) -> pd.DataFrame:
    macro = cfg.get("absorption_tickers") or [
        "SPY", "QQQ", "IWM", "EFA", "EEM", "TLT", "IEF", "HYG", "SHY", "GLD", "DBC"
    ]
    cols = [c for c in macro if c in dataset.returns_core.columns]
    return dataset.returns_core[cols] if cols else dataset.returns_core


def _run_shared_models_multi_alpha(
    returns: pd.Series,
    alphas: list[float],
    cfg: dict[str, Any],
    context: pd.DataFrame | None = None,
    returns_core: pd.DataFrame | None = None,
    include_cross_asset: bool = True,
) -> tuple[dict[float, dict[str, RiskForecast]], dict[float, HarMlBundle]]:
    b_cfg = cfg["baselines"]
    garch_map = forecast_garch_t_multi_alpha(
        returns,
        alphas=alphas,
        window=int(b_cfg["garch_window"]),
        refit_every=int(b_cfg["garch_refit_every"]),
    )
    gjr_map = forecast_gjr_garch_t_multi_alpha(
        returns,
        alphas=alphas,
        window=int(b_cfg["garch_window"]),
        refit_every=int(b_cfg["garch_refit_every"]),
    )
    bundle_map = forecast_har_ml_multi_alpha(
        returns,
        alphas=alphas,
        cfg=cfg["har_ml"],
        seed=int(cfg["seed"]),
        context=context,
        returns_core=returns_core,
        include_cross_asset=include_cross_asset,
    )

    fc_by_alpha: dict[float, dict[str, RiskForecast]] = {}
    for a in alphas:
        fc_by_alpha[a] = {
            "normal_250": forecast_normal_rolling(returns, alpha=a, window=int(b_cfg["normal_window"])),
            "hs_250": forecast_historical_sim(returns, alpha=a, window=int(b_cfg["hs_window"])),
            "ewma": forecast_ewma(returns, alpha=a, lam=float(b_cfg["ewma_lambda"])),
            "garch_t": garch_map[a],
            "gjr_garch_t": gjr_map[a],
            "har_ml": bundle_map[a].har_ml,
            "har_ml_agaci": bundle_map[a].har_ml_agaci,
        }
    return fc_by_alpha, bundle_map


def run_all_models_for_returns(
    returns: pd.Series,
    alpha: float,
    cfg: dict[str, Any],
    context: pd.DataFrame | None = None,
    returns_core: pd.DataFrame | None = None,
    include_cross_asset: bool = True,
) -> tuple[dict[str, RiskForecast], HarMlBundle]:
    fc_map, b_map = _run_shared_models_multi_alpha(
        returns=returns,
        alphas=[float(alpha)],
        cfg=cfg,
        context=context,
        returns_core=returns_core,
        include_cross_asset=include_cross_asset,
    )
    return fc_map[float(alpha)], b_map[float(alpha)]


def _compute_slice_table(
    returns: pd.Series,
    forecasts: dict[str, RiskForecast],
    mask: pd.Series,
    alpha: float,
) -> list[dict[str, Any]]:
    idx = returns.index[mask.to_numpy(dtype=bool)]
    if len(idx) < 20:
        return []
    r_s = returns.loc[idx].to_numpy(dtype=float)

    pin_losses = {
        mid: pinball_loss_series(r_s, forecasts[mid].var.loc[idx].to_numpy(dtype=float), alpha)
        for mid in MODEL_ORDER
    }
    fz0_losses = {
        mid: fz0_loss_series(
            r_s,
            forecasts[mid].var.loc[idx].to_numpy(dtype=float),
            forecasts[mid].es.loc[idx].to_numpy(dtype=float),
            alpha,
        )
        for mid in MODEL_ORDER
    }

    rows: list[dict[str, Any]] = []
    for mid in MODEL_ORDER:
        fc = forecasts[mid]
        m = evaluate_series(returns.loc[idx], fc.var.loc[idx], fc.es.loc[idx], alpha=alpha)
        m["model_id"] = mid
        m["label"] = MODEL_META[mid]["label"]
        m["family"] = MODEL_META[mid]["family"]
        m["dm_vs_ewma"] = diebold_mariano(pin_losses[mid], pin_losses["ewma"], lag=5) if mid != "ewma" else None
        m["dm_vs_garch_t"] = diebold_mariano(pin_losses[mid], pin_losses["garch_t"], lag=5) if mid != "garch_t" else None
        m["dm_vs_gjr_garch_t"] = diebold_mariano(pin_losses[mid], pin_losses["gjr_garch_t"], lag=5) if mid != "gjr_garch_t" else None
        m["dm_fz0_vs_garch_t"] = diebold_mariano(fz0_losses[mid], fz0_losses["garch_t"], lag=5) if mid != "garch_t" else None
        m["dm_fz0_vs_gjr_garch_t"] = diebold_mariano(fz0_losses[mid], fz0_losses["gjr_garch_t"], lag=5) if mid != "gjr_garch_t" else None
        rows.append(m)
    return rows


def _build_single_alpha_result(
    returns: pd.Series,
    forecasts: dict[str, RiskForecast],
    bundle: HarMlBundle,
    portfolio_id: str,
    portfolio_label: str,
    dataset: MarketDataset,
    weights: dict[str, float] | None,
    alpha: float,
    horizon_days: int,
    cfg: dict[str, Any],
    macro_rc: pd.DataFrame,
    warnings: list[str] | None,
    meta: dict[str, Any] | None,
    compact_series_points: int,
    all_mat: pd.DataFrame,
    exposure: dict[str, Any],
    diversification: dict[str, Any],
    sleep_line: dict[str, Any],
    horizons: list[dict[str, Any]],
    fragility: dict[str, Any],
    crisis_highlights: list[dict[str, Any]],
) -> dict[str, Any]:
    common = pd.Series(True, index=returns.index)
    for fc in forecasts.values():
        common &= fc.var.notna() & fc.es.notna()
    common &= bundle.har_ml_aci.var.notna() & bundle.har_ml_aci.es.notna()

    eval_idx = returns.index[common]
    splits = cfg["splits"]
    val_start = pd.Timestamp(splits["validation_start"])
    val_end = pd.Timestamp(splits["validation_end"])
    hold_start = pd.Timestamp(splits["holdout_start"])

    regimes = classify_vix_regime(dataset.context, returns)

    slices: dict[str, list[dict[str, Any]]] = {
        "full_oos": _compute_slice_table(returns, forecasts, common & (returns.index >= val_start), alpha),
        "validation_2015_2023": _compute_slice_table(
            returns, forecasts, common & (returns.index >= val_start) & (returns.index <= val_end), alpha
        ),
        "holdout_2024_2026": _compute_slice_table(
            returns, forecasts, common & (returns.index >= hold_start), alpha
        ),
        "regime_calm": _compute_slice_table(
            returns, forecasts, common & (returns.index >= val_start) & (regimes == "calm"), alpha
        ),
        "regime_elevated": _compute_slice_table(
            returns, forecasts, common & (returns.index >= val_start) & (regimes == "elevated"), alpha
        ),
        "regime_stress": _compute_slice_table(
            returns, forecasts, common & (returns.index >= val_start) & (regimes == "stress"), alpha
        ),
    }

    if not slices["full_oos"]:
        slices["full_oos"] = _compute_slice_table(returns, forecasts, common, alpha)

    # Track v3 fixed-gamma ACI ablation transparently alongside v4 parameter-free AgACI
    def _ablation_row(mask: pd.Series) -> dict[str, Any] | None:
        sub_idx = returns.index[mask.to_numpy(dtype=bool)]
        if len(sub_idx) < 20:
            return None
        m = evaluate_series(
            returns.loc[sub_idx],
            bundle.har_ml_aci.var.loc[sub_idx],
            bundle.har_ml_aci.es.loc[sub_idx],
            alpha=alpha,
        )
        m["model_id"] = "har_ml_aci"
        m["label"] = "HAR-ML + ACI (v3 fixed γ)"
        return m

    aci_ablation = {
        "full_oos": _ablation_row(common & (returns.index >= val_start)),
        "holdout_2024_2026": _ablation_row(common & (returns.index >= hold_start)),
    }

    h_scale = float(np.sqrt(max(int(horizon_days), 1)))
    latest_date = eval_idx[-1]
    latest_forecasts: dict[str, dict[str, Any]] = {}
    for mid in MODEL_ORDER:
        fc = forecasts[mid]
        v1 = float(fc.var.loc[latest_date])
        e1 = float(fc.es.loc[latest_date])
        vol1 = float(fc.vol.loc[latest_date]) if pd.notna(fc.vol.loc[latest_date]) else None
        latest_forecasts[mid] = {
            "model_id": mid,
            "label": MODEL_META[mid]["label"],
            "family": MODEL_META[mid]["family"],
            "description": MODEL_META[mid]["description"],
            "var_pct": round(v1 * h_scale * 100.0, 3),
            "es_pct": round(e1 * h_scale * 100.0, 3),
            "daily_vol_pct": round(vol1 * 100.0, 3) if vol1 is not None else None,
            "annualized_vol_pct": round(vol1 * np.sqrt(252.0) * 100.0, 2) if vol1 is not None else None,
            "var_1d_pct": round(v1 * 100.0, 3),
            "es_1d_pct": round(e1 * 100.0, 3),
        }

    r_oos = returns.loc[eval_idx]
    r_oos_post = r_oos.loc[r_oos.index >= val_start] if (r_oos.index >= val_start).sum() >= 30 else r_oos
    cum_oos = (1.0 + r_oos_post).cumprod()
    max_dd = float(((cum_oos / cum_oos.cummax()) - 1.0).min() * 100.0)
    ann_vol = float(r_oos_post.std(ddof=1) * np.sqrt(252.0) * 100.0)
    worst_day = float(r_oos_post.min() * 100.0)
    worst_day_date = str(r_oos_post.idxmin().date())

    chart_idx = r_oos_post.index
    if len(chart_idx) > compact_series_points:
        step = max(1, len(chart_idx) // (compact_series_points - 150))
        keep = set(chart_idx[::step])
        keep.add(chart_idx[-1])
        ag_b = r_oos_post < -forecasts["har_ml_agaci"].var.loc[chart_idx]
        norm_b = r_oos_post < -forecasts["normal_250"].var.loc[chart_idx]
        for d in chart_idx[(ag_b | norm_b).to_numpy()]:
            keep.add(d)
        chart_idx = pd.DatetimeIndex(sorted(keep))

    series_out = []
    for d in chart_idx:
        ret_v = float(returns.loc[d])
        v_norm = float(forecasts["normal_250"].var.loc[d])
        v_hs = float(forecasts["hs_250"].var.loc[d])
        v_ewma = float(forecasts["ewma"].var.loc[d])
        v_garch = float(forecasts["garch_t"].var.loc[d])
        v_gjr = float(forecasts["gjr_garch_t"].var.loc[d])
        v_ml = float(forecasts["har_ml"].var.loc[d])
        v_ag = float(forecasts["har_ml_agaci"].var.loc[d])
        es_ag = float(forecasts["har_ml_agaci"].es.loc[d])
        series_out.append(
            {
                "date": str(d.date()),
                "ret_pct": round(ret_v * 100.0, 3),
                "normal_var_pct": round(-v_norm * 100.0, 3),
                "hs_var_pct": round(-v_hs * 100.0, 3),
                "ewma_var_pct": round(-v_ewma * 100.0, 3),
                "garch_var_pct": round(-v_garch * 100.0, 3),
                "gjr_var_pct": round(-v_gjr * 100.0, 3),
                "har_ml_var_pct": round(-v_ml * 100.0, 3),
                "har_ml_agaci_var_pct": round(-v_ag * 100.0, 3),
                "har_ml_agaci_es_pct": round(-es_ag * 100.0, 3),
                "breach_agaci": bool(ret_v < -v_ag),
                "breach_normal": bool(ret_v < -v_norm),
                "alpha_eff": round(float(bundle.aci_alpha_path.loc[d]), 5) if pd.notna(bundle.aci_alpha_path.loc[d]) else None,
                "regime": str(regimes.loc[d]),
            }
        )

    peers = compute_peer_comparison(
        dataset=dataset,
        current_weights=weights,
        current_label=portfolio_label,
        current_var99_pct=latest_forecasts["har_ml_agaci"]["var_1d_pct"],
        current_ann_vol_pct=ann_vol,
    )

    explanation = explain_latest_risk(
        portfolio_label=portfolio_label,
        model_forecasts=latest_forecasts,
        latest_shap=bundle.latest_shap,
        fragility={
            "fragility_tier": fragility["fragility_tier"],
            "absorption_percentile": fragility["absorption_percentile"],
        },
        alpha=alpha,
    )
    failures = explain_failures(returns.loc[chart_idx[0]:], forecasts, alpha=alpha)
    conf_pct = round((1.0 - alpha) * 100.0, 1)

    return {
        "portfolio_id": portfolio_id,
        "portfolio_label": portfolio_label,
        "weights": {k: round(v, 5) for k, v in (weights or {}).items()},
        "alpha": alpha,
        "confidence_pct": conf_pct,
        "horizon_days": int(horizon_days),
        "as_of": str(latest_date.date()),
        "eval_window": {
            "start": str(r_oos_post.index.min().date()),
            "end": str(r_oos_post.index.max().date()),
            "trading_days": int(len(r_oos_post)),
            "holdout_start": splits["holdout_start"],
        },
        "portfolio_summary": {
            "annualized_vol_pct": round(ann_vol, 2),
            "max_drawdown_pct": round(max_dd, 2),
            "worst_day_pct": round(worst_day, 2),
            "worst_day_date": worst_day_date,
        },
        "latest_forecasts": latest_forecasts,
        "har_ml_diagnostics": {
            "latest_vol_forecast_pct": bundle.latest_vol_forecast_pct,
            "latest_vol_baseline_pct": bundle.latest_vol_baseline_pct,
            "latest_alpha_eff": bundle.latest_alpha_eff,
            "target_alpha": alpha,
            "shap_drivers": bundle.latest_shap[:10],
        },
        "aci_ablation": aci_ablation,
        "exposure": exposure,
        "diversification": diversification,
        "sleep_line": sleep_line,
        "horizons": horizons,
        "peer_comparison": peers,
        "crisis_highlights": crisis_highlights,
        "slices": slices,
        "series": series_out,
        "explanation": explanation,
        "failures": failures,
        "warnings": warnings or [],
        "meta": meta or {},
        "disclaimer": (
            "Educational risk analysis only. Not personalized investment advice. "
            "Historical and synthetic results do not guarantee future performance."
        ),
    }


def _prepare_shared_context(
    returns: pd.Series,
    dataset: MarketDataset,
    weights: dict[str, float] | None,
    cfg: dict[str, Any],
    extra_returns: dict[str, pd.Series] | None = None,
    live_meta: dict[str, Any] | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any], dict[str, Any], dict[str, Any], list[dict[str, Any]], dict[str, Any], list[dict[str, Any]]]:
    macro_rc = _macro_returns_subset(dataset, cfg)
    reg_cfg = cfg["regimes"]
    fragility = compute_regime_snapshot(
        macro_rc,
        context=dataset.context,
        window=int(reg_cfg["abs_ratio_window"]),
        n_components=int(reg_cfg["abs_ratio_n_components"]),
    )

    all_mat = dataset.returns_core.copy()
    if dataset.returns_optional is not None:
        for c in dataset.returns_optional.columns:
            all_mat[c] = dataset.returns_optional[c]
    if extra_returns:
        for c, s in extra_returns.items():
            all_mat[c] = s.reindex(all_mat.index)

    exposure = (
        compute_risk_decomposition(
            returns_matrix=all_mat,
            weights=weights,
            spy_returns=dataset.returns_core.get("SPY"),
            live_meta=live_meta,
            lookback=250,
        )
        if weights
        else {"holdings": [], "sectors": [], "concentration": None, "beta_profile": None}
    )

    diversification = (
        compute_institutional_diversification(all_mat, weights, lookback=250)
        if weights
        else {"available": False}
    )
    sleep_line = compute_sleep_line_check(returns, sleep_drop_pct=15.0)
    horizons = compute_horizon_reality(returns)

    crisis_highlights: list[dict[str, Any]] = []
    if weights:
        replays = run_historical_crisis_replays(dataset, weights, extra_returns=extra_returns)
        for rep in replays:
            if rep.get("available"):
                crisis_highlights.append(
                    {
                        "id": rep["id"],
                        "label": rep["label"],
                        "sector_tag": rep.get("sector_tag", ""),
                        "max_drawdown_pct": rep["max_drawdown_pct"],
                        "total_return_pct": rep["total_return_pct"],
                        "worst_day_pct": rep["worst_day_pct"],
                        "worst_day_date": rep["worst_day_date"],
                        "note": rep["note"],
                    }
                )
    return macro_rc, all_mat, exposure, diversification, sleep_line, horizons, fragility, crisis_highlights


def analyze_portfolio_multi_alpha(
    dataset: MarketDataset,
    weights: dict[str, float],
    portfolio_id: str,
    portfolio_label: str,
    alphas: list[float],
    horizon_days: int = 1,
    cfg: dict[str, Any] | None = None,
    compact_series_points: int = 1200,
) -> dict[float, dict[str, Any]]:
    cfg = cfg or load_config()
    port_ret, norm_w, warnings, meta = build_portfolio_returns(dataset, weights)
    macro_rc, all_mat, exposure, diversification, sleep_line, horizons, fragility, crisis_highlights = (
        _prepare_shared_context(port_ret, dataset, norm_w, cfg)
    )
    f_alphas = [float(a) for a in alphas]
    fc_map, bundle_map = _run_shared_models_multi_alpha(
        returns=port_ret,
        alphas=f_alphas,
        cfg=cfg,
        context=dataset.context,
        returns_core=macro_rc,
        include_cross_asset=True,
    )
    return {
        a: _build_single_alpha_result(
            returns=port_ret,
            forecasts=fc_map[a],
            bundle=bundle_map[a],
            portfolio_id=portfolio_id,
            portfolio_label=portfolio_label,
            dataset=dataset,
            weights=norm_w,
            alpha=a,
            horizon_days=horizon_days,
            cfg=cfg,
            macro_rc=macro_rc,
            warnings=warnings,
            meta=meta,
            compact_series_points=compact_series_points,
            all_mat=all_mat,
            exposure=exposure,
            diversification=diversification,
            sleep_line=sleep_line,
            horizons=horizons,
            fragility=fragility,
            crisis_highlights=crisis_highlights,
        )
        for a in f_alphas
    }


def analyze_portfolio_returns(
    returns: pd.Series,
    portfolio_id: str,
    portfolio_label: str,
    dataset: MarketDataset,
    weights: dict[str, float] | None = None,
    alpha: float = 0.025,
    horizon_days: int = 1,
    include_cross_asset: bool = True,
    warnings: list[str] | None = None,
    meta: dict[str, Any] | None = None,
    cfg: dict[str, Any] | None = None,
    compact_series_points: int = 1200,
    extra_returns: dict[str, pd.Series] | None = None,
    live_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    cfg = cfg or load_config()
    macro_rc, all_mat, exposure, diversification, sleep_line, horizons, fragility, crisis_highlights = (
        _prepare_shared_context(returns, dataset, weights, cfg, extra_returns=extra_returns, live_meta=live_meta)
    )
    forecasts, bundle = run_all_models_for_returns(
        returns=returns,
        alpha=float(alpha),
        cfg=cfg,
        context=dataset.context,
        returns_core=macro_rc if include_cross_asset else None,
        include_cross_asset=include_cross_asset,
    )
    return _build_single_alpha_result(
        returns=returns,
        forecasts=forecasts,
        bundle=bundle,
        portfolio_id=portfolio_id,
        portfolio_label=portfolio_label,
        dataset=dataset,
        weights=weights,
        alpha=float(alpha),
        horizon_days=horizon_days,
        cfg=cfg,
        macro_rc=macro_rc,
        warnings=warnings,
        meta=meta,
        compact_series_points=compact_series_points,
        all_mat=all_mat,
        exposure=exposure,
        diversification=diversification,
        sleep_line=sleep_line,
        horizons=horizons,
        fragility=fragility,
        crisis_highlights=crisis_highlights,
    )


def analyze_named_or_custom_portfolio(
    dataset: MarketDataset,
    weights: dict[str, float],
    portfolio_id: str = "custom",
    portfolio_label: str = "Custom Portfolio",
    alpha: float = 0.025,
    horizon_days: int = 1,
    extra_returns: dict[str, pd.Series] | None = None,
    live_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if extra_returns:
        merged = dataset.returns_core.copy()
        if dataset.returns_optional is not None:
            for c in dataset.returns_optional.columns:
                merged[c] = dataset.returns_optional[c]
        for sym, ser in extra_returns.items():
            merged[sym] = ser.reindex(merged.index)

        total_w = sum(v for v in weights.values() if v > 0)
        norm_w = {k: v / total_w for k, v in weights.items() if v > 0}
        sub = merged[list(norm_w.keys())].dropna(how="any")
        if len(sub) < 350:
            raise ValueError(
                f"Only {len(sub)} overlapping trading days with live ticker(s); need at least 350 days."
            )
        w_vec = np.array([norm_w[c] for c in sub.columns], dtype=float)
        port_ret = pd.Series(sub.to_numpy(dtype=float) @ w_vec, index=sub.index, name="portfolio_return")
        warnings = [
            f"Includes live fetched ticker(s): {', '.join(sorted(extra_returns.keys()))}. "
            f"Analysis starts {sub.index.min().date()} (no backfilling)."
        ]
        meta = {
            "start_date": str(port_ret.index.min().date()),
            "end_date": str(port_ret.index.max().date()),
            "trading_days": int(len(port_ret)),
            "live_tickers": sorted(extra_returns.keys()),
            "rebalance_assumption": "Daily close-to-close constant-weight rebalancing (zero fees/slippage/taxes).",
        }
    else:
        port_ret, norm_w, warnings, meta = build_portfolio_returns(dataset, weights)

    return analyze_portfolio_returns(
        returns=port_ret,
        portfolio_id=portfolio_id,
        portfolio_label=portfolio_label,
        dataset=dataset,
        weights=norm_w,
        alpha=alpha,
        horizon_days=horizon_days,
        include_cross_asset=True,
        warnings=warnings,
        meta=meta,
        extra_returns=extra_returns,
        live_meta=live_meta,
    )
