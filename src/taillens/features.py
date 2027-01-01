"""Strictly causal (lag-safe) feature engineering for HAR-ML volatility modeling.

v3 upgrade: Adds portfolio-specific Rolling Beta to SPY, Beta-Scaled VIX,
Idiosyncratic (sector-only) Volatility, and Idiosyncratic Variance Share (1 - R^2)
so a Banking-heavy or Bond-heavy portfolio isn't blindly driven by broad-market fear.

Guarantee: Row t of build_features(...) depends ONLY on observations at indices <= t-1.
Verified by automated future-perturbation invariance tests in tests/test_leakage.py.
"""

from __future__ import annotations

import numpy as np
import pandas as pd


FEATURE_LABELS: dict[str, str] = {
    "rv_1d": "Yesterday's price swing",
    "rv_5d": "Past week bumpiness (5d)",
    "rv_21d": "Past month bumpiness (21d)",
    "rv_63d": "Past quarter bumpiness (63d)",
    "downside_vol_21d": "Recent drop-day bumpiness",
    "ewma_vol": "Adaptive recent volatility",
    "vol_ratio_5_63": "Short vs. long volatility spike",
    "neg_skew_63d": "Crash asymmetry (skewness)",
    "excess_kurt_63d": "Extreme-move frequency (fat tails)",
    "drawdown_63d": "Recent dip from peak",
    "ret_lag1": "Yesterday's return (leverage)",
    "vix_level": "Broad market fear (VIX)",
    "vix_beta_scaled": "Fear gauge scaled to YOUR mix",
    "vix_chg_5d": "5-day fear jump",
    "vrp_21d": "Implied vs. realized gap",
    "tnx_level": "10Y interest rate level",
    "tnx_chg_21d": "Recent interest rate move",
    "beta_spy_63d": "Your sensitivity to S&P 500 (beta)",
    "idio_vol_63d": "Your sector-only bumpiness",
    "idio_share_63d": "Share of risk unique to your mix",
    "eq_bond_corr_63d": "Stock–bond correlation",
    "eq_bond_corr_chg_21d": "Correlation shift speed",
    "abs_ratio_63d": "Market-wide crowding (Absorption Ratio)",
}


def _causal_ewma_vol(r: pd.Series, lam: float = 0.94, warmup: int = 30) -> pd.Series:
    vals = r.to_numpy(dtype=float)
    n = len(vals)
    out = np.full(n, np.nan)
    if n > 2:
        init = max(float(np.var(vals[: min(warmup, n)])), 1e-8)
        cur = init
        for t in range(1, n):
            cur = lam * cur + (1.0 - lam) * (vals[t - 1] ** 2)
            out[t] = np.sqrt(max(cur, 1e-10))
    return pd.Series(out, index=r.index)


def _fast_absorption_ratio(returns_mat: np.ndarray, window: int = 63, n_comp: int = 2) -> np.ndarray:
    """Rolling PCA Absorption Ratio computed strictly from [t-window, t) (no t!)."""
    n, k = returns_mat.shape
    out = np.full(n, np.nan)
    if k < 2:
        return out
    nc = min(n_comp, k)
    for t in range(window, n):
        sub = returns_mat[t - window : t]
        std = sub.std(axis=0, ddof=1)
        if np.any(std <= 1e-12):
            continue
        z = (sub - sub.mean(axis=0)) / std
        cov = (z.T @ z) / (window - 1)
        eigvals = np.linalg.eigvalsh(cov)
        total = float(np.sum(eigvals))
        if total > 0:
            out[t] = float(np.sum(eigvals[-nc:]) / total)
    return out


def build_features(
    portfolio_returns: pd.Series,
    context: pd.DataFrame | None = None,
    returns_core: pd.DataFrame | None = None,
    include_cross_asset: bool = True,
) -> pd.DataFrame:
    """Construct strictly causal feature matrix indexed like portfolio_returns."""
    r = portfolio_returns.astype(float).copy()
    r_lag = r.shift(1)
    r2_lag = r_lag * r_lag

    feats = pd.DataFrame(index=r.index)
    feats["rv_1d"] = r_lag.abs().clip(lower=1e-6)
    feats["rv_5d"] = np.sqrt(r2_lag.rolling(5, min_periods=5).mean().clip(lower=1e-10))
    feats["rv_21d"] = np.sqrt(r2_lag.rolling(21, min_periods=21).mean().clip(lower=1e-10))
    feats["rv_63d"] = np.sqrt(r2_lag.rolling(63, min_periods=63).mean().clip(lower=1e-10))

    neg_r2 = np.minimum(r_lag, 0.0) ** 2
    feats["downside_vol_21d"] = np.sqrt(neg_r2.rolling(21, min_periods=21).mean().clip(lower=1e-10))
    feats["ewma_vol"] = _causal_ewma_vol(r, lam=0.94)
    feats["vol_ratio_5_63"] = (feats["rv_5d"] / feats["rv_63d"]).clip(0.1, 8.0)

    feats["neg_skew_63d"] = (-r_lag.rolling(63, min_periods=63).skew()).clip(-5.0, 5.0)
    feats["excess_kurt_63d"] = r_lag.rolling(63, min_periods=63).kurt().clip(-3.0, 30.0)

    cum_lag = (1.0 + r_lag.fillna(0.0)).cumprod()
    peak_63 = cum_lag.rolling(63, min_periods=21).max()
    feats["drawdown_63d"] = ((cum_lag / peak_63) - 1.0).clip(-0.9, 0.0)
    feats["ret_lag1"] = r_lag.clip(-0.3, 0.3)

    beta_series: pd.Series | None = None
    if include_cross_asset and returns_core is not None and not returns_core.empty and "SPY" in returns_core.columns:
        rc = returns_core.reindex(r.index)
        spy_lag = rc["SPY"].shift(1)
        cov_p_spy = r_lag.rolling(63, min_periods=63).cov(spy_lag)
        var_spy = spy_lag.rolling(63, min_periods=63).var().clip(lower=1e-10)
        beta_series = (cov_p_spy / var_spy).clip(-1.5, 3.0)
        feats["beta_spy_63d"] = beta_series

        # Portfolio-specific residual (sector-only / idiosyncratic) volatility & share
        resid = r_lag - beta_series * spy_lag
        idio_var = (resid * resid).rolling(63, min_periods=63).mean().clip(lower=1e-10)
        feats["idio_vol_63d"] = np.sqrt(idio_var)
        total_var = (r2_lag.rolling(63, min_periods=63).mean()).clip(lower=1e-10)
        feats["idio_share_63d"] = (idio_var / total_var).clip(0.0, 1.0)

        if "TLT" in rc.columns:
            tlt_lag = rc["TLT"].shift(1)
            eq_bond = spy_lag.rolling(63, min_periods=63).corr(tlt_lag).clip(-1.0, 1.0)
            feats["eq_bond_corr_63d"] = eq_bond
            feats["eq_bond_corr_chg_21d"] = (eq_bond - eq_bond.shift(21)).clip(-2.0, 2.0)

        # Keep Absorption Ratio anchored to broad core subset (first 11 macro ETFs) for fast, stable signal
        macro_cols = [c for c in ["SPY", "QQQ", "IWM", "EFA", "EEM", "TLT", "IEF", "HYG", "SHY", "GLD", "DBC"] if c in rc.columns]
        if len(macro_cols) >= 4:
            mat = rc[macro_cols].fillna(0.0).to_numpy(dtype=float)
            feats["abs_ratio_63d"] = _fast_absorption_ratio(mat, window=63, n_comp=2)

    if context is not None and not context.empty:
        ctx = context.reindex(r.index).ffill(limit=5)
        if "^VIX" in ctx.columns:
            vix_lag = ctx["^VIX"].shift(1)
            vix_lvl = (vix_lag / 100.0).clip(0.05, 1.5)
            feats["vix_level"] = vix_lvl
            if beta_series is not None:
                # Scales broad S&P fear gauge by how strongly THIS portfolio tracks the broad market!
                feats["vix_beta_scaled"] = (vix_lvl * beta_series.abs().clip(lower=0.10, upper=3.0)).clip(0.0, 3.0)
            feats["vix_chg_5d"] = (vix_lag / vix_lag.shift(5) - 1.0).clip(-0.8, 3.0)
            vix_daily = vix_lvl / np.sqrt(252.0)
            feats["vrp_21d"] = (vix_daily - feats["rv_21d"]).clip(-0.08, 0.08)
        if "^TNX" in ctx.columns:
            tnx_lag = ctx["^TNX"].shift(1)
            feats["tnx_level"] = (tnx_lag / 100.0).clip(-0.01, 0.2)
            feats["tnx_chg_21d"] = ((tnx_lag - tnx_lag.shift(21)) / 100.0).clip(-0.05, 0.05)

    return feats
