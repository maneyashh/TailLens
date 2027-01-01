"""Historical crisis replay & interactive correlation-flip / shock simulator."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from taillens.baselines import normal_es_factor, student_t_factors
from taillens.config import load_config
from taillens.data import MarketDataset, build_portfolio_returns


def run_historical_crisis_replays(
    dataset: MarketDataset,
    weights: dict[str, float],
    extra_returns: dict[str, pd.Series] | None = None,
) -> list[dict[str, Any]]:
    cfg = load_config()
    episodes = cfg["crisis_episodes"]
    all_rets = dataset.returns_core.copy()
    if dataset.returns_optional is not None:
        for c in dataset.returns_optional.columns:
            all_rets[c] = dataset.returns_optional[c]
    if extra_returns:
        for c, s in extra_returns.items():
            all_rets[c] = s.reindex(all_rets.index)

    out: list[dict[str, Any]] = []
    for ep in episodes:
        start, end = ep["start"], ep["end"]
        present_w: dict[str, float] = {}
        excluded: list[str] = []
        for t, w in weights.items():
            if w <= 0:
                continue
            sub_col = all_rets[t].loc[start:end] if t in all_rets.columns else pd.Series(dtype=float)
            if sub_col.notna().sum() >= 15:
                present_w[t] = w
            else:
                excluded.append(t)

        if not present_w:
            out.append(
                {
                    "id": ep["id"],
                    "label": ep["label"],
                    "sector_tag": ep.get("sector_tag", ""),
                    "start": start,
                    "end": end,
                    "note": ep["note"],
                    "available": False,
                    "excluded_tickers": excluded,
                    "message": "None of the selected assets traded during this episode.",
                }
            )
            continue

        total_w = sum(present_w.values())
        renorm = {k: v / total_w for k, v in present_w.items()}
        cols = list(renorm.keys())
        w_vec = np.array([renorm[c] for c in cols], dtype=float)

        ep_df = all_rets[cols].loc[start:end].dropna(how="any")
        ep_ret = pd.Series(ep_df.to_numpy(dtype=float) @ w_vec, index=ep_df.index)

        pre_df = all_rets[cols].loc[:start].iloc[:-1].dropna(how="any").tail(250)
        pre_ret = pd.Series(pre_df.to_numpy(dtype=float) @ w_vec, index=pre_df.index)
        if len(pre_ret) >= 60:
            pre_mu = float(pre_ret.mean())
            pre_sig = max(float(pre_ret.std(ddof=1)), 1e-6)
            naive_var_99 = -pre_mu + (-float(stats.norm.ppf(0.01))) * pre_sig
            naive_es_99 = -pre_mu + normal_es_factor(0.01) * pre_sig
            pre_vol_ann = pre_sig * np.sqrt(252.0) * 100.0
        else:
            naive_var_99 = None
            naive_es_99 = None
            pre_vol_ann = None

        cum = (1.0 + ep_ret).cumprod()
        peak = cum.cummax()
        dd = (cum / peak) - 1.0
        max_dd = float(dd.min())
        total_ret = float(cum.iloc[-1] - 1.0)
        worst_day = float(ep_ret.min())
        worst_date = str(ep_ret.idxmin().date())
        crisis_vol_ann = float(ep_ret.std(ddof=1) * np.sqrt(252.0) * 100.0)
        breaches_vs_pre = int((ep_ret < -naive_var_99).sum()) if naive_var_99 is not None else None
        expected_breaches = round(len(ep_ret) * 0.01, 2)

        series = [
            {
                "date": str(d.date()),
                "cum_pct": round(float((cum.loc[d] - 1.0) * 100.0), 2),
                "dd_pct": round(float(dd.loc[d] * 100.0), 2),
                "daily_pct": round(float(ep_ret.loc[d] * 100.0), 2),
            }
            for d in ep_ret.index
        ]

        out.append(
            {
                "id": ep["id"],
                "label": ep["label"],
                "sector_tag": ep.get("sector_tag", ""),
                "start": str(ep_ret.index.min().date()),
                "end": str(ep_ret.index.max().date()),
                "note": ep["note"],
                "available": True,
                "excluded_tickers": excluded,
                "trading_days": int(len(ep_ret)),
                "total_return_pct": round(total_ret * 100.0, 2),
                "max_drawdown_pct": round(max_dd * 100.0, 2),
                "worst_day_pct": round(worst_day * 100.0, 2),
                "worst_day_date": worst_date,
                "pre_crisis_vol_ann_pct": round(pre_vol_ann, 2) if pre_vol_ann is not None else None,
                "crisis_vol_ann_pct": round(crisis_vol_ann, 2),
                "pre_crisis_normal_var99_pct": round(naive_var_99 * 100.0, 2) if naive_var_99 is not None else None,
                "pre_crisis_normal_es99_pct": round(naive_es_99 * 100.0, 2) if naive_es_99 is not None else None,
                "naive_var99_breaches": breaches_vs_pre,
                "expected_var99_breaches": expected_breaches,
                "series": series,
            }
        )
    return out


def simulate_custom_shock(
    dataset: MarketDataset,
    weights: dict[str, float],
    vol_multiplier: float = 1.0,
    correlation_floor: float | None = None,
    eq_bond_corr_override: float | None = None,
    tail_df: float = 30.0,
    horizon_days: int = 1,
    alpha: float = 0.01,
    extra_returns: dict[str, pd.Series] | None = None,
) -> dict[str, Any]:
    all_rets = dataset.returns_core.copy()
    if dataset.returns_optional is not None:
        for c in dataset.returns_optional.columns:
            all_rets[c] = dataset.returns_optional[c]
    warnings: list[str] = []
    if extra_returns:
        for c, s in extra_returns.items():
            all_rets[c] = s.reindex(all_rets.index)
            warnings.append(f"Live ticker {c} included using fetched public market history.")

    cols = [k for k in weights if k in all_rets.columns and weights[k] > 0]
    if not cols:
        raise ValueError("No valid tickers with positive weights found for stress test.")
    w_raw = np.array([weights[c] for c in cols], dtype=float)
    w_vec = w_raw / np.sum(w_raw)

    sub = all_rets[cols].dropna(how="any").tail(250)
    if len(sub) < 60:
        raise ValueError("Insufficient overlapping trading days for stress simulation.")

    base_std = np.maximum(sub.std(ddof=1).to_numpy(dtype=float), 1e-6)
    base_corr = np.nan_to_num(sub.corr().to_numpy(dtype=float), nan=0.0)
    np.fill_diagonal(base_corr, 1.0)

    base_cov = np.outer(base_std, base_std) * base_corr
    base_sig = float(np.sqrt(max(w_vec @ base_cov @ w_vec, 1e-12)))

    stress_std = base_std * float(np.clip(vol_multiplier, 0.5, 5.0))
    stress_corr = base_corr.copy()

    eq_set = {"SPY", "QQQ", "IWM", "EFA", "EEM", "XLF", "XLK", "SMH", "XLV", "XLE", "XLP", "XLU", "XLI", "VNQ"}
    bond_set = {"TLT", "IEF", "TIP", "LQD"}
    if eq_bond_corr_override is not None:
        rho_ov = float(np.clip(eq_bond_corr_override, -0.95, 0.95))
        for i, ci in enumerate(cols):
            for j, cj in enumerate(cols):
                if i == j:
                    continue
                if (ci in eq_set and cj in bond_set) or (ci in bond_set and cj in eq_set):
                    stress_corr[i, j] = rho_ov

    if correlation_floor is not None:
        cf = float(np.clip(correlation_floor, -0.5, 0.98))
        for i in range(len(cols)):
            for j in range(len(cols)):
                if i != j:
                    stress_corr[i, j] = max(stress_corr[i, j], cf)

    eigvals, eigvecs = np.linalg.eigh(stress_corr)
    eigvals_psd = np.maximum(eigvals, 1e-6)
    stress_corr_psd = eigvecs @ np.diag(eigvals_psd) @ eigvecs.T
    d_inv = 1.0 / np.sqrt(np.diag(stress_corr_psd))
    stress_corr_psd = stress_corr_psd * np.outer(d_inv, d_inv)
    np.fill_diagonal(stress_corr_psd, 1.0)

    stress_cov = np.outer(stress_std, stress_std) * stress_corr_psd
    stress_sig = float(np.sqrt(max(w_vec @ stress_cov @ w_vec, 1e-12)))

    h_scale = np.sqrt(max(int(horizon_days), 1))
    z_n = -float(stats.norm.ppf(alpha))
    es_n = normal_es_factor(alpha)
    base_var = z_n * base_sig * h_scale
    base_es = es_n * base_sig * h_scale

    if tail_df >= 25.0:
        var_f, es_f = z_n, es_n
        dist_note = "Near-normal swings"
    else:
        var_f, es_f = student_t_factors(tail_df, alpha)
        dist_note = f"Heavy crash tails (df={tail_df:.0f})"

    stress_var = var_f * stress_sig * h_scale
    stress_es = es_f * stress_sig * h_scale

    only_vol_var = z_n * (base_sig * float(np.clip(vol_multiplier, 0.5, 5.0))) * h_scale
    corr_only_cov = np.outer(base_std, base_std) * stress_corr_psd
    corr_only_sig = float(np.sqrt(max(w_vec @ corr_only_cov @ w_vec, 1e-12)))
    only_corr_var = z_n * corr_only_sig * h_scale
    only_tail_var = var_f * base_sig * h_scale

    return {
        "alpha": alpha,
        "horizon_days": int(horizon_days),
        "dist_note": dist_note,
        "baseline_normal": {
            "vol_pct": round(base_sig * h_scale * 100.0, 3),
            "var_pct": round(base_var * 100.0, 3),
            "es_pct": round(base_es * 100.0, 3),
        },
        "stressed": {
            "vol_pct": round(stress_sig * h_scale * 100.0, 3),
            "var_pct": round(stress_var * 100.0, 3),
            "es_pct": round(stress_es * 100.0, 3),
            "var_multiplier": round(stress_var / max(base_var, 1e-9), 2),
        },
        "decomposition_pct_of_var": {
            "baseline_normal_var_pct": round(base_var * 100.0, 3),
            "vol_shock_delta_pp": round((only_vol_var - base_var) * 100.0, 3),
            "corr_shock_delta_pp": round((only_corr_var - base_var) * 100.0, 3),
            "fat_tail_delta_pp": round((only_tail_var - base_var) * 100.0, 3),
            "interaction_delta_pp": round(
                (stress_var - base_var - (only_vol_var - base_var) - (only_corr_var - base_var) - (only_tail_var - base_var)) * 100.0,
                3,
            ),
        },
        "assumptions_note": (
            "Illustrative variance-covariance stress test over the trailing 250 days scaled by sqrt(horizon). "
            "Ignores compounding, trading halts, and sudden overnight price gaps."
        ),
        "warnings": warnings,
    }
