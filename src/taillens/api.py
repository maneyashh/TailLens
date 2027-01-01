"""FastAPI backend for TailLens v0.5.0 (Engine v4) — institutional engine + calm real-user APIs."""

from __future__ import annotations

import json
from collections import OrderedDict
from contextlib import asynccontextmanager
from functools import lru_cache
from threading import Lock
from typing import Any

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from taillens import __version__
from taillens.config import FRONTEND_DIST_DIR, REPORTS_DIR, load_config
from taillens.data import (
    MarketDataset,
    build_portfolio_returns,
    get_preset_portfolios,
    load_market_data,
    normalize_weights,
    parse_uploaded_csv,
)
from taillens.live_tickers import fetch_live_ticker, validate_ticker_symbol
from taillens.personal import compute_horizon_reality, compute_sleep_line_check, search_asset_aliases
from taillens.pipeline import analyze_named_or_custom_portfolio, analyze_portfolio_returns
from taillens.regimes import compute_regime_snapshot
from taillens.stress import run_historical_crisis_replays, simulate_custom_shock
from taillens.synthetic import evaluate_synthetic_suite
from taillens.weather import build_weather_card, compute_mix_diff, simulate_cushion_shift

_CACHE_LOCK = Lock()
_ANALYSIS_CACHE: "OrderedDict[tuple, dict[str, Any]]" = OrderedDict()
_MAX_CACHE_ITEMS = 24
_MAX_CSV_BYTES = 5 * 1024 * 1024  # 5 MB safety limit

@asynccontextmanager
async def _lifespan(_app: FastAPI):
    # Pre-warm dataset & weather summary so the very first browser load responds in ~25ms instead of ~9s
    try:
        _dataset()
        _cached_weather_summary_keyed(
            _report_mtime("benchmark_results.json"),
            _report_mtime("regime_snapshot.json"),
        )
    except Exception:
        pass  # gracefully degrade if reports haven't been generated yet
    yield


app = FastAPI(
    title="TailLens API",
    version=__version__,
    description="Open, reproducible portfolio tail-risk & assumption stress-test engine (educational only).",
    lifespan=_lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000", "http://127.0.0.1:8000"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def add_security_and_cache_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/assets/"):
        response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
    elif request.url.path == "/" or request.url.path.endswith(".html"):
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


@lru_cache(maxsize=1)
def _dataset() -> MarketDataset:
    return load_market_data(verify_hashes=True)


@lru_cache(maxsize=8)
def _load_json_with_mtime(name: str, mtime_ns: int) -> dict[str, Any]:
    del mtime_ns  # part of cache key for automatic invalidation on file update
    p = REPORTS_DIR / name
    with p.open("r", encoding="utf-8") as f:
        return json.load(f)


def _read_cached_json(name: str) -> dict[str, Any] | None:
    p = REPORTS_DIR / name
    if not p.exists():
        return None
    return _load_json_with_mtime(name, p.stat().st_mtime_ns)


class AnalyzeRequest(BaseModel):
    portfolio_id: str | None = None
    label: str | None = None
    weights: dict[str, float] | None = None
    alpha: float = Field(default=0.025, ge=0.005, le=0.1)
    horizon_days: int = Field(default=1, ge=1, le=20)
    allow_live: bool = Field(default=True)


class SleepCheckRequest(BaseModel):
    portfolio_id: str | None = None
    weights: dict[str, float] | None = None
    sleep_drop_pct: float = Field(default=15.0, ge=2.0, le=60.0)
    allow_live: bool = Field(default=False)


class StressRequest(BaseModel):
    portfolio_id: str | None = None
    weights: dict[str, float] | None = None
    vol_multiplier: float = Field(default=1.5, ge=0.5, le=5.0)
    correlation_floor: float | None = Field(default=None, ge=-0.5, le=0.98)
    eq_bond_corr_override: float | None = Field(default=None, ge=-0.95, le=0.95)
    tail_df: float = Field(default=30.0, ge=2.5, le=60.0)
    horizon_days: int = Field(default=1, ge=1, le=20)
    alpha: float = Field(default=0.025, ge=0.005, le=0.1)


class LookupTickerRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=16)


class MixDiffRequest(BaseModel):
    from_id: str
    to_id: str


class CushionSimRequest(BaseModel):
    portfolio_id: str | None = None
    weights: dict[str, float] | None = None
    cushion_ticker: str = Field(default="SHY")
    shift_pct: float = Field(default=20.0, ge=0.0, le=50.0)
    allow_live: bool = Field(default=False)


def _build_ai_xray(res: dict[str, Any], regime_snap: dict[str, Any] | None) -> dict[str, Any]:
    diag = res.get("har_ml_diagnostics") or {}
    shap = diag.get("shap_drivers") or []
    v_now = diag.get("latest_vol_forecast_pct")
    v_base = diag.get("latest_vol_baseline_pct")
    vol_delta = round(((v_now / v_base) - 1.0) * 100.0, 1) if (v_now and v_base and v_base > 0) else 0.0

    fc_norm = (res.get("latest_forecasts") or {}).get("normal_250") or {}
    full_map = {r["model_id"]: r for r in (res.get("slices") or {}).get("full_oos", [])}
    norm_row = full_map.get("normal_250") or {}
    ag_row = full_map.get("har_ml_agaci") or {}

    shap_up = [d for d in shap if d.get("approx_vol_pct_effect", 0) > 0.3][:3]
    shap_down = [d for d in shap if d.get("approx_vol_pct_effect", 0) < -0.3][:3]

    return {
        "vol_forecast_daily_pct": v_now,
        "vol_baseline_daily_pct": v_base,
        "vol_vs_baseline_pct": vol_delta,
        "shap_up": shap_up,
        "shap_down": shap_down,
        "naive_normal_var975_pct": fc_norm.get("var_1d_pct"),
        "naive_normal_es975_pct": fc_norm.get("es_1d_pct"),
        "naive_breach_per_100": round(float(norm_row.get("breach_rate_pct") or 2.5), 1),
        "agaci_breach_per_100": round(float(ag_row.get("breach_rate_pct") or 2.5), 1),
        "vix_latest": (regime_snap or {}).get("vix_latest"),
        "eq_bond_corr_latest": (regime_snap or {}).get("eq_bond_corr_latest"),
        "absorption_percentile": (regime_snap or {}).get("absorption_percentile"),
        "fragility_label": (regime_snap or {}).get("fragility_label"),
    }


def _scorecard_for_alpha(bench: dict[str, Any], alpha_key: str) -> dict[str, Any]:
    agaci_kupiec = 0
    agaci_cc = 0
    agaci_red_zero = 0
    norm_kupiec = 0
    garch_kupiec = 0
    gjr_kupiec = 0
    total = 0
    for _, pdata in bench["portfolios"].items():
        if alpha_key not in pdata:
            continue
        res = pdata[alpha_key]
        full = {r["model_id"]: r for r in res["slices"]["full_oos"]}
        total += 1
        if full.get("har_ml_agaci", {}).get("kupiec_pass"):
            agaci_kupiec += 1
        if full.get("har_ml_agaci", {}).get("christoffersen_cc_pass"):
            agaci_cc += 1
        if (full.get("har_ml_agaci", {}).get("basel") or {}).get("red_pct") == 0.0:
            agaci_red_zero += 1
        if full.get("normal_250", {}).get("kupiec_pass"):
            norm_kupiec += 1
        if full.get("garch_t", {}).get("kupiec_pass"):
            garch_kupiec += 1
        if full.get("gjr_garch_t", {}).get("kupiec_pass"):
            gjr_kupiec += 1
    return {
        "alpha": float(alpha_key.replace("alpha_", "")),
        "total": total,
        "har_ml_agaci_kupiec_pass": agaci_kupiec,
        "har_ml_agaci_cc_pass": agaci_cc,
        "har_ml_agaci_zero_red": agaci_red_zero,
        "normal_kupiec_pass": norm_kupiec,
        "garch_kupiec_pass": garch_kupiec,
        "gjr_kupiec_pass": gjr_kupiec,
        "period_label": "2015–2026 (3,016 trading days)",
    }


def _report_mtime(name: str) -> int:
    p = REPORTS_DIR / name
    return p.stat().st_mtime_ns if p.exists() else 0


@lru_cache(maxsize=2)
def _cached_weather_summary_keyed(bench_mtime_ns: int, regime_mtime_ns: int) -> dict[str, Any]:
    del bench_mtime_ns, regime_mtime_ns  # invalidate automatically if reports regenerate
    ds = _dataset()
    bench = _read_cached_json("benchmark_results.json")
    if not bench:
        raise RuntimeError("benchmark_results.json missing; run `python -m taillens.reproduce`.")

    cfg = load_config()
    regime_snap = _read_cached_json("regime_snapshot.json")
    cards: dict[str, Any] = {}
    for pid, pdata in bench["portfolios"].items():
        r975 = pdata.get("alpha_0.025") or pdata["alpha_0.01"]
        r99 = pdata.get("alpha_0.01") or r975
        pm = cfg["portfolios"][pid]
        fc975 = r975["latest_forecasts"].get("har_ml_agaci") or r975["latest_forecasts"]["har_ml_aci"]
        fc99 = r99["latest_forecasts"].get("har_ml_agaci") or r99["latest_forecasts"]["har_ml_aci"]
        card = build_weather_card(
            dataset=ds,
            portfolio_id=pid,
            label=pm.get("short_label", pm["label"]),
            weights=pm["weights"],
            var975_pct=fc975["var_1d_pct"],
            es975_pct=fc975["es_1d_pct"],
            ann_vol_pct=r975["portfolio_summary"]["annualized_vol_pct"],
            var99_pct=fc99["var_1d_pct"],
            es99_pct=fc99["es_1d_pct"],
        )
        card["ai_xray"] = _build_ai_xray(r975, regime_snap)
        card["top_surprises"] = r975.get("failures", [])[:4]
        cards[pid] = card

    markers = {
        pid: {
            "label": cards[pid]["label"],
            "arc_score": cards[pid]["weather"]["arc_score"],
            "priips_scale": cards[pid]["weather"]["priips_scale"],
        }
        for pid in ("all_weather", "classic_60_40", "banking_bonds", "ai_tech_heavy")
        if pid in cards
    }

    return {
        "as_of": bench["dataset_range"]["end"],
        "total_portfolios": len(cards),
        "trust_scorecard": {
            "frtb_975": _scorecard_for_alpha(bench, "alpha_0.025"),
            "legacy_99": _scorecard_for_alpha(bench, "alpha_0.01"),
        },
        "markers": markers,
        "cards": cards,
    }


@app.get("/api/weather-summary")
def get_weather_summary() -> dict[str, Any]:
    return _cached_weather_summary_keyed(
        _report_mtime("benchmark_results.json"),
        _report_mtime("regime_snapshot.json"),
    )


@app.get("/api/search-assets")
def search_assets(q: str = Query(default="", max_length=64), limit: int = Query(default=8, ge=1, le=20)) -> dict[str, Any]:
    return {"query": q, "results": search_asset_aliases(q, limit=limit)}


@app.post("/api/sleep-check")
def sleep_check(req: SleepCheckRequest) -> dict[str, Any]:
    pid, label, norm_w, extra_rets, _ = _resolve_weights_and_live(
        req.portfolio_id, req.weights, allow_live=req.allow_live
    )
    ds = _dataset()
    if extra_rets:
        merged = ds.returns_core.copy()
        if ds.returns_optional is not None:
            for c in ds.returns_optional.columns:
                merged[c] = ds.returns_optional[c]
        for sym, ser in extra_rets.items():
            merged[sym] = ser.reindex(merged.index)
        cols = [k for k in norm_w if k in merged.columns]
        sub = merged[cols].dropna(how="any")
        wv = np.array([norm_w[c] for c in cols], dtype=float)
        wv = wv / np.sum(wv)
        port_ret = pd.Series(sub.to_numpy(dtype=float) @ wv, index=sub.index)
    else:
        port_ret, _, _, _ = build_portfolio_returns(ds, norm_w)

    return {
        "portfolio_id": pid,
        "label": label,
        "sleep_line": compute_sleep_line_check(port_ret, sleep_drop_pct=req.sleep_drop_pct),
        "horizons": compute_horizon_reality(port_ret),
    }


@app.post("/api/mix-diff")
def mix_diff(req: MixDiffRequest) -> dict[str, Any]:
    bench = _read_cached_json("benchmark_results.json")
    if not bench:
        raise HTTPException(status_code=503, detail="Benchmark cache missing.")
    try:
        return compute_mix_diff(_dataset(), bench["portfolios"], req.from_id, req.to_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/cushion-sim")
def cushion_sim(req: CushionSimRequest) -> dict[str, Any]:
    _, _, norm_w, extra_rets, _ = _resolve_weights_and_live(
        req.portfolio_id, req.weights, allow_live=req.allow_live
    )
    try:
        return simulate_cushion_shift(
            dataset=_dataset(),
            weights=norm_w,
            cushion_ticker=req.cushion_ticker,
            shift_pct=req.shift_pct,
            extra_returns=extra_rets or None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _offline_tickers(ds: MarketDataset) -> list[str]:
    allowed = list(ds.returns_core.columns)
    if ds.returns_optional is not None:
        allowed += list(ds.returns_optional.columns)
    return allowed


def _resolve_weights_and_live(
    portfolio_id: str | None,
    weights: dict[str, float] | None,
    allow_live: bool = True,
) -> tuple[str, str, dict[str, float], dict[str, Any], dict[str, Any]]:
    presets = get_preset_portfolios()
    ds = _dataset()
    offline = set(_offline_tickers(ds))

    if weights is not None:
        if len(weights) == 0:
            raise HTTPException(status_code=400, detail="Weights dictionary cannot be empty.")
        extra_rets: dict[str, Any] = {}
        live_meta: dict[str, Any] = {}
        cleaned_raw: dict[str, float] = {}
        for rk, rv in weights.items():
            sym = rk.strip().upper()
            v = float(rv)
            if not np.isfinite(v) or v < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Weights must be non-negative finite numbers; got {sym}={rv!r}.",
                )
            if v == 0:
                continue
            if sym in offline:
                cleaned_raw[sym] = cleaned_raw.get(sym, 0.0) + v
            elif allow_live:
                try:
                    ser, meta = fetch_live_ticker(sym)
                except ValueError as exc:
                    raise HTTPException(status_code=400, detail=str(exc)) from exc
                except RuntimeError as exc:
                    raise HTTPException(status_code=503, detail=str(exc)) from exc
                extra_rets[sym] = ser
                live_meta[sym] = meta
                cleaned_raw[sym] = cleaned_raw.get(sym, 0.0) + v
            else:
                raise HTTPException(status_code=400, detail=f"Unsupported offline ticker '{sym}'.")

        if not cleaned_raw:
            raise HTTPException(status_code=400, detail="At least one holding must have a positive amount.")
        total = sum(cleaned_raw.values())
        norm = {k: v / total for k, v in cleaned_raw.items()}
        return (portfolio_id or "custom", "Custom Portfolio", norm, extra_rets, live_meta)

    pid = portfolio_id or "classic_60_40"
    if pid not in presets:
        raise HTTPException(status_code=404, detail=f"Unknown preset portfolio '{pid}'.")
    meta = presets[pid]
    norm = normalize_weights(meta["weights"], allowed_tickers=list(offline))
    return (pid, meta["label"], norm, {}, {})


@app.get("/api/health")
def health() -> dict[str, Any]:
    ds = _dataset()
    return {
        "status": "ok",
        "version": __version__,
        "dataset_range": ds.manifest["date_range"],
        "core_etf_count": int(ds.returns_core.shape[1]),
        "cached_reports": {
            "benchmark": (REPORTS_DIR / "benchmark_results.json").exists(),
            "synthetic": (REPORTS_DIR / "synthetic_results.json").exists(),
            "regime": (REPORTS_DIR / "regime_snapshot.json").exists(),
        },
    }


@app.get("/api/meta")
def get_meta() -> dict[str, Any]:
    cfg = load_config()
    ds = _dataset()
    presets = get_preset_portfolios()
    catalog = cfg.get("asset_catalog", {})

    tickers = []
    for t in ds.returns_core.columns:
        info = catalog.get(t, {"name": t, "simple": t, "sector": "Other", "kind": "ETF"})
        tickers.append({
            "ticker": t,
            **info,
            "optional": False,
            "first_date": ds.manifest["date_range"]["start"],
        })
    if ds.returns_optional is not None:
        for t in ds.returns_optional.columns:
            info = catalog.get(t, {"name": t, "simple": t, "sector": "Crypto", "kind": "Crypto"})
            fv = ds.manifest.get("optional_tickers", {}).get(t, {}).get("first_valid_date")
            tickers.append({"ticker": t, **info, "optional": True, "first_date": fv})

    return {
        "version": __version__,
        "manifest": ds.manifest,
        "splits": cfg["splits"],
        "tickers": tickers,
        "presets": [
            {
                "id": pid,
                "label": p["label"],
                "short_label": p.get("short_label", p["label"]),
                "description": p["description"],
                "weights": p["weights"],
            }
            for pid, p in presets.items()
        ],
    }


@app.post("/api/lookup-ticker")
def lookup_ticker(req: LookupTickerRequest) -> dict[str, Any]:
    try:
        sym = validate_ticker_symbol(req.symbol)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ds = _dataset()
    cfg = load_config()
    catalog = cfg.get("asset_catalog", {})
    if sym in ds.returns_core.columns:
        info = catalog.get(sym, {"name": sym, "simple": sym, "sector": "ETF", "kind": "ETF"})
        return {
            "ticker": sym,
            **info,
            "first_date": ds.manifest["date_range"]["start"],
            "last_date": ds.manifest["date_range"]["end"],
            "trading_days": ds.manifest["date_range"]["trading_days"],
            "live": False,
        }

    try:
        _, meta = fetch_live_ticker(sym)
        return meta
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/regimes")
def get_regimes() -> dict[str, Any]:
    cached = _read_cached_json("regime_snapshot.json")
    if cached is not None:
        return cached
    cfg = load_config()
    ds = _dataset()
    macro_cols = [c for c in cfg.get("absorption_tickers", []) if c in ds.returns_core.columns]
    return compute_regime_snapshot(
        ds.returns_core[macro_cols] if macro_cols else ds.returns_core,
        context=ds.context,
        window=int(cfg["regimes"]["abs_ratio_window"]),
        n_components=int(cfg["regimes"]["abs_ratio_n_components"]),
    )


@app.get("/api/synthetic")
def get_synthetic() -> dict[str, Any]:
    cached = _read_cached_json("synthetic_results.json")
    if cached is not None:
        return cached
    return evaluate_synthetic_suite(load_config())


@app.post("/api/analyze")
def analyze(req: AnalyzeRequest) -> dict[str, Any]:
    pid, default_label, norm_w, extra_rets, live_meta = _resolve_weights_and_live(
        req.portfolio_id, req.weights, allow_live=req.allow_live
    )
    label = req.label or default_label

    if req.weights is None and req.horizon_days == 1 and req.alpha in (0.01, 0.025, 0.05):
        cached = _read_cached_json("benchmark_results.json")
        if cached and pid in cached.get("portfolios", {}):
            akey = f"alpha_{req.alpha}"
            if akey in cached["portfolios"][pid]:
                return cached["portfolios"][pid][akey]

    cache_key = (
        pid,
        tuple(sorted((k, round(v, 5)) for k, v in norm_w.items())),
        round(float(req.alpha), 4),
        int(req.horizon_days),
        tuple(sorted(extra_rets.keys())),
    )
    with _CACHE_LOCK:
        if cache_key in _ANALYSIS_CACHE:
            _ANALYSIS_CACHE.move_to_end(cache_key)
            return _ANALYSIS_CACHE[cache_key]

    try:
        result = analyze_named_or_custom_portfolio(
            dataset=_dataset(),
            weights=norm_w,
            portfolio_id=pid,
            portfolio_label=label,
            alpha=float(req.alpha),
            horizon_days=int(req.horizon_days),
            extra_returns=extra_rets or None,
            live_meta=live_meta or None,
        )
        if req.weights is not None and abs(float(req.alpha) - 0.025) < 0.004:
            fc = result["latest_forecasts"]["har_ml_agaci"]
            result["weather_card"] = build_weather_card(
                dataset=_dataset(),
                portfolio_id=pid,
                label=label,
                weights=norm_w,
                var975_pct=fc["var_1d_pct"],
                es975_pct=fc["es_1d_pct"],
                ann_vol_pct=result["portfolio_summary"]["annualized_vol_pct"],
                extra_returns=extra_rets or None,
                live_meta=live_meta or None,
            )
            result["weather_card"]["ai_xray"] = _build_ai_xray(result, _read_cached_json("regime_snapshot.json"))
            result["weather_card"]["top_surprises"] = result.get("failures", [])[:4]

        with _CACHE_LOCK:
            _ANALYSIS_CACHE[cache_key] = result
            if len(_ANALYSIS_CACHE) > _MAX_CACHE_ITEMS:
                _ANALYSIS_CACHE.popitem(last=False)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/analyze-csv")
async def analyze_csv(
    file: UploadFile = File(...),
    alpha: float = Form(0.025, ge=0.005, le=0.1),
    horizon_days: int = Form(1, ge=1, le=20),
) -> dict[str, Any]:
    ds = _dataset()
    allowed = _offline_tickers(ds)
    content = await file.read(_MAX_CSV_BYTES + 1)
    if len(content) > _MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail="CSV file exceeds the 5 MB limit.")
    def _run_csv_sync() -> dict[str, Any]:
        mode, payload = parse_uploaded_csv(content, allowed_tickers=allowed)
        if mode == "weights":
            label = f"Uploaded ({file.filename or 'weights.csv'})"
            result = analyze_named_or_custom_portfolio(
                dataset=ds,
                weights=payload,
                portfolio_id="csv_weights",
                portfolio_label=label,
                alpha=float(alpha),
                horizon_days=int(horizon_days),
            )
            # Only attach 97.5% weather_card when alpha matches FRTB 97.5% so 99% ES is never mislabeled as 97.5%
            if abs(float(alpha) - 0.025) < 0.004:
                fc = result["latest_forecasts"]["har_ml_agaci"]
                result["weather_card"] = build_weather_card(
                    dataset=ds,
                    portfolio_id="csv_weights",
                    label=label,
                    weights=payload,
                    var975_pct=fc["var_1d_pct"],
                    es975_pct=fc["es_1d_pct"],
                    ann_vol_pct=result["portfolio_summary"]["annualized_vol_pct"],
                )
                result["weather_card"]["ai_xray"] = _build_ai_xray(result, _read_cached_json("regime_snapshot.json"))
                result["weather_card"]["top_surprises"] = result.get("failures", [])[:4]
            return result
        return analyze_portfolio_returns(
            returns=payload,
            portfolio_id="csv_returns",
            portfolio_label=f"Uploaded ({file.filename or 'returns.csv'})",
            dataset=ds,
            weights=None,
            alpha=float(alpha),
            horizon_days=int(horizon_days),
            include_cross_asset=False,
            warnings=["Custom daily return series uploaded: sector risk breakdown & cross-asset beta features excluded."],
            meta={
                "start_date": str(payload.index.min().date()),
                "end_date": str(payload.index.max().date()),
                "trading_days": int(len(payload)),
                "rebalance_assumption": "Direct user-supplied daily decimal simple returns.",
            },
        )

    try:
        return await run_in_threadpool(_run_csv_sync)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid CSV: {exc}") from exc


@app.post("/api/stress")
def stress(req: StressRequest) -> dict[str, Any]:
    pid, label, norm_w, extra_rets, _ = _resolve_weights_and_live(req.portfolio_id, req.weights, allow_live=True)
    ds = _dataset()
    try:
        replays = run_historical_crisis_replays(ds, norm_w, extra_returns=extra_rets or None)
        shock = simulate_custom_shock(
            dataset=ds,
            weights=norm_w,
            vol_multiplier=req.vol_multiplier,
            correlation_floor=req.correlation_floor,
            eq_bond_corr_override=req.eq_bond_corr_override,
            tail_df=req.tail_df,
            horizon_days=req.horizon_days,
            alpha=req.alpha,
            extra_returns=extra_rets or None,
        )
        return {
            "portfolio_id": pid,
            "portfolio_label": label,
            "weights": {k: round(v, 5) for k, v in norm_w.items()},
            "historical_replays": replays,
            "custom_shock": shock,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    dist_root = FRONTEND_DIST_DIR.resolve()

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (dist_root / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(dist_root):
            return FileResponse(str(candidate))
        return FileResponse(str(dist_root / "index.html"))
