"""Real historical recovery-time, calm-share, and empirical 1-year range analytics.

Every metric is measured strictly from observed historical returns (no fabricated projections).
Helps beginners feel time perspective — not just scary peak-to-trough drops.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def compute_episode_recovery(
    returns: pd.Series,
    ep_start: str,
    ep_end: str,
) -> dict[str, Any]:
    """Compute real drawdown and trading days/months from peak to full recovery."""
    r = returns.dropna().sort_index()
    if r.empty:
        return {"available": False}

    # Start equity curve just before episode start to capture true pre-crash peak
    pre = r.loc[:ep_start].iloc[:-1]
    start_anchor = pre.index[-1] if len(pre) > 0 else r.loc[ep_start:].index[0]
    sub = r.loc[start_anchor:]
    if len(sub) < 10:
        return {"available": False}

    cum = (1.0 + sub).cumprod()
    # Peak strictly inside the [start_anchor, ep_end] episode window
    ep_window = cum.loc[start_anchor:ep_end]
    if ep_window.empty:
        return {"available": False}

    # Compute true max peak-to-trough drawdown across [start_anchor, ep_end]
    # (Avoids picking a post-recovery new high near ep_end and missing the crash trough!)
    running_peak = ep_window.cummax()
    dd = ep_window / running_peak - 1.0
    trough_date = dd.idxmin()
    peak_date = ep_window.loc[:trough_date].idxmax()
    peak_val = float(ep_window.loc[peak_date])
    trough_val = float(ep_window.loc[trough_date])
    max_dd_pct = float(dd.loc[trough_date] * 100.0)

    # First date after trough where cumulative wealth regained pre-crash peak
    post_trough = cum.loc[trough_date:].iloc[1:]
    recovered = post_trough[post_trough >= peak_val]
    if max_dd_pct >= -0.05:
        rec_date = trough_date
        rec_months = 0.0
        still_recovering = False
        rec_label = "No pullback in window"
    elif not recovered.empty:
        rec_date = recovered.index[0]
        rec_cal_days = int((rec_date - peak_date).days)
        rec_months = round(rec_cal_days / 30.4375, 1)
        still_recovering = False
        wk_n = max(1, round(rec_cal_days / 7))
        rec_label = (
            f"Recovered in ~{wk_n} {'wk' if wk_n == 1 else 'wks'}"
            if rec_months < 2.0
            else f"Recovered in ~{rec_months:.1f} mo"
        )
    else:
        rec_date = None
        rec_cal_days = None
        rec_months = None
        still_recovering = True
        rec_label = "Still climbing back"

    ep_pure = r.loc[ep_start:ep_end]
    total_ret_pct = float(((1.0 + ep_pure).prod() - 1.0) * 100.0) if not ep_pure.empty else 0.0

    return {
        "available": True,
        "peak_date": str(peak_date.date()),
        "trough_date": str(trough_date.date()),
        "recovery_date": str(rec_date.date()) if rec_date is not None else None,
        "recovery_months": rec_months,
        "recovery_label": rec_label,
        "still_recovering": still_recovering,
        "max_drawdown_pct": round(max_dd_pct, 1),
        "total_return_pct": round(total_ret_pct, 1),
    }


def compute_history_comfort_stats(returns: pd.Series) -> dict[str, Any]:
    """Compute calm, reassuring real-history perspective metrics."""
    r = returns.dropna().sort_index()
    if len(r) < 260:
        return {
            "median_daily_abs_pct": None,
            "pct_days_within_5pct_of_high": None,
            "rolling_1y_p10_pct": None,
            "rolling_1y_median_pct": None,
            "rolling_1y_p90_pct": None,
            "positive_1y_windows_pct": None,
            "years_covered": 0,
        }

    cum = (1.0 + r).cumprod()
    dd = cum / cum.cummax() - 1.0
    within_5 = float((dd >= -0.05).mean() * 100.0)
    median_abs = float(r.abs().median() * 100.0)

    # Trailing 252-day simple returns (strictly realized historical windows)
    roll_1y = (cum / cum.shift(252) - 1.0).dropna() * 100.0
    pos_1y = float((roll_1y > 0).mean() * 100.0)
    years = round(float(len(r) / 252.0), 1)

    return {
        "median_daily_abs_pct": round(median_abs, 2),
        "pct_days_within_5pct_of_high": round(within_5, 0),
        "rolling_1y_p10_pct": round(float(np.quantile(roll_1y, 0.10)), 1),
        "rolling_1y_median_pct": round(float(np.quantile(roll_1y, 0.50)), 1),
        "rolling_1y_p90_pct": round(float(np.quantile(roll_1y, 0.90)), 1),
        "positive_1y_windows_pct": round(pos_1y, 0),
        "years_covered": years,
    }
