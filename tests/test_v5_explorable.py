"""Tests for TailLens v5 explorable endpoints: AI X-Ray, crash paths, horizon barcodes, cushion-sim."""

from __future__ import annotations

from fastapi.testclient import TestClient

from taillens.api import app

client = TestClient(app)


def test_weather_summary_includes_v5_xray_paths_and_barcodes():
    r = client.get("/api/weather-summary")
    assert r.status_code == 200
    body = r.json()
    ai = body["cards"]["ai_tech_heavy"]

    # AI X-Ray populated directly from real SHAP + benchmark + regime outputs
    xr = ai["ai_xray"]
    assert xr["vol_forecast_daily_pct"] is not None
    assert xr["naive_breach_per_100"] > 2.5  # Bell curve misses real tech crashes!
    assert xr["vix_latest"] is not None
    assert len(xr["shap_up"]) + len(xr["shap_down"]) >= 1

    # Racing crash mountain paths populated for all 4 real crashes
    cp = ai["crash_paths"]
    for ep in ("covid_2020", "inflation_2022", "bank_stress_2023", "yen_unwind_2024"):
        assert ep in cp
        assert len(cp[ep]["dates"]) >= 10
        assert len(cp[ep]["current"]) == len(cp[ep]["dates"])
        assert cp[ep]["current"][0] == 100.0
        assert "all_weather" in cp[ep]["peers"]

    # Rolling horizon barcode ticks contain real start/end dates and extremes
    hz5 = next(h for h in ai["horizons"] if h["years"] == 5)
    assert len(hz5["barcode"]) >= 50
    assert any(t["is_worst"] for t in hz5["barcode"])
    assert any(t["is_best"] for t in hz5["barcode"])


def test_cushion_sim_real_math_and_validation():
    r = client.post(
        "/api/cushion-sim",
        json={"portfolio_id": "ai_tech_heavy", "cushion_ticker": "SHY", "shift_pct": 30},
    )
    assert r.status_code == 200
    body = r.json()
    before = body["before"]
    after = body["after"]

    # Shifting 30% of AI & Tech into Cash-Like Short Bonds MUST cut vol, ES, and 2022/2024 drawdowns
    assert after["ann_vol_pct"] < before["ann_vol_pct"]
    assert after["es975_pct"] < before["es975_pct"]
    assert after["dd_2022_pct"] > before["dd_2022_pct"]  # less negative!
    assert after["dd_2024_pct"] > before["dd_2024_pct"]  # less negative!
    assert sum(after["weights"].values()) > 0.999

    bad = client.post(
        "/api/cushion-sim",
        json={"portfolio_id": "ai_tech_heavy", "cushion_ticker": "FAKE", "shift_pct": 20},
    )
    assert bad.status_code == 400
