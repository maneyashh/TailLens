"""Real-user personalization: Sleep-Line check, Goal Horizon rolling reality, and plain-English alias search."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


# Offline plain-English aliases so users NEVER have to memorize ETF tickers or codes
ASSET_ALIASES: list[dict[str, Any]] = [
    # Built-in 22 offline ETFs (instant, zero network needed)
    {"query": "us market s&p 500 sp500 spy stocks index", "ticker": "SPY", "label": "US Big Companies (S&P 500)", "sector": "Broad Market", "offline": True},
    {"query": "nasdaq qqq tech growth big tech", "ticker": "QQQ", "label": "Top Tech & Growth (Nasdaq-100)", "sector": "Tech & AI", "offline": True},
    {"query": "small cap iwm russell small companies", "ticker": "IWM", "label": "US Small Companies", "sector": "Broad Market", "offline": True},
    {"query": "international global europe japan efa developed", "ticker": "EFA", "label": "Global Stocks (Europe & Japan)", "sector": "Global", "offline": True},
    {"query": "emerging markets india china brazil eem developing", "ticker": "EEM", "label": "Emerging Markets", "sector": "Global", "offline": True},
    {"query": "banks banking finance financials xlf jpmorgan", "ticker": "XLF", "label": "Banks & Financial Companies", "sector": "Banking", "offline": True},
    {"query": "software technology xlk cloud it", "ticker": "XLK", "label": "Software & Tech Sector", "sector": "Tech & AI", "offline": True},
    {"query": "ai chips semiconductors smh nvidia gpu hardware", "ticker": "SMH", "label": "AI Chips & Semiconductors", "sector": "Tech & AI", "offline": True},
    {"query": "healthcare pharma medicine hospitals xlv", "ticker": "XLV", "label": "Healthcare & Pharma", "sector": "Healthcare", "offline": True},
    {"query": "energy oil gas petroleum xle", "ticker": "XLE", "label": "Oil, Gas & Energy", "sector": "Energy", "offline": True},
    {"query": "essentials consumer staples food grocery xlp", "ticker": "XLP", "label": "Everyday Essentials", "sector": "Defensive", "offline": True},
    {"query": "utilities power electricity water xlu", "ticker": "XLU", "label": "Utilities & Power", "sector": "Defensive", "offline": True},
    {"query": "industrials factories transport airlines xli", "ticker": "XLI", "label": "Industrials & Transport", "sector": "Industrials", "offline": True},
    {"query": "real estate property reit housing vnq", "ticker": "VNQ", "label": "Real Estate (REITs)", "sector": "Real Estate", "offline": True},
    {"query": "cash short bonds treasury bills shy liquid safe", "ticker": "SHY", "label": "Cash-Like Short Bonds (1–3Y)", "sector": "Safe Bonds", "offline": True},
    {"query": "govt bonds government treasury ief medium bonds", "ticker": "IEF", "label": "Mid-Term Govt Bonds (7–10Y)", "sector": "Safe Bonds", "offline": True},
    {"query": "long bonds tlt 20 year treasury", "ticker": "TLT", "label": "Long Govt Bonds (20+Y)", "sector": "Long Bonds", "offline": True},
    {"query": "inflation protected tip tips", "ticker": "TIP", "label": "Inflation-Protected Bonds", "sector": "Safe Bonds", "offline": True},
    {"query": "corporate bonds safe company bonds lqd", "ticker": "LQD", "label": "Safe Company Bonds", "sector": "Corporate Bonds", "offline": True},
    {"query": "high yield junk risky company bonds hyg", "ticker": "HYG", "label": "Riskier Company Bonds", "sector": "Corporate Bonds", "offline": True},
    {"query": "gold bullion gld precious metal", "ticker": "GLD", "label": "Gold", "sector": "Gold & Commodities", "offline": True},
    {"query": "commodities raw materials oil copper dbc", "ticker": "DBC", "label": "Raw Materials & Commodities", "sector": "Gold & Commodities", "offline": True},
    {"query": "bitcoin btc crypto cryptocurrency", "ticker": "BTC-USD", "label": "Bitcoin (2014+)", "sector": "Crypto", "offline": True},
    # Popular individual stocks (resolved live via yfinance when online, clearly tagged)
    {"query": "apple aapl iphone", "ticker": "AAPL", "label": "Apple Inc.", "sector": "Tech & AI", "offline": False, "proxy": "XLK"},
    {"query": "nvidia nvda ai chips gpu", "ticker": "NVDA", "label": "NVIDIA Corp.", "sector": "Tech & AI", "offline": False, "proxy": "SMH"},
    {"query": "microsoft msft cloud", "ticker": "MSFT", "label": "Microsoft Corp.", "sector": "Tech & AI", "offline": False, "proxy": "XLK"},
    {"query": "google alphabet googl", "ticker": "GOOGL", "label": "Alphabet (Google)", "sector": "Tech & AI", "offline": False, "proxy": "QQQ"},
    {"query": "amazon amzn", "ticker": "AMZN", "label": "Amazon.com Inc.", "sector": "Tech & AI", "offline": False, "proxy": "QQQ"},
    {"query": "tesla tsla ev", "ticker": "TSLA", "label": "Tesla Inc.", "sector": "Auto / Growth", "offline": False, "proxy": "QQQ"},
    {"query": "meta facebook", "ticker": "META", "label": "Meta Platforms", "sector": "Tech & AI", "offline": False, "proxy": "QQQ"},
    {"query": "jpmorgan jpm chase bank", "ticker": "JPM", "label": "JPMorgan Chase", "sector": "Banking", "offline": False, "proxy": "XLF"},
    {"query": "bank of america bac", "ticker": "BAC", "label": "Bank of America", "sector": "Banking", "offline": False, "proxy": "XLF"},
    {"query": "hdfc bank hdfcbank india", "ticker": "HDFCBANK.NS", "label": "HDFC Bank (NSE India)", "sector": "Banking", "offline": False, "proxy": "XLF"},
    {"query": "reliance industries india", "ticker": "RELIANCE.NS", "label": "Reliance Industries (NSE)", "sector": "Energy", "offline": False, "proxy": "EEM"},
    {"query": "tcs tata consultancy india", "ticker": "TCS.NS", "label": "TCS (NSE India)", "sector": "Tech & AI", "offline": False, "proxy": "XLK"},
    {"query": "infosys infy india", "ticker": "INFY.NS", "label": "Infosys (NSE India)", "sector": "Tech & AI", "offline": False, "proxy": "XLK"},
    {"query": "icici bank india", "ticker": "ICICIBANK.NS", "label": "ICICI Bank (NSE India)", "sector": "Banking", "offline": False, "proxy": "XLF"},
]


def search_asset_aliases(query: str, limit: int = 8) -> list[dict[str, Any]]:
    q = query.strip().lower()
    if not q:
        return [{k: v for k, v in a.items() if k != "query"} for a in ASSET_ALIASES if a["offline"]][:limit]
    scored: list[tuple[int, dict[str, Any]]] = []
    for item in ASSET_ALIASES:
        tk = item["ticker"].lower()
        lbl = item["label"].lower()
        kw = item["query"].lower()
        score = 0
        if q == tk:
            score = 100
        elif tk.startswith(q) or lbl.startswith(q):
            score = 80
        elif q in lbl or q in tk:
            score = 60
        elif all(tok in kw or tok in lbl or tok in tk for tok in q.split()):
            score = 45
        elif any(tok in kw for tok in q.split()):
            score = 20
        if score > 0:
            scored.append((score, item))
    scored.sort(key=lambda x: (-x[0], not x[1]["offline"], x[1]["label"]))
    return [
        {k: v for k, v in it.items() if k != "query"}
        for _, it in scored[:limit]
    ]


def compute_sleep_line_check(returns: pd.Series, sleep_drop_pct: float = 15.0) -> dict[str, Any]:
    """Count distinct real historical episodes where drawdown crossed the user's sleep limit."""
    r = returns.dropna().sort_index()
    thr = -abs(float(np.clip(sleep_drop_pct, 2.0, 60.0))) / 100.0
    if len(r) < 30:
        return {"available": False}

    cum = (1.0 + r).cumprod()
    dd = (cum / cum.cummax()) - 1.0
    below = (dd <= thr).to_numpy(dtype=bool)

    crossings = 0
    longest_days = 0
    cur_run = 0
    for i, b in enumerate(below):
        if b:
            if i == 0 or not below[i - 1]:
                crossings += 1
            cur_run += 1
            if cur_run > longest_days:
                longest_days = cur_run
        else:
            cur_run = 0

    years = max(len(r) / 252.0, 1.0)
    start_year = int(r.index.min().year)
    longest_mo = round(longest_days / 21.0, 1)
    if crossings == 0:
        headline = f"Since {start_year}, this mix NEVER dropped past your -{abs(sleep_drop_pct):.0f}% sleep line."
    elif crossings == 1:
        headline = (
            f"Since {start_year}, this mix crossed your -{abs(sleep_drop_pct):.0f}% sleep line "
            f"1 time (staying below for ~{longest_mo:.1f} months)."
        )
    else:
        headline = (
            f"Since {start_year}, this mix crossed your -{abs(sleep_drop_pct):.0f}% sleep line "
            f"{crossings} times (longest stretch below: ~{longest_mo:.1f} months)."
        )

    return {
        "available": True,
        "sleep_drop_pct": round(abs(sleep_drop_pct), 1),
        "crossings": crossings,
        "longest_months_below": longest_mo,
        "pct_days_below": round(float(below.mean() * 100.0), 1),
        "years_tested": round(years, 1),
        "start_year": start_year,
        "headline": headline,
    }


def compute_horizon_reality(returns: pd.Series) -> list[dict[str, Any]]:
    """Observed rolling 1Y / 2Y / 5Y / 10Y historical outcome bands (NOT return promises)."""
    r = returns.dropna().sort_index()
    cum = (1.0 + r).cumprod()
    out: list[dict[str, Any]] = []
    for yrs in (1, 2, 5, 10):
        win = yrs * 252
        if len(cum) <= win + 20:
            continue
        roll_ser = ((cum / cum.shift(win)) - 1.0).dropna() * 100.0
        roll = roll_ser.to_numpy(dtype=float)
        pos_pct = float(np.mean(roll >= 0.0) * 100.0)

        # Evenly sampled barcode ticks preserving exact start/end dates & real returns
        n_ticks = min(96, len(roll_ser))
        idxs = np.linspace(0, len(roll_ser) - 1, n_ticks, dtype=int)
        # Ensure exact worst and best windows are represented in the visual barcode
        worst_pos = int(np.argmin(roll))
        best_pos = int(np.argmax(roll))
        uniq_pos = sorted(set(int(x) for x in idxs) | {worst_pos, best_pos})
        barcode = []
        for pos in uniq_pos:
            end_dt = roll_ser.index[pos]
            end_loc = cum.index.get_loc(end_dt)
            start_dt = cum.index[max(0, int(end_loc) - win)]
            barcode.append(
                {
                    "start": str(start_dt.date()),
                    "end": str(end_dt.date()),
                    "return_pct": round(float(roll[pos]), 1),
                    "is_worst": pos == worst_pos,
                    "is_best": pos == best_pos,
                }
            )

        # Never display 10/10 unless literally 100% of rolling windows were non-negative
        pos_out_of_10 = 10 if pos_pct >= 99.999 else min(9, max(0, int(round(pos_pct / 10.0))))
        out.append(
            {
                "years": yrs,
                "label": f"{yrs} Year{'s' if yrs > 1 else ''}",
                "windows": int(len(roll)),
                "positive_out_of_10": pos_out_of_10,
                "positive_pct": round(pos_pct, 1),
                "worst_pct": round(float(np.min(roll)), 1),
                "median_pct": round(float(np.median(roll)), 1),
                "best_pct": round(float(np.max(roll)), 1),
                "barcode": barcode,
            }
        )
    return out
