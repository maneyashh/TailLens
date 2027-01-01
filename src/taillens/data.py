"""Offline-first dataset loading, checksum verification, and portfolio construction."""

from __future__ import annotations

import hashlib
import io
import json
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from taillens.config import DATA_DIR, load_config


@dataclass(frozen=True)
class MarketDataset:
    prices_core: pd.DataFrame
    returns_core: pd.DataFrame
    context: pd.DataFrame
    prices_optional: pd.DataFrame | None
    returns_optional: pd.DataFrame | None
    manifest: dict[str, Any]


def sha256_file(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_manifest(manifest: dict[str, Any]) -> dict[str, bool]:
    results: dict[str, bool] = {}
    for fname, meta in manifest.get("files", {}).items():
        fpath = DATA_DIR / fname
        if not fpath.exists():
            results[fname] = False
        else:
            results[fname] = sha256_file(fpath) == meta.get("sha256")
    return results


def load_market_data(verify_hashes: bool = True) -> MarketDataset:
    manifest_path = DATA_DIR / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(
            f"Bundled dataset manifest not found at {manifest_path}. "
            "Run `python scripts/fetch_data.py` to download public data."
        )
    with manifest_path.open("r", encoding="utf-8") as f:
        manifest = json.load(f)

    if verify_hashes:
        checks = verify_manifest(manifest)
        bad = [k for k, ok in checks.items() if not ok]
        if bad:
            raise ValueError(f"Dataset SHA-256 verification failed for: {bad}")

    prices_core = pd.read_csv(DATA_DIR / "prices_core.csv", index_col="Date", parse_dates=True)
    prices_core = prices_core.sort_index()
    returns_core = prices_core.pct_change().dropna(how="all")

    context = pd.read_csv(DATA_DIR / "context.csv", index_col="Date", parse_dates=True)
    context = context.reindex(returns_core.index).ffill(limit=5)

    opt_path = DATA_DIR / "prices_optional.csv"
    prices_opt = None
    returns_opt = None
    if opt_path.exists():
        prices_opt = pd.read_csv(opt_path, index_col="Date", parse_dates=True).sort_index()
        returns_opt = prices_opt.pct_change(fill_method=None).reindex(returns_core.index)

    return MarketDataset(
        prices_core=prices_core,
        returns_core=returns_core,
        context=context,
        prices_optional=prices_opt,
        returns_optional=returns_opt,
        manifest=manifest,
    )


def normalize_weights(weights: dict[str, float], allowed_tickers: list[str] | None = None) -> dict[str, float]:
    cleaned: dict[str, float] = {}
    for raw_k, raw_v in weights.items():
        k = raw_k.strip().upper()
        try:
            v = float(raw_v)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Invalid weight for ticker '{k}': {raw_v!r}") from exc
        if not np.isfinite(v) or v < 0:
            raise ValueError(f"Weights must be non-negative finite numbers; got {k}={v}")
        if allowed_tickers is not None and k not in allowed_tickers:
            raise ValueError(f"Unsupported ticker '{k}'. Allowed: {allowed_tickers}")
        if v > 0:
            cleaned[k] = cleaned.get(k, 0.0) + v
    total = sum(cleaned.values())
    if total <= 0:
        raise ValueError("At least one asset must have a positive weight.")
    return {k: v / total for k, v in cleaned.items()}


def build_portfolio_returns(
    dataset: MarketDataset,
    weights: dict[str, float],
    include_optional: bool = True,
) -> tuple[pd.Series, dict[str, float], list[str], dict[str, Any]]:
    """Build daily-rebalanced portfolio simple returns with transparent missing-history notes."""
    all_returns = dataset.returns_core.copy()
    if include_optional and dataset.returns_optional is not None:
        for col in dataset.returns_optional.columns:
            all_returns[col] = dataset.returns_optional[col]

    norm_w = normalize_weights(weights, allowed_tickers=list(all_returns.columns))
    warnings: list[str] = []

    sub = all_returns[list(norm_w.keys())].copy()
    optional_cols = set(dataset.returns_optional.columns) if dataset.returns_optional is not None else set()
    excluded_periods: dict[str, str] = {}

    for col in sub.columns:
        if col in optional_cols:
            fv = sub[col].first_valid_index()
            if fv is not None and fv > all_returns.index[0]:
                excluded_periods[col] = str(fv.date())
                warnings.append(
                    f"{col} has no history before {fv.date()}. Dates prior to {fv.date()} "
                    "are excluded rather than backfilled."
                )

    sub = sub.dropna(how="any")
    if len(sub) < 300:
        raise ValueError(
            f"Only {len(sub)} overlapping trading days available for the selected portfolio; "
            "need at least 300 days for meaningful risk estimation."
        )

    w_vec = np.array([norm_w[c] for c in sub.columns], dtype=float)
    port_ret = pd.Series(sub.to_numpy(dtype=float) @ w_vec, index=sub.index, name="portfolio_return")
    meta = {
        "start_date": str(port_ret.index.min().date()),
        "end_date": str(port_ret.index.max().date()),
        "trading_days": int(len(port_ret)),
        "optional_first_valid": excluded_periods,
        "rebalance_assumption": "Daily close-to-close constant-weight rebalancing (zero fees/slippage/taxes).",
    }
    return port_ret, norm_w, warnings, meta


def parse_uploaded_csv(content: bytes, allowed_tickers: list[str]) -> tuple[str, Any]:
    """Parse either a weights CSV (ticker,weight) or a daily returns CSV (date,return)."""
    if len(content) > 5 * 1024 * 1024:
        raise ValueError("Uploaded CSV exceeds 5 MB limit.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("CSV must be UTF-8 encoded text.") from exc

    df = pd.read_csv(io.StringIO(text))
    if df.empty:
        raise ValueError("Uploaded CSV is empty.")

    cols = {c.strip().lower(): c for c in df.columns}
    if "ticker" in cols and "weight" in cols:
        weights = {}
        for _, row in df.iterrows():
            t = str(row[cols["ticker"]]).strip().upper()
            w = float(row[cols["weight"]])
            weights[t] = weights.get(t, 0.0) + w
        norm_w = normalize_weights(weights, allowed_tickers=allowed_tickers)
        return "weights", norm_w

    if "date" in cols and "return" in cols:
        dates = pd.to_datetime(df[cols["date"]], errors="raise").dt.tz_localize(None).dt.normalize()
        rets = pd.to_numeric(df[cols["return"]], errors="raise").to_numpy(dtype=float)
        if not np.all(np.isfinite(rets)):
            raise ValueError("Return column contains NaN or infinite values.")
        if np.max(np.abs(rets)) > 1.5 or np.median(np.abs(rets)) > 0.15:
            raise ValueError(
                "Return values look like percentages (e.g., 1.2 or 5.0) instead of decimals (e.g., 0.012 or 0.05). "
                "Please provide decimal simple returns."
            )
        series = pd.Series(rets, index=dates, name="portfolio_return").sort_index()
        series = series[~series.index.duplicated(keep="last")]
        if len(series) < 350:
            raise ValueError(f"Custom return series has {len(series)} rows; need at least 350 trading days.")
        return "returns", series

    raise ValueError(
        "CSV must have either columns (ticker, weight) OR (date, return). "
        f"Got columns: {list(df.columns)}"
    )


def get_preset_portfolios() -> dict[str, dict[str, Any]]:
    return load_config()["portfolios"]
