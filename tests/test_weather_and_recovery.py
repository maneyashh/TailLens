"""Tests for standalone ACI calibration, historical recovery engine, Money Weather, and mix-diff APIs."""

from __future__ import annotations

import numpy as np
from fastapi.testclient import TestClient

from taillens.api import app
from taillens.calibration import AdaptiveConformalState, quantile_and_es
from taillens.data import build_portfolio_returns, load_market_data
from taillens.recovery import compute_episode_recovery, compute_history_comfort_stats

client = TestClient(app)


def test_aci_update_direction():
    aci = AdaptiveConformalState.create(target_alpha=0.01, gamma=0.008)
    start = aci.current_alpha
    # Breach must LOWER alpha_t (widening the safety buffer)
    after_breach = aci.update(realized_return=-0.05, predicted_var=0.02)
    assert after_breach < start
    # Calm day must gently raise alpha_t back toward target
    after_calm = aci.update(realized_return=0.005, predicted_var=0.02)
    assert after_calm > after_breach


def test_quantile_and_es_ordering():
    rng = np.random.default_rng(1)
    z = rng.standard_t(df=5, size=500)
    var_f, es_f = quantile_and_es(z, alpha_eff=0.01, fallback_alpha=0.01)
    assert var_f > 0
    assert es_f >= var_f


def test_episode_recovery_real_data():
    ds = load_market_data(verify_hashes=True)
    port, _, _, _ = build_portfolio_returns(ds, {"SPY": 0.6, "TLT": 0.4})
    rec_2020 = compute_episode_recovery(port, "2020-02-19", "2020-04-30")
    assert rec_2020["available"] is True
    assert rec_2020["max_drawdown_pct"] < -10.0
    assert rec_2020["still_recovering"] is False
    assert rec_2020["recovery_months"] is not None and rec_2020["recovery_months"] > 0

    # Regression: Balanced Mix rebounded before 2020-04-30; true peak-to-trough drop MUST be ~-11.8%, NOT -0.7%!
    from taillens.config import load_config
    cfg = load_config()
    aw, _, _, _ = build_portfolio_returns(ds, cfg["portfolios"]["all_weather"]["weights"])
    rec_aw_2020 = compute_episode_recovery(aw, "2020-02-19", "2020-04-30")
    assert rec_aw_2020["max_drawdown_pct"] < -10.0
    assert rec_aw_2020["trough_date"] == "2020-03-18"

    comfort = compute_history_comfort_stats(port)
    assert 0 < comfort["positive_1y_windows_pct"] <= 100
    assert comfort["years_covered"] > 15


def test_weather_summary_and_mix_diff_api():
    r = client.get("/api/weather-summary")
    assert r.status_code == 200
    body = r.json()
    assert "frtb_975" in body["trust_scorecard"]
    assert "legacy_99" in body["trust_scorecard"]
    assert body["trust_scorecard"]["frtb_975"]["total"] == 7
    assert body["trust_scorecard"]["legacy_99"]["total"] == 7
    assert isinstance(body["trust_scorecard"]["frtb_975"]["gjr_kupiec_pass"], int)
    assert isinstance(body["trust_scorecard"]["legacy_99"]["gjr_kupiec_pass"], int)
    assert "banking_bonds" in body["cards"]
    assert "ai_tech_heavy" in body["cards"]

    bk_card = body["cards"]["banking_bonds"]
    assert bk_card["diversification"]["available"] is True
    assert 1 <= bk_card["weather"]["priips_scale"] <= 7
    assert any(s["id"] == "yen_unwind_2024" for s in bk_card["storms"])
    st_23 = next(s for s in bk_card["storms"] if s["id"] == "bank_stress_2023")
    assert st_23["peer_callout"]["banks_pct"] < 0
    assert st_23["peer_callout"]["ai_pct"] > 10

    # Verify Aug 2024 Yen Shock headline matches the comparison bar identically
    ai_card = body["cards"]["ai_tech_heavy"]
    st_yen = next(s for s in ai_card["storms"] if s["id"] == "yen_unwind_2024")
    bar_yen = next(r for r in ai_card["race_by_storm"]["yen_unwind_2024"] if r["id"] == "ai_tech_heavy")
    assert st_yen["pct_change"] == bar_yen["pct"]

    diff = client.post("/api/mix-diff", json={"from_id": "banking_bonds", "to_id": "all_weather"})
    assert diff.status_code == 200
    db = diff.json()
    assert db["from_id"] == "banking_bonds"
    assert db["to_id"] == "all_weather"
    assert "es975_from_pct" in db
    assert "enb_from" in db
