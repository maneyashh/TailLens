"""Automated look-ahead leakage & causality verification tests."""

from __future__ import annotations

import numpy as np
import pandas as pd

from taillens.baselines import (
    forecast_ewma,
    forecast_gjr_garch_t,
    forecast_historical_sim,
    forecast_normal_rolling,
)
from taillens.config import load_config
from taillens.data import load_market_data
from taillens.features import build_features
from taillens.models import forecast_har_ml_bundle


def test_features_have_zero_future_leakage():
    ds = load_market_data(verify_hashes=True)
    rets = ds.returns_core["SPY"].iloc[:900].copy()
    ctx = ds.context.iloc[:900].copy()
    rc = ds.returns_core.iloc[:900].copy()

    f_orig = build_features(rets, context=ctx, returns_core=rc, include_cross_asset=True)

    # Severely shock row k and everything AFTER row k
    k = 600
    rets_mod = rets.copy()
    rets_mod.iloc[k:] = rets_mod.iloc[k:] + 0.15
    ctx_mod = ctx.copy()
    ctx_mod.iloc[k:] = ctx_mod.iloc[k:] * 4.0 + 25.0
    rc_mod = rc.copy()
    rc_mod.iloc[k:] = rc_mod.iloc[k:] - 0.12

    f_mod = build_features(rets_mod, context=ctx_mod, returns_core=rc_mod, include_cross_asset=True)

    # Every feature at index <= k MUST be bit-for-bit identical (forecast at k uses <= k-1!)
    pd.testing.assert_frame_equal(f_orig.iloc[: k + 1], f_mod.iloc[: k + 1], check_exact=False, rtol=0, atol=0)


def test_baselines_are_strictly_causal():
    rng = np.random.default_rng(123)
    idx = pd.bdate_range("2018-01-01", periods=600)
    r = pd.Series(rng.normal(0.0, 0.012, size=600), index=idx)
    k = 450
    r_mod = r.copy()
    r_mod.iloc[k:] = -0.25  # catastrophic crash starting at k

    for fn in (
        lambda s: forecast_normal_rolling(s, alpha=0.01, window=250),
        lambda s: forecast_historical_sim(s, alpha=0.01, window=250),
        lambda s: forecast_ewma(s, alpha=0.01, lam=0.94),
    ):
        a = fn(r)
        b = fn(r_mod)
        # Forecast emitted AT index k must NOT see r[k]
        pd.testing.assert_series_equal(a.var.iloc[: k + 1], b.var.iloc[: k + 1], rtol=0, atol=0)
        pd.testing.assert_series_equal(a.es.iloc[: k + 1], b.es.iloc[: k + 1], rtol=0, atol=0)


def test_har_ml_and_aci_have_zero_future_leakage():
    rng = np.random.default_rng(99)
    idx = pd.bdate_range("2017-01-01", periods=1000)
    r = pd.Series(rng.normal(0.0, 0.011, size=1000), index=idx)
    k = 800
    r_mod = r.copy()
    r_mod.iloc[k:] = -0.18  # massive future crash starting at index k

    cfg = dict(load_config()["har_ml"])
    cfg["min_train_days"] = 400
    cfg["refit_every"] = 63
    cfg["n_estimators"] = 40

    a = forecast_har_ml_bundle(r, alpha=0.01, cfg=cfg, seed=20261231, include_cross_asset=False)
    b = forecast_har_ml_bundle(r_mod, alpha=0.01, cfg=cfg, seed=20261231, include_cross_asset=False)

    # Forecast emitted AT index k (including vol scale, ACI, and AgACI) must be bit-for-bit identical!
    pd.testing.assert_series_equal(a.har_ml.var.iloc[: k + 1], b.har_ml.var.iloc[: k + 1], rtol=0, atol=0)
    pd.testing.assert_series_equal(a.har_ml_aci.var.iloc[: k + 1], b.har_ml_aci.var.iloc[: k + 1], rtol=0, atol=0)
    pd.testing.assert_series_equal(a.har_ml_agaci.var.iloc[: k + 1], b.har_ml_agaci.var.iloc[: k + 1], rtol=0, atol=0)
    pd.testing.assert_series_equal(a.har_ml_agaci.es.iloc[: k + 1], b.har_ml_agaci.es.iloc[: k + 1], rtol=0, atol=0)


def test_gjr_garch_t_is_strictly_causal():
    rng = np.random.default_rng(77)
    idx = pd.bdate_range("2018-01-01", periods=650)
    r = pd.Series(rng.normal(0.0, 0.012, size=650), index=idx)
    k = 500
    r_mod = r.copy()
    r_mod.iloc[k:] = -0.22
    a = forecast_gjr_garch_t(r, alpha=0.025, window=260, refit_every=42)
    b = forecast_gjr_garch_t(r_mod, alpha=0.025, window=260, refit_every=42)
    pd.testing.assert_series_equal(a.var.iloc[: k + 1], b.var.iloc[: k + 1], rtol=0, atol=0)
    pd.testing.assert_series_equal(a.es.iloc[: k + 1], b.es.iloc[: k + 1], rtol=0, atol=0)

