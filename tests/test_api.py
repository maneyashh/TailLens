"""FastAPI contract, sector divergence, Euler decomposition, and data-integrity tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from taillens.api import app
from taillens.data import load_market_data, verify_manifest
from taillens.exposure import compute_risk_decomposition
from taillens.stress import run_historical_crisis_replays

client = TestClient(app)


def test_manifest_hashes_valid():
    ds = load_market_data(verify_hashes=True)
    assert ds.returns_core.shape[1] == 22
    checks = verify_manifest(ds.manifest)
    assert checks
    assert all(checks.values())


def test_euler_risk_decomposition_sums_to_100():
    ds = load_market_data(verify_hashes=True)
    exp = compute_risk_decomposition(
        returns_matrix=ds.returns_core,
        weights={"XLF": 0.50, "LQD": 0.30, "SHY": 0.20},
        spy_returns=ds.returns_core["SPY"],
        lookback=250,
    )
    total_risk = sum(h["risk_pct"] for h in exp["holdings"])
    assert abs(total_risk - 100.0) < 0.6
    # Banks (50% money) should dominate actual risk over LQD/SHY
    top = exp["holdings"][0]
    assert top["ticker"] == "XLF"
    assert top["risk_pct"] > 70.0
    assert exp["beta_profile"] is not None


def test_banking_vs_ai_2023_divergence():
    ds = load_market_data(verify_hashes=True)
    bank_rep = run_historical_crisis_replays(ds, {"XLF": 0.50, "LQD": 0.30, "SHY": 0.20})
    ai_rep = run_historical_crisis_replays(ds, {"SMH": 0.35, "XLK": 0.35, "QQQ": 0.20, "SHY": 0.10})
    bank_23 = next(r for r in bank_rep if r["id"] == "bank_stress_2023")
    ai_23 = next(r for r in ai_rep if r["id"] == "bank_stress_2023")
    # Proves sector personalization matters: in the 2023 SVB panic, Banks fell while AI/Tech rose!
    assert bank_23["total_return_pct"] < 0
    assert ai_23["total_return_pct"] > bank_23["total_return_pct"] + 10.0


def test_health_endpoint():
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["core_etf_count"] == 22
    assert body["dataset_range"]["trading_days"] >= 4500


def test_meta_and_regimes():
    rm = client.get("/api/meta")
    assert rm.status_code == 200
    meta = rm.json()
    assert len(meta["presets"]) == 7
    tickers = {t["ticker"] for t in meta["tickers"]}
    assert {"SPY", "XLF", "SMH", "XLK", "XLV", "XLE", "LQD", "TIP"}.issubset(tickers)

    rr = client.get("/api/regimes")
    assert rr.status_code == 200
    reg = rr.json()
    assert 0.0 <= reg["absorption_ratio"] <= 1.0
    assert len(reg["correlation_matrices"]["tickers"]) == 11


def test_analyze_preset_and_custom_validation():
    r = client.post("/api/analyze", json={"portfolio_id": "classic_60_40", "alpha": 0.025, "horizon_days": 1})
    assert r.status_code == 200
    body = r.json()
    assert body["portfolio_id"] == "classic_60_40"
    assert body["confidence_pct"] == 97.5
    assert "har_ml_agaci" in body["latest_forecasts"]
    assert "gjr_garch_t" in body["latest_forecasts"]
    assert "exposure" in body
    assert "diversification" in body
    assert body["diversification"]["available"] is True
    assert "sleep_line" in body
    assert "horizons" in body
    assert "peer_comparison" in body
    assert len(body["slices"]["full_oos"]) == 7
    assert "mean_fz0" in body["slices"]["full_oos"][0]
    assert "dm_fz0_vs_gjr_garch_t" in body["slices"]["full_oos"][0]

    bad = client.post("/api/analyze", json={"weights": {"NOPE": 1.0}, "allow_live": False})
    assert bad.status_code == 400


def test_search_assets_and_sleep_check():
    ra = client.get("/api/search-assets", params={"q": "apple"})
    assert ra.status_code == 200
    assert any(it["ticker"] == "AAPL" for it in ra.json()["results"])

    rb = client.get("/api/search-assets", params={"q": "hdfc"})
    assert rb.status_code == 200
    assert any(it["ticker"] == "HDFCBANK.NS" for it in rb.json()["results"])

    rc = client.get("/api/search-assets", params={"q": "ai chips"})
    assert rc.status_code == 200
    assert any(it["ticker"] == "SMH" for it in rc.json()["results"])

    rs = client.post("/api/sleep-check", json={"portfolio_id": "classic_60_40", "sleep_drop_pct": 15.0})
    assert rs.status_code == 200
    sb = rs.json()
    assert sb["sleep_line"]["available"] is True
    assert sb["sleep_line"]["crossings"] >= 1
    assert len(sb["horizons"]) >= 3


def test_lookup_ticker_rejects_bad_format():
    r = client.post("/api/lookup-ticker", json={"symbol": "BAD;DROP TABLE"})
    assert r.status_code == 400


def test_stress_endpoint():
    r = client.post(
        "/api/stress",
        json={
            "portfolio_id": "banking_bonds",
            "vol_multiplier": 1.8,
            "eq_bond_corr_override": 0.65,
            "tail_df": 4.0,
            "horizon_days": 1,
            "alpha": 0.01,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert any(rep["id"] == "bank_stress_2023" for rep in body["historical_replays"])
    assert any(rep["id"] == "yen_unwind_2024" for rep in body["historical_replays"])
    shock = body["custom_shock"]
    assert shock["stressed"]["var_pct"] > shock["baseline_normal"]["var_pct"]


def test_csv_upload_weights_and_bad_input():
    csv_ok = b"ticker,weight\nXLF,60\nLQD,40\n"
    r = client.post("/api/analyze-csv", files={"file": ("p.csv", csv_ok, "text/csv")}, data={"alpha": "0.025"})
    assert r.status_code == 200
    body = r.json()
    assert body["portfolio_id"] == "csv_weights"
    assert "weather_card" in body
    assert "ai_xray" in body["weather_card"]

    csv_bad = b"foo,bar\n1,2\n"
    r_bad = client.post("/api/analyze-csv", files={"file": ("bad.csv", csv_bad, "text/csv")})
    assert r_bad.status_code == 400

    # Reject out-of-range alpha
    r_alpha = client.post("/api/analyze-csv", files={"file": ("p.csv", csv_ok, "text/csv")}, data={"alpha": "0.9"})
    assert r_alpha.status_code == 422

    # Reject oversized CSV (> 5 MB)
    huge = b"ticker,weight\n" + (b"SPY,1\n" * 900_000)
    r_big = client.post("/api/analyze-csv", files={"file": ("huge.csv", huge, "text/csv")})
    assert r_big.status_code == 413


def test_security_headers_and_spa_path_safety():
    r = client.get("/api/health")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    assert r.headers.get("referrer-policy") == "no-referrer"

    # Attempted path traversal must never return pyproject.toml
    r_trav = client.get("/%2e%2e/pyproject.toml")
    assert "build-system" not in r_trav.text


def test_empty_and_negative_weights_rejected_and_csv_alpha_not_mislabeled():
    # Empty weights dict must NOT silently fall back to classic_60_40
    assert client.post("/api/analyze", json={"weights": {}, "allow_live": False}).status_code == 400
    # Negative weights must NOT be silently dropped
    assert client.post("/api/analyze", json={"weights": {"SPY": -10, "TLT": 100}, "allow_live": False}).status_code == 400
    assert client.post("/api/sleep-check", json={"weights": {"SPY": -5, "TLT": 100}, "sleep_drop_pct": 15}).status_code == 400

    # Percent-unit returns trap (1.2 / -0.8) must be rejected cleanly before row-count check
    pct_rows = "\n".join(f"2022-{1 + (i // 28):02d}-{1 + (i % 28):02d},{1.2 if i % 2 == 0 else -0.8}" for i in range(60))
    r_pct = client.post(
        "/api/analyze-csv",
        files={"file": ("pct.csv", ("date,return\n" + pct_rows).encode(), "text/csv")},
        data={"alpha": "0.025"},
    )
    assert r_pct.status_code == 400
    assert "percent" in r_pct.json()["detail"].lower()

    # alpha=0.01 CSV must NOT attach a weather_card mislabeling 99% ES as es975_pct
    r_a01 = client.post(
        "/api/analyze-csv",
        files={"file": ("w.csv", b"ticker,weight\nXLF,60\nLQD,40\n", "text/csv")},
        data={"alpha": "0.01"},
    )
    assert r_a01.status_code == 200
    assert "weather_card" not in r_a01.json()
