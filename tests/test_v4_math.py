"""TailLens v4 institutional math unit tests.

Covers:
- Fissler-Ziegel FZ0 strictly consistent joint (VaR, ES) loss
- AgACI parameter-free multi-expert ensemble weights & online breach response
- Ledoit-Wolf shrinkage + Meucci (2009) Effective Number of Bets bounds & clone collapse
- Sleep-Line crossing counter & Goal Horizon reality bands
- Plain-English asset alias search
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

from taillens.baselines import normal_es_factor
from taillens.calibration import AgAciEnsemble
from taillens.diversification import compute_institutional_diversification
from taillens.personal import compute_horizon_reality, compute_sleep_line_check, search_asset_aliases
from taillens.stats import fz0_loss_series


def test_fz0_exact_formula_and_strict_consistency():
    # Exact analytical check on a single point: alpha=0.025, v=-0.02, e=-0.03, y=-0.04
    l_hit = fz0_loss_series(np.array([-0.04]), np.array([0.02]), np.array([0.03]), alpha=0.025)[0]
    expected = -(1.0 / (0.025 * -0.03)) * 1.0 * (-0.02 - (-0.04)) + (-0.02 / -0.03) + np.log(0.03) - 1.0
    assert abs(l_hit - expected) < 1e-12

    # Strict consistency: true oracle (VaR, ES) beats systematically biased forecasts on large N(0, 0.01^2)
    rng = np.random.default_rng(2027)
    sig = 0.01
    alpha = 0.025
    y = rng.normal(0.0, sig, size=200_000)
    true_v = np.full_like(y, -float(stats.norm.ppf(alpha)) * sig)
    true_e = np.full_like(y, normal_es_factor(alpha) * sig)

    loss_true = float(np.mean(fz0_loss_series(y, true_v, true_e, alpha)))
    loss_under = float(np.mean(fz0_loss_series(y, true_v * 0.7, true_e * 0.7, alpha)))
    loss_over = float(np.mean(fz0_loss_series(y, true_v * 1.4, true_e * 1.4, alpha)))
    assert loss_true < loss_under
    assert loss_true < loss_over


def test_agaci_weights_sum_to_one_and_tighten_on_breach():
    rng = np.random.default_rng(5)
    past_z = rng.standard_t(df=5, size=400)
    ag = AgAciEnsemble.create(target_alpha=0.025)
    assert abs(float(np.sum(ag.weights)) - 1.0) < 1e-12
    a0 = ag.current_alpha
    # Repeated big downside shocks must lower alpha_eff (widen safety cushion)
    for _ in range(4):
        ag.step_experts_and_update(realized_return=-0.06, sigma_t=0.01, past_residuals=past_z)
        assert abs(float(np.sum(ag.weights)) - 1.0) < 1e-12
    assert ag.current_alpha < a0


def test_ledoit_wolf_meucci_enb_bounds_and_duplicate_collapse():
    rng = np.random.default_rng(42)
    idx = pd.bdate_range("2020-01-01", periods=300)
    x = rng.normal(0.0, 0.012, size=300)
    # Two virtually identical series (SMH vs XLK extreme clone test) -> ENB must collapse near 1.0!
    df_clone = pd.DataFrame({"SPY": x, "QQQ": x + rng.normal(0.0, 1e-4, size=300)}, index=idx)
    res_clone = compute_institutional_diversification(df_clone, {"SPY": 0.5, "QQQ": 0.5}, lookback=250)
    assert res_clone["available"] is True
    assert 1.0 <= res_clone["lw_enb"] < 1.15
    assert 1.0 <= res_clone["sample_enb"] < 1.15
    assert 1 <= res_clone["priips_scale"] <= 7

    # Three uncorrelated assets with equal weights -> ENB near 3.0!
    df_ind = pd.DataFrame(
        {
            "SPY": rng.normal(0.0, 0.01, size=300),
            "TLT": rng.normal(0.0, 0.01, size=300),
            "GLD": rng.normal(0.0, 0.01, size=300),
        },
        index=idx,
    )
    res_ind = compute_institutional_diversification(df_ind, {"SPY": 1 / 3, "TLT": 1 / 3, "GLD": 1 / 3}, lookback=250)
    assert 2.3 < res_ind["lw_enb"] <= 3.05


def test_sleep_line_and_horizons():
    idx = pd.bdate_range("2015-01-01", periods=1500)
    r = np.full(1500, 0.0005)
    # Engineer two distinct -20% drops separated by full recovery
    r[100:110] = -0.025
    r[110:250] = 0.003
    r[500:510] = -0.025
    r[510:650] = 0.003
    ser = pd.Series(r, index=idx)

    sl = compute_sleep_line_check(ser, sleep_drop_pct=15.0)
    assert sl["available"] is True
    assert sl["crossings"] == 2
    assert sl["longest_months_below"] > 0

    hz = compute_horizon_reality(ser)
    assert len(hz) >= 3
    assert hz[0]["years"] == 1
    assert 0 <= hz[0]["positive_out_of_10"] <= 10


def test_search_asset_aliases():
    assert search_asset_aliases("banks")[0]["ticker"] == "XLF"
    assert search_asset_aliases("gold")[0]["ticker"] == "GLD"
    assert any(x["ticker"] == "NVDA" for x in search_asset_aliases("nvidia"))
    assert any(x["ticker"] == "HDFCBANK.NS" for x in search_asset_aliases("hdfc bank"))
    assert all(x["offline"] for x in search_asset_aliases(""))
    assert all("query" not in x for x in search_asset_aliases(""))

    # Regression: 96% positive must NEVER round up to 10/10!
    idx2 = pd.bdate_range("2015-01-01", periods=1000)
    r2 = np.full(1000, 0.001)
    r2[200:260] = -0.01
    hz2 = compute_horizon_reality(pd.Series(r2, index=idx2))
    assert any(h["positive_pct"] < 100.0 and h["positive_out_of_10"] <= 9 for h in hz2)
