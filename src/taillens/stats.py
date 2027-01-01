"""Rigorous statistical VaR & Expected Shortfall backtest diagnostics.

Implements:
- Kupiec (1995) Proportion of Failures (POF) LR test
- Christoffersen (1998) Independence (IND) & Conditional Coverage (CC) LR tests
- Basel Traffic Light rolling 250-day zone counts (99% VaR regulatory rule)
- Pinball (tick / quantile) loss
- Diebold-Mariano (1995) test with Newey-West HAC variance
- Expected Shortfall exceedance-ratio & Acerbi-Szekely Z2 diagnostic
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats


def _safe_float(x: float | np.floating) -> float | None:
    v = float(x)
    return v if np.isfinite(v) else None


def kupiec_pof(breaches: np.ndarray, alpha: float) -> dict[str, Any]:
    b = np.asarray(breaches, dtype=int)
    n = int(b.size)
    x = int(b.sum())
    if n == 0:
        return {"n": 0, "breaches": 0, "breach_rate": None, "lr": None, "p_value": None, "pass_05": None}

    p_hat = x / n
    # Log-likelihood under H0: p = alpha
    ll0 = x * np.log(alpha) + (n - x) * np.log(1.0 - alpha)
    # Log-likelihood under H1: p = p_hat (handle boundary cases cleanly)
    ll1 = 0.0
    if x > 0:
        ll1 += x * np.log(p_hat)
    if x < n:
        ll1 += (n - x) * np.log(1.0 - p_hat)

    lr = max(0.0, float(-2.0 * (ll0 - ll1)))
    p_value = float(1.0 - stats.chi2.cdf(lr, df=1))
    return {
        "n": n,
        "breaches": x,
        "expected_breaches": round(n * alpha, 2),
        "breach_rate": round(p_hat, 6),
        "target_rate": alpha,
        "lr": round(lr, 4),
        "p_value": round(p_value, 4),
        "pass_05": bool(p_value >= 0.05),
    }


def christoffersen_ind(breaches: np.ndarray) -> dict[str, Any]:
    b = np.asarray(breaches, dtype=int)
    if b.size < 2:
        return {"lr": None, "p_value": None, "pass_05": None, "n00": 0, "n01": 0, "n10": 0, "n11": 0}

    b_prev = b[:-1]
    b_curr = b[1:]
    n00 = int(np.sum((b_prev == 0) & (b_curr == 0)))
    n01 = int(np.sum((b_prev == 0) & (b_curr == 1)))
    n10 = int(np.sum((b_prev == 1) & (b_curr == 0)))
    n11 = int(np.sum((b_prev == 1) & (b_curr == 1)))

    n0 = n00 + n01
    n1 = n10 + n11
    total = n0 + n1
    pi = (n01 + n11) / total if total > 0 else 0.0

    def _xlogp(count: int, prob: float) -> float:
        return count * np.log(prob) if (count > 0 and prob > 0) else 0.0

    ll0 = _xlogp(n00 + n10, 1.0 - pi) + _xlogp(n01 + n11, pi)
    pi01 = n01 / n0 if n0 > 0 else 0.0
    pi11 = n11 / n1 if n1 > 0 else 0.0
    ll1 = (
        _xlogp(n00, 1.0 - pi01)
        + _xlogp(n01, pi01)
        + _xlogp(n10, 1.0 - pi11)
        + _xlogp(n11, pi11)
    )

    lr = max(0.0, float(-2.0 * (ll0 - ll1)))
    p_value = float(1.0 - stats.chi2.cdf(lr, df=1))
    return {
        "lr": round(lr, 4),
        "p_value": round(p_value, 4),
        "pass_05": bool(p_value >= 0.05),
        "n00": n00,
        "n01": n01,
        "n10": n10,
        "n11": n11,
        "p_repeat_breach": round(pi11, 4) if n1 > 0 else 0.0,
        "p_after_calm": round(pi01, 4) if n0 > 0 else 0.0,
    }


def christoffersen_cc(breaches: np.ndarray, alpha: float) -> dict[str, Any]:
    pof = kupiec_pof(breaches, alpha)
    ind = christoffersen_ind(breaches)
    if pof["lr"] is None or ind["lr"] is None:
        return {"lr": None, "p_value": None, "pass_05": None, "pof": pof, "ind": ind}
    lr_cc = float(pof["lr"] + ind["lr"])
    p_value = float(1.0 - stats.chi2.cdf(lr_cc, df=2))
    return {
        "lr": round(lr_cc, 4),
        "p_value": round(p_value, 4),
        "pass_05": bool(p_value >= 0.05),
        "pof": pof,
        "ind": ind,
    }


def basel_traffic_light(breaches: np.ndarray, window: int = 250) -> dict[str, Any]:
    """Regulatory 250-day rolling Basel zone classification (defined for 99% VaR)."""
    b = np.asarray(breaches, dtype=int)
    if b.size < window:
        cnt = int(b.sum())
        scaled = cnt * (window / max(b.size, 1))
        zone = "green" if scaled <= 4 else ("yellow" if scaled <= 9 else "red")
        return {"green_pct": 100.0 if zone == "green" else 0.0, "yellow_pct": 100.0 if zone == "yellow" else 0.0, "red_pct": 100.0 if zone == "red" else 0.0, "latest_zone": zone, "latest_250d_breaches": cnt, "windows": 0}

    rolling = pd.Series(b).rolling(window).sum().dropna().to_numpy()
    green = int(np.sum(rolling <= 4))
    yellow = int(np.sum((rolling >= 5) & (rolling <= 9)))
    red = int(np.sum(rolling >= 10))
    total = len(rolling)
    last_cnt = int(rolling[-1])
    latest_zone = "green" if last_cnt <= 4 else ("yellow" if last_cnt <= 9 else "red")
    return {
        "green_pct": round(100.0 * green / total, 1),
        "yellow_pct": round(100.0 * yellow / total, 1),
        "red_pct": round(100.0 * red / total, 1),
        "latest_zone": latest_zone,
        "latest_250d_breaches": last_cnt,
        "windows": total,
    }


def pinball_loss_series(returns: np.ndarray, var_pred: np.ndarray, alpha: float) -> np.ndarray:
    """Quantile (tick) loss where predicted alpha-quantile of return is q = -var_pred."""
    r = np.asarray(returns, dtype=float)
    q = -np.asarray(var_pred, dtype=float)
    diff = r - q
    return np.where(diff < 0.0, (alpha - 1.0) * diff, alpha * diff)


def fz0_loss_series(
    returns: np.ndarray,
    var_pred: np.ndarray,
    es_pred: np.ndarray,
    alpha: float,
) -> np.ndarray:
    """Fissler-Ziegel zero-homogeneous strictly consistent joint (VaR, ES) loss.

    Patton, Ziegel & Chen (2019), Journal of Econometrics 211(2), 388-413:
        L(Y, v, e; alpha) = -(1 / (alpha * e)) * 1{Y <= v} * (v - Y) + (v / e) + log(-e) - 1
    where v = -var_pred < 0 and e = -es_pred < 0 (e <= v). Lower is strictly better.
    """
    y = np.asarray(returns, dtype=float)
    v = -np.maximum(np.asarray(var_pred, dtype=float), 1e-6)
    e = -np.maximum(np.asarray(es_pred, dtype=float), np.maximum(np.asarray(var_pred, dtype=float), 1e-6))
    hit = (y <= v).astype(float)
    return -(1.0 / (alpha * e)) * hit * (v - y) + (v / e) + np.log(-e) - 1.0


def diebold_mariano(loss_a: np.ndarray, loss_b: np.ndarray, lag: int = 5) -> dict[str, Any]:
    """Two-sided Diebold-Mariano test with Newey-West HAC variance.

    Negative stat means model A has LOWER loss (better) than model B.
    """
    d = np.asarray(loss_a, dtype=float) - np.asarray(loss_b, dtype=float)
    d = d[np.isfinite(d)]
    n = len(d)
    if n < 30:
        return {"dm_stat": None, "p_value": None, "mean_diff": None, "winner_05": "insufficient"}

    d_mean = float(np.mean(d))
    centered = d - d_mean
    gamma0 = float(np.dot(centered, centered) / n)
    var = gamma0
    max_lag = min(lag, n - 2)
    for k in range(1, max_lag + 1):
        w = 1.0 - k / (max_lag + 1.0)
        cov_k = float(np.dot(centered[k:], centered[:-k]) / n)
        var += 2.0 * w * cov_k

    if var <= 1e-24:
        return {"dm_stat": 0.0, "p_value": 1.0, "mean_diff": _safe_float(d_mean), "winner_05": "tie"}

    se = np.sqrt(var / n)
    dm_stat = float(d_mean / se)
    p_value = float(2.0 * (1.0 - stats.norm.cdf(abs(dm_stat))))
    if p_value < 0.05:
        winner = "a" if dm_stat < 0 else "b"
    else:
        winner = "tie"
    return {
        "dm_stat": round(dm_stat, 4),
        "p_value": round(p_value, 4),
        "mean_diff": _safe_float(d_mean),
        "winner_05": winner,
    }


def es_diagnostics(
    returns: np.ndarray,
    var_pred: np.ndarray,
    es_pred: np.ndarray,
    alpha: float,
) -> dict[str, Any]:
    """Expected Shortfall exceedance-severity ratio and Acerbi-Szekely Z2 statistic."""
    r = np.asarray(returns, dtype=float)
    v = np.asarray(var_pred, dtype=float)
    es = np.maximum(np.asarray(es_pred, dtype=float), 1e-6)
    breaches = r < -v
    n = len(r)
    n_b = int(breaches.sum())

    if n_b == 0:
        return {
            "breach_count": 0,
            "avg_realized_tail_loss": None,
            "avg_predicted_es_on_breach": None,
            "severity_ratio": None,
            "acerbi_z2": round(float(1.0), 4),  # zero breaches -> positive Z2 (conservative)
        }

    realized_tail = -r[breaches]
    pred_es_b = es[breaches]
    ratio = float(np.mean(realized_tail) / max(np.mean(pred_es_b), 1e-9))
    # Acerbi & Szekely (2014) Z2: E[Z2] = 0 under correct ES; Z2 < 0 indicates under-estimation
    z2 = float(1.0 - np.sum(realized_tail / pred_es_b) / max(n * alpha, 1e-9))
    return {
        "breach_count": n_b,
        "avg_realized_tail_loss": round(float(np.mean(realized_tail)), 6),
        "avg_predicted_es_on_breach": round(float(np.mean(pred_es_b)), 6),
        "severity_ratio": round(ratio, 4),
        "acerbi_z2": round(z2, 4),
    }


def evaluate_series(
    returns: np.ndarray | pd.Series,
    var_pred: np.ndarray | pd.Series,
    es_pred: np.ndarray | pd.Series,
    alpha: float,
) -> dict[str, Any]:
    r = np.asarray(returns, dtype=float)
    v = np.asarray(var_pred, dtype=float)
    es = np.asarray(es_pred, dtype=float)
    mask = np.isfinite(r) & np.isfinite(v) & np.isfinite(es)
    r, v, es = r[mask], v[mask], es[mask]

    breaches = (r < -v).astype(int)
    cc = christoffersen_cc(breaches, alpha)
    p_loss = pinball_loss_series(r, v, alpha)
    fz0 = fz0_loss_series(r, v, es, alpha)
    es_diag = es_diagnostics(r, v, es, alpha)
    basel = basel_traffic_light(breaches) if abs(alpha - 0.01) < 1e-6 else None

    return {
        "n_days": int(len(r)),
        "alpha": alpha,
        "breaches": cc["pof"]["breaches"],
        "expected_breaches": cc["pof"]["expected_breaches"],
        "breach_rate_pct": round(100.0 * cc["pof"]["breach_rate"], 3) if cc["pof"]["breach_rate"] is not None else None,
        "target_rate_pct": round(100.0 * alpha, 2),
        "kupiec_lr": cc["pof"]["lr"],
        "kupiec_p": cc["pof"]["p_value"],
        "kupiec_pass": cc["pof"]["pass_05"],
        "christoffersen_ind_lr": cc["ind"]["lr"],
        "christoffersen_ind_p": cc["ind"]["p_value"],
        "christoffersen_ind_pass": cc["ind"]["pass_05"],
        "christoffersen_cc_lr": cc["lr"],
        "christoffersen_cc_p": cc["p_value"],
        "christoffersen_cc_pass": cc["pass_05"],
        "max_repeat_cluster_prob": cc["ind"].get("p_repeat_breach"),
        "mean_pinball_bps": round(float(np.mean(p_loss) * 10000.0), 4),
        "mean_fz0": round(float(np.mean(fz0)), 4),
        "avg_var_pct": round(float(np.mean(v) * 100.0), 3),
        "avg_es_pct": round(float(np.mean(es) * 100.0), 3),
        "es_severity_ratio": es_diag["severity_ratio"],
        "acerbi_z2": es_diag["acerbi_z2"],
        "basel": basel,
    }
