"""TailLens v4 Money Weather & real-user synthesis engine.

Translates institutional quantitative risk (FRTB 97.5% Expected Shortfall,
HAR-ML + AgACI, Ledoit-Wolf + Meucci ENB, FRTB Liquidity Horizons, PRIIPs 1-7,
Sleep-Line drawdowns, Goal Horizon bands, and 4 real historical crashes incl.
Aug 2024 Yen Carry Unwind) into calm, honest, zero-jargon answers.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from taillens.config import load_config
from taillens.data import MarketDataset, build_portfolio_returns
from taillens.diversification import compute_institutional_diversification
from taillens.exposure import compute_risk_decomposition
from taillens.personal import compute_horizon_reality, compute_sleep_line_check
from taillens.recovery import compute_episode_recovery, compute_history_comfort_stats

WEATHER_META = [
    (8.5, "calm", "Gentle Breeze", "calm", "Steady and quiet — small day-to-day ripples."),
    (13.0, "breezy", "Light Waves", "breezy", "Balanced ride — calm most days, occasional bumpy weeks."),
    (18.0, "waves", "Rolling Waves", "waves", "Noticeable swings — built for multi-year patience, not quick checks."),
    (25.0, "choppy", "High Energy", "choppy", "Sharp moves both ways — sector news can jolt this fast."),
    (999.0, "stormy", "Open Ocean", "stormy", "Fast, intense swings — expect big dips even in normal years."),
]


def classify_weather(ann_vol_pct: float, es975_pct: float, priips_scale: int = 4) -> dict[str, Any]:
    score = int(round(np.clip((ann_vol_pct / 34.0) * 100.0, 5, 98)))
    for max_v, wid, label, theme, liner in WEATHER_META:
        if ann_vol_pct <= max_v:
            return {
                "id": wid,
                "label": label,
                "theme": theme,
                "one_liner": liner,
                "arc_score": score,
                "priips_scale": int(priips_scale),
                "ann_vol_pct": round(ann_vol_pct, 1),
                "es975_pct": round(es975_pct, 2),
            }
    return {
        "id": "stormy",
        "label": "Open Ocean",
        "theme": "stormy",
        "one_liner": "Very sharp swings.",
        "arc_score": score,
        "priips_scale": int(priips_scale),
        "ann_vol_pct": round(ann_vol_pct, 1),
        "es975_pct": round(es975_pct, 2),
    }


def _build_storm_cards(
    dataset: MarketDataset,
    port_ret: pd.Series,
    var975_pct: float,
    es975_pct: float,
    median_abs_pct: float,
    peer_2023_map: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    storms: list[dict[str, Any]] = [
        {
            "id": "normal_day",
            "icon": "sun",
            "label": "Normal Day",
            "subtitle": "Most trading days",
            "pct_change": round(-median_abs_pct, 2),
            "is_range": True,
            "recovery_label": "Usually bounces back in days",
            "recovery_months": 0.1,
            "story": "On a typical day, this mix moves up or down by roughly this amount.",
            "peer_callout": None,
        },
        {
            "id": "rough_day",
            "icon": "rain",
            "label": "Rough Day (97.5%)",
            "subtitle": "About 2–3 out of 100 days",
            "pct_change": round(-var975_pct, 2),
            "is_range": False,
            "recovery_label": f"Avg loss past line: -{es975_pct:.2f}%",
            "recovery_months": 0.4,
            "story": "In ~2–3 out of every 100 trading days (~6/year), losses dip past this line — averaging the FRTB 97.5% Expected Shortfall.",
            "peer_callout": None,
        },
    ]

    key_eps = [
        ("covid_2020", "wave", "2020 Freeze", "Dash for cash"),
        ("inflation_2022", "storm", "2022 Rate Flip", "Stocks & bonds together"),
        ("bank_stress_2023", "bank", "2023 Bank Panic", "Banks fell · AI jumped"),
        ("yen_unwind_2024", "zap", "Aug 2024 Yen Shock", "VIX briefly hit ~65"),
    ]
    cfg = load_config()
    ep_map = {e["id"]: e for e in cfg["crisis_episodes"]}

    for ep_id, icon, label, subtitle in key_eps:
        ep = ep_map.get(ep_id)
        if not ep:
            continue
        rec = compute_episode_recovery(port_ret, ep["start"], ep["end"])
        if not rec.get("available"):
            continue
        callout = None
        if ep_id == "bank_stress_2023" and peer_2023_map:
            ai_r = peer_2023_map.get("ai_tech_heavy")
            bk_r = peer_2023_map.get("banking_bonds")
            if ai_r is not None and bk_r is not None:
                callout = {
                    "banks_pct": round(bk_r, 1),
                    "ai_pct": round(ai_r, 1),
                    "text": f"Same 3 months: Banks {bk_r:+.1f}% vs. AI & Tech {ai_r:+.1f}%",
                }
        headline_pct = rec["total_return_pct"] if ep_id == "bank_stress_2023" else rec["max_drawdown_pct"]
        storms.append(
            {
                "id": ep_id,
                "icon": icon,
                "label": label,
                "subtitle": subtitle,
                "pct_change": round(headline_pct, 1),
                "max_drawdown_pct": rec["max_drawdown_pct"],
                "total_return_pct": rec["total_return_pct"],
                "is_range": False,
                "recovery_label": rec["recovery_label"],
                "recovery_months": rec["recovery_months"],
                "still_recovering": rec["still_recovering"],
                "story": ep["note"],
                "peer_callout": callout,
            }
        )
    return storms


def _peer_2023_returns(dataset: MarketDataset) -> dict[str, float]:
    cfg = load_config()
    out: dict[str, float] = {}
    for pid, meta in cfg["portfolios"].items():
        cols = [k for k in meta["weights"] if k in dataset.returns_core.columns]
        sub = dataset.returns_core[cols].loc["2023-03-01":"2023-05-31"].dropna(how="any")
        if sub.empty:
            continue
        wv = np.array([meta["weights"][c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        out[pid] = float((np.prod(1.0 + sub.to_numpy(dtype=float) @ wv) - 1.0) * 100.0)
    return out


def build_weather_card(
    dataset: MarketDataset,
    portfolio_id: str,
    label: str,
    weights: dict[str, float],
    var975_pct: float,
    es975_pct: float,
    ann_vol_pct: float,
    var99_pct: float | None = None,
    es99_pct: float | None = None,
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
        cols = [k for k in weights if k in merged.columns and weights[k] > 0]
        sub = merged[cols].dropna(how="any")
        wv = np.array([weights[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        port_ret = pd.Series(sub.to_numpy(dtype=float) @ wv, index=sub.index)
        all_mat = merged
    else:
        port_ret, norm_w, _, _ = build_portfolio_returns(dataset, weights)
        weights = norm_w
        all_mat = dataset.returns_core.copy()
        if dataset.returns_optional is not None:
            for c in dataset.returns_optional.columns:
                all_mat[c] = dataset.returns_optional[c]

    comfort = compute_history_comfort_stats(port_ret)
    diversification = compute_institutional_diversification(all_mat, weights, lookback=250)
    priips = int(diversification.get("priips_scale", 4)) if diversification.get("available") else 4
    weather = classify_weather(ann_vol_pct, es975_pct, priips_scale=priips)
    if var99_pct is not None:
        weather["var99_pct"] = round(var99_pct, 2)
    if es99_pct is not None:
        weather["es99_pct"] = round(es99_pct, 2)
    weather["var975_pct"] = round(var975_pct, 2)

    exposure = compute_risk_decomposition(
        returns_matrix=all_mat,
        weights=weights,
        spy_returns=dataset.returns_core.get("SPY"),
        live_meta=live_meta,
        lookback=250,
    )
    horizons = compute_horizon_reality(port_ret)
    sleep_line = compute_sleep_line_check(port_ret, sleep_drop_pct=15.0)
    peer_23 = _peer_2023_returns(dataset)
    storms = _build_storm_cards(
        dataset=dataset,
        port_ret=port_ret,
        var975_pct=var975_pct,
        es975_pct=es975_pct,
        median_abs_pct=comfort["median_daily_abs_pct"] or 0.5,
        peer_2023_map=peer_23,
    )

    cfg = load_config()
    race_ids = ["all_weather", "classic_60_40", "banking_bonds", "ai_tech_heavy"]
    race_data: dict[str, list[dict[str, Any]]] = {}
    crash_paths: dict[str, dict[str, Any]] = {}
    peer_series_map: dict[str, pd.Series] = {}
    for pid in race_ids:
        pm = cfg["portfolios"].get(pid)
        if not pm:
            continue
        cols = [k for k in pm["weights"] if k in dataset.returns_core.columns]
        full_sub = dataset.returns_core[cols].dropna(how="any")
        wv = np.array([pm["weights"][c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        peer_series_map[pid] = pd.Series(full_sub.to_numpy(dtype=float) @ wv, index=full_sub.index)

    for ep_id, start, end, metric, post_pad in [
        ("covid_2020", "2020-02-19", "2020-04-30", "dd", 95),
        ("inflation_2022", "2022-01-03", "2022-10-31", "dd", 260),
        ("bank_stress_2023", "2023-03-01", "2023-05-31", "total", 30),
        ("yen_unwind_2024", "2024-07-16", "2024-08-09", "dd", 85),
    ]:
        rows: list[dict[str, Any]] = []
        for pid in race_ids:
            full_ser = peer_series_map.get(pid)
            if full_ser is None:
                continue
            pm = cfg["portfolios"][pid]
            rec_p = compute_episode_recovery(full_ser, start, end)
            if not rec_p.get("available"):
                continue
            val = float(rec_p["total_return_pct"] if metric == "total" else rec_p["max_drawdown_pct"])
            rows.append(
                {
                    "id": pid,
                    "label": pm.get("short_label", pm["label"]),
                    "pct": round(val, 1),
                    "is_current": pid == portfolio_id,
                }
            )
        if portfolio_id not in race_ids:
            rec_c = compute_episode_recovery(port_ret, start, end)
            if rec_c.get("available"):
                vc = float(rec_c["total_return_pct"] if metric == "total" else rec_c["max_drawdown_pct"])
                rows.insert(0, {"id": portfolio_id, "label": "Your Mix", "pct": round(vc, 1), "is_current": True})
        race_data[ep_id] = rows

        # Build aligned daily wealth paths ($100 base -> scaled live to user's totalAmount on UI)
        win_base = port_ret.loc[start:].iloc[: min(len(port_ret.loc[start:]), len(port_ret.loc[start:end]) + post_pad)]
        if len(win_base) >= 10:
            # Downsample cleanly to <= 95 frames so animated replay stays silky smooth
            step = max(1, len(win_base) // 90)
            p_dates = list(win_base.index[::step])
            if win_base.index[-1] not in p_dates:
                p_dates.append(win_base.index[-1])
            d_idx = pd.DatetimeIndex(p_dates)

            def _norm_path(ser: pd.Series) -> list[float]:
                sub_p = ser.loc[win_base.index[0]:win_base.index[-1]].dropna()
                if sub_p.empty:
                    return []
                c = (1.0 + sub_p).cumprod()
                c = (c / float(c.iloc[0])) * 100.0
                return [round(float(c.reindex(d_idx, method="ffill").fillna(100.0).iloc[i]), 2) for i in range(len(d_idx))]

            peers_paths = {
                pid: {
                    "label": cfg["portfolios"][pid].get("short_label", cfg["portfolios"][pid]["label"]),
                    "values": _norm_path(peer_series_map[pid]),
                }
                for pid in race_ids
                if pid in peer_series_map and pid != portfolio_id
            }
            crash_paths[ep_id] = {
                "dates": [str(dt.date()) for dt in d_idx],
                "episode_end": end,
                "current": _norm_path(port_ret),
                "peers": peers_paths,
            }

    return {
        "portfolio_id": portfolio_id,
        "label": label,
        "weights": {k: round(v, 5) for k, v in weights.items()},
        "weather": weather,
        "comfort": comfort,
        "diversification": diversification,
        "horizons": horizons,
        "sleep_line": sleep_line,
        "storms": storms,
        "race_by_storm": race_data,
        "crash_paths": crash_paths,
        "sectors": exposure.get("sectors", []),
        "holdings": exposure.get("holdings", []),
        "concentration": exposure.get("concentration"),
        "beta_profile": exposure.get("beta_profile"),
    }


def simulate_cushion_shift(
    dataset: MarketDataset,
    weights: dict[str, float],
    cushion_ticker: str = "SHY",
    shift_pct: float = 20.0,
    extra_returns: dict[str, pd.Series] | None = None,
) -> dict[str, Any]:
    """Real Ledoit-Wolf + empirical tail what-if: shift X% proportionally into a cushion asset."""
    ctk = cushion_ticker.strip().upper()
    if ctk not in ("SHY", "IEF", "GLD"):
        raise ValueError("Cushion asset must be SHY (cash-like bonds), IEF (govt bonds), or GLD (gold).")
    s_frac = float(np.clip(shift_pct, 0.0, 50.0)) / 100.0

    # Normalize original weights
    clean = {k.strip().upper(): float(v) for k, v in weights.items() if float(v) > 0}
    tot = sum(clean.values())
    if tot <= 0:
        raise ValueError("Portfolio weights must sum to > 0.")
    orig_w = {k: v / tot for k, v in clean.items()}

    # Shifted weights: scale existing down by (1 - s_frac) and add s_frac to cushion
    new_w = {k: v * (1.0 - s_frac) for k, v in orig_w.items()}
    new_w[ctk] = new_w.get(ctk, 0.0) + s_frac
    new_w = {k: v for k, v in new_w.items() if v > 1e-6}

    all_mat = dataset.returns_core.copy()
    if dataset.returns_optional is not None:
        for c in dataset.returns_optional.columns:
            all_mat[c] = dataset.returns_optional[c]
    if extra_returns:
        for c, ser in extra_returns.items():
            all_mat[c] = ser.reindex(all_mat.index)

    def _stats_for(wm: dict[str, float]) -> dict[str, Any]:
        cols = [k for k in wm if k in all_mat.columns]
        sub = all_mat[cols].dropna(how="any")
        wv = np.array([wm[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        ser = pd.Series(sub.to_numpy(dtype=float) @ wv, index=sub.index)
        div = compute_institutional_diversification(all_mat, wm, lookback=250)
        exp = compute_risk_decomposition(all_mat, wm, spy_returns=dataset.returns_core.get("SPY"), lookback=250)
        # Empirical 97.5% Expected Shortfall on trailing 500d (fast, strictly real data)
        tail_sample = ser.tail(500).to_numpy(dtype=float)
        q = float(np.quantile(tail_sample, 0.025))
        tail = tail_sample[tail_sample <= q]
        es_pct = round(max(-float(np.mean(tail)) if len(tail) else -q, -q) * 100.0, 2)
        var_pct = round(max(-q, 0.0) * 100.0, 2)
        rec_22 = compute_episode_recovery(ser, "2022-01-03", "2022-10-31")
        rec_24 = compute_episode_recovery(ser, "2024-07-16", "2024-08-09")
        return {
            "weights": {k: round(v, 5) for k, v in wm.items()},
            "es975_pct": es_pct,
            "var975_pct": var_pct,
            "ann_vol_pct": div.get("lw_ann_vol_pct"),
            "priips_scale": div.get("priips_scale"),
            "lw_enb": div.get("lw_enb"),
            "n_holdings": div.get("n_holdings"),
            "liquidity_days": (div.get("liquidity") or {}).get("weighted_days"),
            "dd_2022_pct": rec_22.get("max_drawdown_pct") if rec_22.get("available") else None,
            "dd_2024_pct": rec_24.get("max_drawdown_pct") if rec_24.get("available") else None,
            "sectors": exp.get("sectors", []),
        }

    return {
        "cushion_ticker": ctk,
        "shift_pct": round(s_frac * 100.0, 1),
        "before": _stats_for(orig_w),
        "after": _stats_for(new_w),
        "note": "Educational what-if simulation on past market history — not investment advice.",
    }


def compute_mix_diff(
    dataset: MarketDataset,
    bench_portfolios: dict[str, Any],
    from_id: str,
    to_id: str,
) -> dict[str, Any]:
    """Compare Mix A vs. Mix B purely observationally (zero buy/sell recommendation!)."""
    cfg = load_config()
    if from_id not in bench_portfolios or to_id not in bench_portfolios:
        raise ValueError("Unknown portfolio id for mix comparison.")
    a_key = "alpha_0.025" if "alpha_0.025" in bench_portfolios[from_id] else "alpha_0.01"
    b_key = "alpha_0.025" if "alpha_0.025" in bench_portfolios[to_id] else "alpha_0.01"
    a = bench_portfolios[from_id][a_key]
    b = bench_portfolios[to_id][b_key]

    fc_a = a["latest_forecasts"].get("har_ml_agaci") or a["latest_forecasts"]["har_ml_aci"]
    fc_b = b["latest_forecasts"].get("har_ml_agaci") or b["latest_forecasts"]["har_ml_aci"]

    ea = fc_a["es_1d_pct"]
    eb = fc_b["es_1d_pct"]
    va = fc_a["var_1d_pct"]
    vb = fc_b["var_1d_pct"]
    vola = a["portfolio_summary"]["annualized_vol_pct"]
    volb = b["portfolio_summary"]["annualized_vol_pct"]

    ra, _, _, _ = build_portfolio_returns(dataset, cfg["portfolios"][from_id]["weights"])
    rb, _, _, _ = build_portfolio_returns(dataset, cfg["portfolios"][to_id]["weights"])
    rec_a = compute_episode_recovery(ra, "2022-01-03", "2022-10-31")
    rec_b = compute_episode_recovery(rb, "2022-01-03", "2022-10-31")

    return {
        "from_id": from_id,
        "to_id": to_id,
        "from_label": a["portfolio_label"],
        "to_label": b["portfolio_label"],
        "es975_from_pct": round(-ea, 2),
        "es975_to_pct": round(-eb, 2),
        "es975_delta_pp": round(ea - eb, 2),
        "rough_day_from_pct": round(-va, 2),
        "rough_day_to_pct": round(-vb, 2),
        "rough_day_delta_pp": round(va - vb, 2),
        "vol_from_pct": round(vola, 1),
        "vol_to_pct": round(volb, 1),
        "enb_from": (a.get("diversification") or {}).get("lw_enb"),
        "enb_to": (b.get("diversification") or {}).get("lw_enb"),
        "dd_2022_from_pct": rec_a.get("max_drawdown_pct"),
        "dd_2022_to_pct": rec_b.get("max_drawdown_pct"),
        "rec_2022_from": rec_a.get("recovery_label"),
        "rec_2022_to": rec_b.get("recovery_label"),
        "note": "Historical comparison only — calmer mixes typically trade off upside in strong rallies. Not investment advice.",
    }
