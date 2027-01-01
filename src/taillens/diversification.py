"""Institutional diversification & liquidity analytics.

Implements:
- Ledoit-Wolf shrinkage covariance (Ledoit & Wolf, 2004) via scikit-learn
- Meucci's (2009) Effective Number of Bets (ENB) using Shannon entropy of
  orthogonalized PCA risk contributions — compared transparently vs. noisy sample covariance
- FRTB-inspired weighted Liquidity Horizon (days to exit calmly under market stress)
- Plain-English correlation cluster detector (exposes hidden 'fake diversification')
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.covariance import LedoitWolf

from taillens.config import load_config


def _meucci_enb(cov: np.ndarray, weights: np.ndarray) -> float:
    """Meucci (2009) Shannon-entropy Effective Number of Bets on PCA orthogonal factors."""
    w = np.asarray(weights, dtype=float)
    w = w / np.sum(w)
    if cov.ndim < 2 or cov.shape[0] <= 1:
        return 1.0
    cov_sym = 0.5 * (cov + cov.T)
    eigvals, eigvecs = np.linalg.eigh(cov_sym)
    eigvals = np.maximum(eigvals, 1e-14)
    # Exposure to orthogonal principal portfolios
    w_tilde = eigvecs.T @ w
    var_contrib = (w_tilde * w_tilde) * eigvals
    total_var = float(np.sum(var_contrib))
    if total_var <= 1e-16:
        return 1.0
    p = var_contrib / total_var
    p_pos = p[p > 1e-12]
    entropy = -float(np.sum(p_pos * np.log(p_pos)))
    return float(np.exp(entropy))


def compute_institutional_diversification(
    returns_matrix: pd.DataFrame,
    weights: dict[str, float],
    lookback: int = 250,
) -> dict[str, Any]:
    cfg = load_config()
    lh_map = cfg.get("liquidity_horizons", {})
    catalog = cfg.get("asset_catalog", {})

    cols = [t for t in weights if t in returns_matrix.columns and weights[t] > 0]
    if not cols:
        return {"available": False}

    sub = returns_matrix[cols].dropna(how="any").tail(lookback)
    if len(sub) < 60:
        return {"available": False}

    w = np.array([weights[c] for c in cols], dtype=float)
    w = w / np.sum(w)
    X = sub.to_numpy(dtype=float)

    # Sample covariance vs. Ledoit-Wolf shrinkage covariance
    if len(cols) == 1:
        sample_cov = np.array([[float(np.var(X[:, 0], ddof=1))]])
        lw_cov = sample_cov.copy()
        shrinkage = 0.0
    else:
        sample_cov = np.cov(X, rowvar=False, ddof=1)
        lw = LedoitWolf(assume_centered=False).fit(X)
        lw_cov = lw.covariance_
        shrinkage = float(lw.shrinkage_)

    sample_enb = _meucci_enb(sample_cov, w)
    lw_enb = _meucci_enb(lw_cov, w)

    # Weighted FRTB-style liquidity exit horizon
    weighted_lh = float(sum(w[i] * float(lh_map.get(c, 20)) for i, c in enumerate(cols)))
    slowest_asset = max(cols, key=lambda c: float(lh_map.get(c, 20)))
    slowest_days = int(lh_map.get(slowest_asset, 20))
    if weighted_lh <= 14:
        liq_label = "Fast to exit"
        liq_note = f"Mostly liquid assets (~{weighted_lh:.0f}-day FRTB exit window)."
    elif weighted_lh <= 30:
        liq_label = "Moderate exit speed"
        liq_note = f"Balanced liquidity (~{weighted_lh:.0f}-day FRTB exit window; {slowest_asset} is slowest at {slowest_days}d)."
    else:
        liq_label = "Slower in a panic"
        liq_note = f"Contains slower-to-sell holdings (~{weighted_lh:.0f}-day FRTB exit window; {slowest_asset} = {slowest_days}d)."

    # Correlation-based cluster detection (corr >= 0.78 => effectively one shared bet!)
    if len(cols) > 1:
        std_lw = np.sqrt(np.maximum(np.diag(lw_cov), 1e-12))
        corr_lw = lw_cov / np.outer(std_lw, std_lw)
    else:
        corr_lw = np.array([[1.0]])

    visited = set()
    clusters: list[dict[str, Any]] = []
    for i in range(len(cols)):
        if i in visited:
            continue
        group = [i]
        visited.add(i)
        stack = [i]
        while stack:
            cur = stack.pop()
            for j in range(len(cols)):
                if j not in visited and corr_lw[cur, j] >= 0.78:
                    visited.add(j)
                    group.append(j)
                    stack.append(j)
        g_tickers = [cols[idx] for idx in group]
        g_names = [catalog.get(t, {}).get("simple", t) for t in g_tickers]
        g_money = float(sum(w[idx] for idx in group) * 100.0)
        clusters.append(
            {
                "tickers": g_tickers,
                "labels": g_names,
                "money_pct": round(g_money, 1),
                "size": len(g_tickers),
            }
        )
    clusters.sort(key=lambda c: c["money_pct"], reverse=True)

    overlapping_pairs = [c for c in clusters if c["size"] >= 2]
    n_hold = len(cols)
    if n_hold >= 2 and overlapping_pairs:
        tk_list = overlapping_pairs[0]["tickers"]
        if len(tk_list) == 2:
            tk_str = f"{tk_list[0]} and {tk_list[1]}"
        else:
            tk_str = ", ".join(tk_list[:-1]) + f" & {tk_list[-1]}"
        ov_headline = (
            f"You hold {n_hold} items, but {tk_str} move closely together — "
            f"mathematically closer to {lw_enb:.1f} independent bets."
        )
    elif n_hold == 1:
        ov_headline = f"All of your money sits in 1 holding ({cols[0]}) — 1.0 independent bet."
    else:
        ov_headline = f"You hold {n_hold} items acting like {lw_enb:.1f} independent bets (after noise shrinkage)."

    # PRIIPs-inspired 1–7 volatility risk scale based on Ledoit-Wolf annualized vol
    port_vol_ann = float(np.sqrt(max(w @ lw_cov @ w, 1e-12)) * np.sqrt(252.0) * 100.0)
    if port_vol_ann < 3.0:
        priips = 1
    elif port_vol_ann < 7.0:
        priips = 2
    elif port_vol_ann < 11.0:
        priips = 3
    elif port_vol_ann < 15.0:
        priips = 4
    elif port_vol_ann < 22.0:
        priips = 5
    elif port_vol_ann < 30.0:
        priips = 6
    else:
        priips = 7

    return {
        "available": True,
        "n_holdings": n_hold,
        "lw_enb": round(lw_enb, 2),
        "sample_enb": round(sample_enb, 2),
        "lw_shrinkage": round(shrinkage, 3),
        "lw_ann_vol_pct": round(port_vol_ann, 2),
        "priips_scale": priips,
        "overlap_headline": ov_headline,
        "clusters": clusters,
        "liquidity": {
            "weighted_days": round(weighted_lh, 1),
            "label": liq_label,
            "note": liq_note,
            "slowest_ticker": slowest_asset,
            "slowest_days": slowest_days,
        },
    }
