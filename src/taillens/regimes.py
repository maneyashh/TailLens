"""Systemic fragility (PCA Absorption Ratio), correlation shifts, and regime analysis."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def compute_absorption_ratio(
    returns_core: pd.DataFrame,
    window: int = 250,
    n_components: int = 2,
) -> pd.Series:
    """Kritzman et al. (2011) Absorption Ratio: fraction of total asset variance
    explained by the top k eigenvectors (higher = tighter coupling / less diversification)."""
    mat = returns_core.dropna(how="any").to_numpy(dtype=float)
    idx = returns_core.dropna(how="any").index
    n, k = mat.shape
    out = np.full(n, np.nan)
    nc = min(n_components, k)
    for t in range(window, n):
        sub = mat[t - window : t]
        std = sub.std(axis=0, ddof=1)
        if np.any(std <= 1e-12):
            continue
        z = (sub - sub.mean(axis=0)) / std
        cov = (z.T @ z) / (window - 1)
        eigvals = np.linalg.eigvalsh(cov)
        out[t] = float(np.sum(eigvals[-nc:]) / np.sum(eigvals))
    return pd.Series(out, index=idx, name="absorption_ratio")


def classify_vix_regime(context: pd.DataFrame, returns: pd.Series) -> pd.Series:
    """Transparent, objective regime labels for slice evaluation (strictly lagged t-1).

    Uses lagged CBOE VIX levels:
    - calm: VIX < 16
    - elevated: 16 <= VIX < 25
    - stress: VIX >= 25
    Falls back to trailing volatility percentiles when VIX is unavailable (e.g., synthetic data).
    """
    if context is not None and "^VIX" in context.columns:
        vix_lag = context["^VIX"].reindex(returns.index).ffill(limit=5).shift(1)
        labels = pd.Series("elevated", index=returns.index, dtype="object")
        labels[vix_lag < 16.0] = "calm"
        labels[vix_lag >= 25.0] = "stress"
        labels[vix_lag.isna()] = "unknown"
        return labels

    vol_lag = returns.rolling(21).std().shift(1)
    q33 = float(vol_lag.quantile(0.33))
    q80 = float(vol_lag.quantile(0.80))
    labels = pd.Series("elevated", index=returns.index, dtype="object")
    labels[vol_lag < q33] = "calm"
    labels[vol_lag >= q80] = "stress"
    labels[vol_lag.isna()] = "unknown"
    return labels


def compute_regime_snapshot(
    returns_core: pd.DataFrame,
    context: pd.DataFrame | None = None,
    window: int = 250,
    n_components: int = 2,
) -> dict[str, Any]:
    ar = compute_absorption_ratio(returns_core, window=window, n_components=n_components).dropna()
    latest_ar = float(ar.iloc[-1])
    ar_pct_rank = float((ar <= latest_ar).mean() * 100.0)
    ar_1y_ago = float(ar.iloc[-min(len(ar), 252)])
    ar_delta = latest_ar - ar_1y_ago

    # Recent vs. historical SPY-TLT correlation
    eq_bond_latest = None
    eq_bond_2022 = None
    eq_bond_calm = None
    eq_bond_series: list[dict[str, Any]] = []
    if "SPY" in returns_core.columns and "TLT" in returns_core.columns:
        eb = returns_core["SPY"].rolling(126).corr(returns_core["TLT"]).dropna()
        eq_bond_latest = round(float(eb.iloc[-1]), 3)
        s2022 = eb.loc["2022-01-01":"2022-12-31"]
        if not s2022.empty:
            eq_bond_2022 = round(float(s2022.mean()), 3)
        s_calm = eb.loc["2013-01-01":"2019-12-31"]
        if not s_calm.empty:
            eq_bond_calm = round(float(s_calm.mean()), 3)
        # Monthly downsample for compact UI chart
        eb_m = eb.resample("ME").last().dropna()
        eq_bond_series = [
            {"date": str(d.date()), "corr": round(float(v), 3)} for d, v in eb_m.items()
        ]

    # Latest 63-day correlation matrix vs long-run full-sample matrix
    tickers = list(returns_core.columns)
    corr_recent = returns_core.tail(63).corr().round(3)
    corr_long = returns_core.corr().round(3)
    corr_covid = returns_core.loc["2020-02-19":"2020-04-30"].corr().round(3)
    corr_2022 = returns_core.loc["2022-01-03":"2022-10-31"].corr().round(3)

    # Current objective fragility tier
    if ar_pct_rank >= 80:
        tier = "high"
        tier_label = "Tightly Coupled (Elevated Fragility)"
    elif ar_pct_rank >= 50:
        tier = "moderate"
        tier_label = "Moderately Coupled"
    else:
        tier = "low"
        tier_label = "Diversified (Normal Coupling)"

    ar_m = ar.resample("ME").last().dropna()
    ar_history = [{"date": str(d.date()), "value": round(float(v), 4)} for d, v in ar_m.items()]

    vix_latest = None
    if context is not None and "^VIX" in context.columns:
        v = context["^VIX"].dropna()
        if not v.empty:
            vix_latest = round(float(v.iloc[-1]), 2)

    return {
        "as_of": str(returns_core.index.max().date()),
        "absorption_ratio": round(latest_ar, 4),
        "absorption_percentile": round(ar_pct_rank, 1),
        "absorption_delta_1y": round(ar_delta, 4),
        "fragility_tier": tier,
        "fragility_label": tier_label,
        "vix_latest": vix_latest,
        "eq_bond_corr_latest": eq_bond_latest,
        "eq_bond_corr_2013_2019_avg": eq_bond_calm,
        "eq_bond_corr_2022_avg": eq_bond_2022,
        "absorption_history": ar_history,
        "eq_bond_history": eq_bond_series,
        "correlation_matrices": {
            "tickers": tickers,
            "recent_63d": corr_recent.to_numpy().tolist(),
            "long_run": corr_long.to_numpy().tolist(),
            "covid_2020": corr_covid.to_numpy().tolist(),
            "inflation_2022": corr_2022.to_numpy().tolist(),
        },
    }
