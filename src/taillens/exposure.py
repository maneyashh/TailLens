"""Portfolio-specific risk decomposition (Euler contributions), sector concentration,
market-beta sensitivity, and peer-mix comparisons.

Solves the key user question: 'If I hold Banks + Bonds and AI crashes, does the tool
actually measure MY holdings' risk instead of generic market risk?'
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from taillens.config import load_config
from taillens.data import MarketDataset


def _lookup_catalog(ticker: str, catalog: dict[str, Any], live_meta: dict[str, Any] | None = None) -> dict[str, str]:
    if ticker in catalog:
        return catalog[ticker]
    if live_meta and ticker in live_meta:
        lm = live_meta[ticker]
        return {
            "name": lm.get("name", ticker),
            "simple": lm.get("name", ticker),
            "sector": lm.get("sector", "Custom Stock"),
            "kind": lm.get("kind", "Stock"),
        }
    return {"name": ticker, "simple": ticker, "sector": "Custom Stock", "kind": "Stock"}


def compute_risk_decomposition(
    returns_matrix: pd.DataFrame,
    weights: dict[str, float],
    spy_returns: pd.Series | None = None,
    live_meta: dict[str, Any] | None = None,
    lookback: int = 250,
) -> dict[str, Any]:
    """Exact Euler variance contribution per holding and per sector/bond group.

    Guaranteed mathematical identity: sum(risk_share_pct) == 100.0%.
    """
    cfg = load_config()
    catalog = cfg.get("asset_catalog", {})
    cols = [t for t in weights.keys() if t in returns_matrix.columns]
    if not cols:
        return {"holdings": [], "sectors": [], "concentration": None, "beta_profile": None}

    sub = returns_matrix[cols].dropna(how="any").tail(lookback)
    if len(sub) < 60:
        return {"holdings": [], "sectors": [], "concentration": None, "beta_profile": None}

    w = np.array([weights[c] for c in cols], dtype=float)
    w = w / np.sum(w)
    cov = np.cov(sub.to_numpy(dtype=float), rowvar=False, ddof=1)
    if cov.ndim == 0:
        cov = np.array([[float(cov)]])
    port_var = float(w @ cov @ w)
    port_vol = np.sqrt(max(port_var, 1e-12))

    # Marginal Contribution to Risk (MCR) and Component Contribution to Risk (CCR)
    mcr = (cov @ w) / max(port_vol, 1e-9)
    ccr = w * mcr  # sums exactly to port_vol!
    risk_shares = ccr / max(float(np.sum(ccr)), 1e-12)

    holdings: list[dict[str, Any]] = []
    sector_money: dict[str, float] = {}
    sector_risk: dict[str, float] = {}

    for i, t in enumerate(cols):
        info = _lookup_catalog(t, catalog, live_meta)
        sec = info.get("sector", "Other")
        money_pct = float(w[i] * 100.0)
        risk_pct = float(risk_shares[i] * 100.0)
        ann_vol = float(np.sqrt(max(cov[i, i], 0.0)) * np.sqrt(252.0) * 100.0)

        holdings.append(
            {
                "ticker": t,
                "name": info.get("name", t),
                "simple": info.get("simple", t),
                "sector": sec,
                "kind": info.get("kind", "ETF"),
                "money_pct": round(money_pct, 1),
                "risk_pct": round(risk_pct, 1),
                "annualized_vol_pct": round(ann_vol, 1),
            }
        )
        sector_money[sec] = sector_money.get(sec, 0.0) + money_pct
        sector_risk[sec] = sector_risk.get(sec, 0.0) + risk_pct

    holdings.sort(key=lambda d: d["risk_pct"], reverse=True)
    sectors = [
        {
            "sector": sec,
            "money_pct": round(sector_money[sec], 1),
            "risk_pct": round(sector_risk[sec], 1),
        }
        for sec in sector_money
    ]
    sectors.sort(key=lambda d: d["risk_pct"], reverse=True)

    # Effective Number of Bets (ENB) based on positive risk shares
    pos_rs = np.maximum(risk_shares, 0.0)
    if np.sum(pos_rs) > 0:
        pos_rs = pos_rs / np.sum(pos_rs)
        hhi_risk = float(np.sum(pos_rs * pos_rs))
        enb = 1.0 / max(hhi_risk, 1e-6)
    else:
        enb = 1.0

    top_sec = sectors[0] if sectors else None
    top_holding = holdings[0] if holdings else None

    if top_sec and top_sec["risk_pct"] >= 70:
        conc_tier = "high"
        conc_headline = (
            f"You put {top_sec['money_pct']:.0f}% of your money in {top_sec['sector']}, "
            f"yet {top_sec['risk_pct']:.0f}% of your actual risk comes from {top_sec['sector']}."
        )
    elif top_sec and top_sec["risk_pct"] >= 45:
        conc_tier = "moderate"
        conc_headline = (
            f"{top_sec['sector']} holds {top_sec['money_pct']:.0f}% of your money "
            f"and drives {top_sec['risk_pct']:.0f}% of your total price swings."
        )
    else:
        conc_tier = "diversified"
        conc_headline = "Your risk is spread across multiple independent industries and asset types."

    # Portfolio-specific beta & R^2 vs S&P 500 (proves Banking/Bonds vs AI/Tech sensitivity!)
    beta_profile = None
    if spy_returns is not None:
        port_s = pd.Series(sub.to_numpy(dtype=float) @ w, index=sub.index)
        spy_s = spy_returns.reindex(sub.index)
        mask = port_s.notna() & spy_s.notna()
        if mask.sum() >= 60:
            p_arr = port_s[mask].to_numpy(dtype=float)
            s_arr = spy_s[mask].to_numpy(dtype=float)
            s_var = float(np.var(s_arr, ddof=1))
            beta = float(np.cov(p_arr, s_arr, ddof=1)[0, 1] / max(s_var, 1e-12))
            corr = float(np.corrcoef(p_arr, s_arr)[0, 1]) if np.std(p_arr) > 1e-12 else 0.0
            r2 = float(np.clip(corr * corr, 0.0, 1.0))
            idio_pct = round((1.0 - r2) * 100.0, 1)
            if abs(beta) >= 1.2:
                beta_plain = f"Moves harder than the broad US market ({beta:.2f}× sensitivity)."
            elif abs(beta) >= 0.7:
                beta_plain = f"Moves roughly in step with the broad US market ({beta:.2f}× sensitivity)."
            elif abs(beta) >= 0.3:
                beta_plain = f"Milder than the broad US market ({beta:.2f}× sensitivity)."
            else:
                beta_plain = f"Mostly independent from stock-market swings ({beta:.2f}× sensitivity)."

            beta_profile = {
                "beta_to_spy": round(beta, 2),
                "market_driven_pct": round(r2 * 100.0, 1),
                "sector_unique_pct": idio_pct,
                "plain_summary": beta_plain,
                "idio_note": (
                    f"{idio_pct:.0f}% of your portfolio's ups and downs are driven by your specific "
                    "sectors/bonds rather than the overall S&P 500."
                ),
            }

    return {
        "holdings": holdings,
        "sectors": sectors,
        "concentration": {
            "effective_bets": round(enb, 2),
            "tier": conc_tier,
            "headline": conc_headline,
            "top_sector": top_sec,
            "top_holding": top_holding,
        },
        "beta_profile": beta_profile,
        "lookback_days": int(len(sub)),
    }


def compute_peer_comparison(
    dataset: MarketDataset,
    current_weights: dict[str, float] | None,
    current_label: str,
    current_var99_pct: float,
    current_ann_vol_pct: float,
) -> list[dict[str, Any]]:
    """Fast side-by-side comparison across classic benchmarks so users feel relative risk immediately."""
    cfg = load_config()
    peer_ids = ["all_weather", "classic_60_40", "banking_bonds", "ai_tech_heavy"]
    z99 = -float(stats.norm.ppf(0.01))
    out: list[dict[str, Any]] = []

    def _ep_dd(rets_df: pd.DataFrame, wmap: dict[str, float], start: str, end: str) -> float | None:
        cols = [k for k in wmap if k in rets_df.columns]
        if not cols:
            return None
        sub = rets_df[cols].loc[start:end].dropna(how="any")
        if len(sub) < 10:
            return None
        wv = np.array([wmap[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        pr = sub.to_numpy(dtype=float) @ wv
        cum = np.cumprod(1.0 + pr)
        peak = np.maximum.accumulate(cum)
        return round(float(np.min(cum / peak - 1.0) * 100.0), 1)

    def _ep_total_ret(rets_df: pd.DataFrame, wmap: dict[str, float], start: str, end: str) -> float | None:
        cols = [k for k in wmap if k in rets_df.columns]
        if not cols:
            return None
        sub = rets_df[cols].loc[start:end].dropna(how="any")
        if len(sub) < 10:
            return None
        wv = np.array([wmap[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        pr = sub.to_numpy(dtype=float) @ wv
        return round(float((np.prod(1.0 + pr) - 1.0) * 100.0), 1)

    for pid in peer_ids:
        if pid not in cfg["portfolios"]:
            continue
        p = cfg["portfolios"][pid]
        wmap = p["weights"]
        cols = list(wmap.keys())
        sub = dataset.returns_core[cols].dropna(how="any").tail(250)
        wv = np.array([wmap[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        pr = sub.to_numpy(dtype=float) @ wv
        sig = float(np.std(pr, ddof=1))
        # Empirical 1-year tail buffer approx (scaled conservatively with Student-t(6) ~1.12x vs Normal for fair quick compare)
        est_var99 = round(sig * z99 * 1.12 * 100.0, 2)
        out.append(
            {
                "portfolio_id": pid,
                "label": p.get("short_label", p["label"]),
                "description": p["description"],
                "ann_vol_pct": round(sig * np.sqrt(252.0) * 100.0, 1),
                "bad_day_var99_pct": est_var99,
                "dd_2022_pct": _ep_dd(dataset.returns_core, wmap, "2022-01-03", "2022-10-31"),
                "dd_2023_banks_pct": _ep_total_ret(dataset.returns_core, wmap, "2023-03-01", "2023-05-31"),
                "is_current": False,
            }
        )

    # Also compute actual 2022 drawdown & 2023 SVB episode total return for user's current mix
    if current_weights:
        dd22 = _ep_dd(dataset.returns_core, current_weights, "2022-01-03", "2022-10-31")
        dd23 = _ep_total_ret(dataset.returns_core, current_weights, "2023-03-01", "2023-05-31")
    else:
        dd22, dd23 = None, None

    # Insert/highlight current user mix cleanly
    out.insert(
        0,
        {
            "portfolio_id": "current",
            "label": f"Your Mix ({current_label})",
            "description": "Your currently selected portfolio.",
            "ann_vol_pct": round(current_ann_vol_pct, 1),
            "bad_day_var99_pct": round(current_var99_pct, 2),
            "dd_2022_pct": dd22,
            "dd_2023_banks_pct": dd23,
            "is_current": True,
        },
    )
    return out
