"""Optional live public stock/ETF ticker lookup (e.g., JPM, NVDA, AAPL, HDFCBANK.NS).

Keeps core offline datasets completely untouched and gracefully reports when
the host has no internet access or a ticker is invalid/too short.
"""

from __future__ import annotations

import re
from typing import Any

import pandas as pd
import yfinance as yf

TICKER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9.\-^=]{0,14}$")
_CACHE: dict[str, tuple[pd.Series, dict[str, Any]]] = {}


def validate_ticker_symbol(symbol: str) -> str:
    s = symbol.strip().upper()
    if not TICKER_RE.match(s):
        raise ValueError(
            f"Invalid ticker format '{symbol}'. Use letters/numbers/dot/dash (e.g. AAPL, JPM, HDFCBANK.NS)."
        )
    return s


def fetch_live_ticker(symbol: str, start: str = "2010-01-01") -> tuple[pd.Series, dict[str, Any]]:
    sym = validate_ticker_symbol(symbol)
    if sym in _CACHE:
        return _CACHE[sym]

    try:
        raw = yf.download(
            tickers=sym,
            start=start,
            auto_adjust=True,
            progress=False,
            threads=False,
        )
    except Exception as exc:
        raise RuntimeError(
            f"Could not fetch live data for '{sym}' (check internet connection). "
            "You can still use all 22 built-in offline ETFs and sector funds."
        ) from exc

    if raw is None or raw.empty:
        raise ValueError(
            f"No public price history found for '{sym}'. Check the symbol (use .NS for NSE India, e.g. HDFCBANK.NS)."
        )

    if isinstance(raw.columns, pd.MultiIndex):
        close = raw["Close"].iloc[:, 0] if "Close" in raw.columns.get_level_values(0) else raw.iloc[:, 0]
    else:
        close = raw["Close"] if "Close" in raw.columns else raw.iloc[:, 0]

    close = pd.to_numeric(close, errors="coerce").dropna()
    close.index = pd.to_datetime(close.index).tz_localize(None).normalize()
    close = close[~close.index.duplicated(keep="last")].sort_index()
    rets = close.pct_change(fill_method=None).dropna()
    if len(rets) < 350:
        raise ValueError(
            f"'{sym}' only has {len(rets)} trading days of history; need at least 350 days for reliable risk testing."
        )

    # Best-effort friendly metadata (never fail lookup if .info rate-limits)
    name = sym
    sector = "Individual Stock"
    try:
        info = yf.Ticker(sym).fast_info
        _ = info.get("currency") if isinstance(info, dict) else None
    except Exception:
        pass
    try:
        t_obj = yf.Ticker(sym)
        full_info = t_obj.info or {}
        name = str(full_info.get("shortName") or full_info.get("longName") or sym)[:48]
        sector = str(full_info.get("sector") or "Individual Stock")
    except Exception:
        pass

    meta = {
        "ticker": sym,
        "name": name,
        "simple": name,
        "sector": sector,
        "kind": "Live Stock",
        "first_date": str(rets.index.min().date()),
        "last_date": str(rets.index.max().date()),
        "trading_days": int(len(rets)),
        "live": True,
    }
    _CACHE[sym] = (rets, meta)
    return rets, meta
