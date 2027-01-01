"""Four strictly causal classical VaR / Expected Shortfall baseline estimators.

All forecasts at index t use strictly information available up to t-1.
Outputs VaR and ES as positive loss magnitudes (e.g., 0.025 means a 2.5% loss threshold).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from arch import arch_model
from scipy import stats


@dataclass
class RiskForecast:
    model_id: str
    var: pd.Series
    es: pd.Series
    vol: pd.Series
    extra: dict | None = None


def normal_es_factor(alpha: float) -> float:
    """Expected value of -Z | Z < z_alpha for standard Normal Z."""
    z = stats.norm.ppf(alpha)
    return float(stats.norm.pdf(z) / alpha)


def student_t_factors(nu: float, alpha: float) -> tuple[float, float]:
    """Exact VaR and ES factors for a unit-variance standardized Student-t(nu)."""
    nu_c = max(float(nu), 2.15)
    t_a = float(stats.t.ppf(alpha, df=nu_c))
    pdf_a = float(stats.t.pdf(t_a, df=nu_c))
    scale = np.sqrt((nu_c - 2.0) / nu_c)
    var_f = -t_a * scale
    es_t = (pdf_a / alpha) * (nu_c + t_a * t_a) / (nu_c - 1.0)
    es_f = es_t * scale
    return float(var_f), float(max(es_f, var_f))


def forecast_normal_rolling(returns: pd.Series, alpha: float, window: int = 250) -> RiskForecast:
    """Rolling Parametric Gaussian VaR/ES (strictly lagged by 1 day)."""
    mu = returns.rolling(window, min_periods=window).mean().shift(1)
    sigma = returns.rolling(window, min_periods=window).std(ddof=1).shift(1).clip(lower=1e-6)
    z_a = -float(stats.norm.ppf(alpha))
    es_f = normal_es_factor(alpha)
    var = (-mu + z_a * sigma).clip(lower=1e-6)
    es = (-mu + es_f * sigma).clip(lower=var)
    return RiskForecast(model_id="normal_250", var=var, es=es, vol=sigma)


def forecast_historical_sim(returns: pd.Series, alpha: float, window: int = 250) -> RiskForecast:
    """Rolling Historical Simulation empirical VaR/ES (strictly lagged by 1 day)."""
    vals = returns.to_numpy(dtype=float)
    n = len(vals)
    var_arr = np.full(n, np.nan)
    es_arr = np.full(n, np.nan)
    vol_arr = np.full(n, np.nan)

    for t in range(window, n):
        hist = vals[t - window : t]
        q = float(np.quantile(hist, alpha))
        tail = hist[hist <= q]
        var_arr[t] = max(-q, 1e-6)
        es_arr[t] = max(-float(np.mean(tail)) if len(tail) > 0 else -q, var_arr[t])
        vol_arr[t] = max(float(np.std(hist, ddof=1)), 1e-6)

    idx = returns.index
    return RiskForecast(
        model_id="hs_250",
        var=pd.Series(var_arr, index=idx),
        es=pd.Series(es_arr, index=idx),
        vol=pd.Series(vol_arr, index=idx),
    )


def forecast_ewma(returns: pd.Series, alpha: float, lam: float = 0.94, warmup: int = 60) -> RiskForecast:
    """RiskMetrics EWMA (lambda=0.94) Normal VaR/ES (strictly causal)."""
    vals = returns.to_numpy(dtype=float)
    n = len(vals)
    sig2 = np.full(n, np.nan)
    if n > warmup:
        init_var = max(float(np.var(vals[:warmup], ddof=1)), 1e-8)
        cur_var = init_var
        for t in range(warmup, n):
            # Forecast for t uses return at t-1
            cur_var = lam * cur_var + (1.0 - lam) * (vals[t - 1] ** 2)
            sig2[t] = max(cur_var, 1e-10)

    sigma = pd.Series(np.sqrt(sig2), index=returns.index)
    z_a = -float(stats.norm.ppf(alpha))
    es_f = normal_es_factor(alpha)
    var = (z_a * sigma).clip(lower=1e-6)
    es = (es_f * sigma).clip(lower=var)
    return RiskForecast(model_id="ewma", var=var, es=es, vol=sigma)


def _fit_garch_path(
    returns: pd.Series,
    window: int = 1000,
    refit_every: int = 21,
    asymmetric: bool = False,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Fit rolling GARCH(1,1)-t or GJR-GARCH(1,1)-t path once (alpha-independent)."""
    vals = returns.to_numpy(dtype=float)
    n = len(vals)
    sig_arr = np.full(n, np.nan)
    mu_arr = np.full(n, np.nan)
    nu_arr = np.full(n, np.nan)

    omega = 0.02
    a1 = 0.03 if asymmetric else 0.07
    g1 = 0.08 if asymmetric else 0.0
    b1 = 0.89 if asymmetric else 0.90
    mu = 0.0
    nu = 6.0
    cur_sig2 = max(float(np.var(vals[: min(250, n)] * 100.0)), 1e-4)
    start = min(window, max(250, n // 4))

    for t in range(start, n):
        if (t - start) % refit_every == 0:
            w_start = max(0, t - window)
            hist_pct = vals[w_start:t] * 100.0
            try:
                am = arch_model(
                    hist_pct,
                    vol="Garch",
                    p=1,
                    o=1 if asymmetric else 0,
                    q=1,
                    dist="StudentsT",
                    mean="Constant",
                    rescale=False,
                )
                res = am.fit(disp="off", show_warning=False, options={"maxiter": 250})
                p = res.params
                cand_mu = float(p.get("mu", 0.0))
                cand_omega = float(p.get("omega", omega))
                cand_a1 = float(p.get("alpha[1]", a1))
                cand_g1 = float(p.get("gamma[1]", g1)) if asymmetric else 0.0
                cand_b1 = float(p.get("beta[1]", b1))
                cand_nu = float(p.get("nu", nu))
                persistence = cand_a1 + 0.5 * cand_g1 + cand_b1
                ok = (
                    np.isfinite(cand_omega) and cand_omega > 0
                    and np.isfinite(cand_a1) and cand_a1 >= 0
                    and (not asymmetric or (np.isfinite(cand_g1) and (cand_a1 + cand_g1) >= 0))
                    and np.isfinite(cand_b1) and cand_b1 >= 0
                    and persistence < 0.999
                    and np.isfinite(cand_nu) and cand_nu > 2.2
                )
                if ok:
                    mu, omega, a1, g1, b1, nu = cand_mu, cand_omega, cand_a1, cand_g1, cand_b1, min(cand_nu, 60.0)
                    last_cv = float(res.conditional_volatility[-1])
                    cur_sig2 = max(last_cv * last_cv, 1e-6)
            except Exception:
                pass

        eps_prev = vals[t - 1] * 100.0 - mu
        lev = g1 if (asymmetric and eps_prev < 0.0) else 0.0
        cur_sig2 = max(omega + (a1 + lev) * (eps_prev * eps_prev) + b1 * cur_sig2, 1e-6)
        sig_arr[t] = np.sqrt(cur_sig2) / 100.0
        mu_arr[t] = mu / 100.0
        nu_arr[t] = nu

    return sig_arr, mu_arr, nu_arr


def _garch_from_path(
    model_id: str,
    index: pd.DatetimeIndex,
    sig_arr: np.ndarray,
    mu_arr: np.ndarray,
    nu_arr: np.ndarray,
    alpha: float,
) -> RiskForecast:
    n = len(sig_arr)
    var_arr = np.full(n, np.nan)
    es_arr = np.full(n, np.nan)
    cache: dict[float, tuple[float, float]] = {}
    for t in range(n):
        nu_t = nu_arr[t]
        if not np.isfinite(nu_t):
            continue
        nu_key = round(float(nu_t), 4)
        fac = cache.get(nu_key)
        if fac is None:
            fac = student_t_factors(nu_key, alpha)
            cache[nu_key] = fac
        var_f, es_f = fac
        v = max(-mu_arr[t] + var_f * sig_arr[t], 1e-6)
        e = max(-mu_arr[t] + es_f * sig_arr[t], v)
        var_arr[t] = v
        es_arr[t] = e
    return RiskForecast(
        model_id=model_id,
        var=pd.Series(var_arr, index=index),
        es=pd.Series(es_arr, index=index),
        vol=pd.Series(sig_arr, index=index),
        extra={"nu": pd.Series(nu_arr, index=index)},
    )


def forecast_garch_t_multi_alpha(
    returns: pd.Series,
    alphas: list[float],
    window: int = 1000,
    refit_every: int = 21,
) -> dict[float, RiskForecast]:
    sig_arr, mu_arr, nu_arr = _fit_garch_path(returns, window=window, refit_every=refit_every, asymmetric=False)
    return {a: _garch_from_path("garch_t", returns.index, sig_arr, mu_arr, nu_arr, a) for a in alphas}


def forecast_gjr_garch_t_multi_alpha(
    returns: pd.Series,
    alphas: list[float],
    window: int = 1000,
    refit_every: int = 21,
) -> dict[float, RiskForecast]:
    sig_arr, mu_arr, nu_arr = _fit_garch_path(returns, window=window, refit_every=refit_every, asymmetric=True)
    return {a: _garch_from_path("gjr_garch_t", returns.index, sig_arr, mu_arr, nu_arr, a) for a in alphas}


def forecast_garch_t(
    returns: pd.Series,
    alpha: float,
    window: int = 1000,
    refit_every: int = 21,
) -> RiskForecast:
    """Rolling Student-t GARCH(1,1) VaR/ES refit periodically (strictly causal).

    Uses percentage-scaled returns internally (r * 100) for numerical stability in arch.
    """
    return forecast_garch_t_multi_alpha(returns, [alpha], window=window, refit_every=refit_every)[alpha]


def forecast_gjr_garch_t(
    returns: pd.Series,
    alpha: float,
    window: int = 1000,
    refit_every: int = 21,
) -> RiskForecast:
    """Rolling Asymmetric GJR-GARCH(1,1)-t (Glosten, Jagannathan & Runkle, 1993).

    Captures the leverage effect: negative shocks increase next-day variance more
    than positive shocks of identical magnitude (gamma[1] * 1{eps_{t-1} < 0}).
    """
    return forecast_gjr_garch_t_multi_alpha(returns, [alpha], window=window, refit_every=refit_every)[alpha]
