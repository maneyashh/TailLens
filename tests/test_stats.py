"""Unit tests verifying statistical backtest formulas against known/Monte-Carlo values."""

from __future__ import annotations

import numpy as np
from scipy import stats

from taillens.baselines import normal_es_factor, student_t_factors
from taillens.stats import (
    basel_traffic_light,
    christoffersen_cc,
    christoffersen_ind,
    diebold_mariano,
    es_diagnostics,
    kupiec_pof,
    pinball_loss_series,
)


def test_kupiec_exact_target_passes():
    # Exactly 10 breaches in 1000 days at alpha=0.01 -> LR = 0.0, p = 1.0
    b = np.zeros(1000, dtype=int)
    b[:1000:100] = 1
    res = kupiec_pof(b, alpha=0.01)
    assert res["breaches"] == 10
    assert abs(res["lr"]) < 1e-6
    assert res["p_value"] == 1.0
    assert res["pass_05"] is True


def test_kupiec_excessive_breaches_rejects():
    # 30 breaches in 1000 days at alpha=0.01 -> strongly rejected
    b = np.zeros(1000, dtype=int)
    b[:30] = 1
    res = kupiec_pof(b, alpha=0.01)
    assert res["pass_05"] is False
    assert res["p_value"] < 0.001


def test_kupiec_zero_breaches_handles_boundary():
    b = np.zeros(250, dtype=int)
    res = kupiec_pof(b, alpha=0.01)
    assert res["breaches"] == 0
    assert res["lr"] is not None
    assert np.isfinite(res["lr"])


def test_christoffersen_detects_clustering():
    # 10 consecutive breaches in 1000 days: exact overall rate = 1%, but extreme clustering!
    b = np.zeros(1000, dtype=int)
    b[500:510] = 1
    pof = kupiec_pof(b, alpha=0.01)
    ind = christoffersen_ind(b)
    cc = christoffersen_cc(b, alpha=0.01)
    assert pof["pass_05"] is True
    assert ind["pass_05"] is False
    assert ind["p_value"] < 0.001
    assert cc["pass_05"] is False


def test_student_t_es_matches_monte_carlo():
    rng = np.random.default_rng(42)
    nu = 4.0
    alpha = 0.01
    scale = np.sqrt((nu - 2.0) / nu)
    draws = rng.standard_t(df=nu, size=400_000) * scale
    q_mc = float(np.quantile(draws, alpha))
    es_mc = -float(np.mean(draws[draws <= q_mc]))
    var_f, es_f = student_t_factors(nu, alpha)
    assert abs(var_f - (-q_mc)) < 0.05
    assert abs(es_f - es_mc) < 0.08


def test_normal_es_factor_value():
    # Standard textbook value: ES_0.99 for N(0,1) ~ 2.6652
    assert abs(normal_es_factor(0.01) - 2.6652) < 0.001


def test_basel_zones():
    b = np.zeros(500, dtype=int)
    b[:12] = 1  # early cluster -> red then green
    res = basel_traffic_light(b, window=250)
    assert res["red_pct"] > 0
    assert res["latest_zone"] == "green"


def test_pinball_and_diebold_mariano():
    rng = np.random.default_rng(7)
    r = rng.normal(0.0, 0.01, size=800)
    good_var = np.full(800, -float(stats.norm.ppf(0.01)) * 0.01)
    bad_var = np.full(800, 0.005)
    l_good = pinball_loss_series(r, good_var, 0.01)
    l_bad = pinball_loss_series(r, bad_var, 0.01)
    assert np.mean(l_good) < np.mean(l_bad)
    dm = diebold_mariano(l_good, l_bad)
    assert dm["winner_05"] == "a"
    assert dm["p_value"] < 0.05


def test_es_severity_ratio():
    r = np.array([-0.05, -0.04, 0.01, 0.02, 0.00])
    v = np.full(5, 0.02)
    es = np.full(5, 0.03)
    diag = es_diagnostics(r, v, es, alpha=0.05)
    assert diag["breach_count"] == 2
    assert abs(diag["severity_ratio"] - 1.5) < 1e-4
