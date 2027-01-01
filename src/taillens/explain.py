"""Deterministic, zero-hallucination plain-English explanations grounded strictly
in computed metrics, exact SHAP contributions, and statistical test results."""

from __future__ import annotations

from typing import Any


def explain_latest_risk(
    portfolio_label: str,
    model_forecasts: dict[str, dict[str, Any]],
    latest_shap: list[dict[str, Any]],
    fragility: dict[str, Any],
    alpha: float = 0.01,
) -> dict[str, Any]:
    conf_num = (1.0 - alpha) * 100.0
    conf_str = f"{conf_num:.1f}%" if abs(conf_num - round(conf_num)) > 0.05 else f"{int(round(conf_num))}%"
    n_expected = round(alpha * 100.0, 1)
    freq_label = (
        f"~{n_expected:.1f} out of 100 days"
        if abs(n_expected - round(n_expected)) > 0.05
        else f"~{int(round(n_expected))} out of 100 days"
    )
    vars_list = [v["var_pct"] for v in model_forecasts.values() if v.get("var_pct") is not None]
    min_var = min(vars_list) if vars_list else 0.0
    max_var = max(vars_list) if vars_list else 0.0
    spread = max_var - min_var

    aci = model_forecasts.get("har_ml_agaci") or model_forecasts.get("har_ml_aci", {})
    norm = model_forecasts.get("normal_250", {})
    aci_var = aci.get("var_pct")
    norm_var = norm.get("var_pct")

    if aci_var is not None and norm_var is not None:
        gap = aci_var - norm_var
        if abs(gap) < 0.25:
            summary = (
                f"For {portfolio_label}, TailLens HAR-ML + AgACI estimates a 1-day {conf_str} VaR of "
                f"-{aci_var:.2f}%, closely matching the simple 250-day Normal baseline (-{norm_var:.2f}%)."
            )
        elif gap > 0:
            summary = (
                f"For {portfolio_label}, TailLens HAR-ML + AgACI estimates a 1-day {conf_str} VaR of "
                f"-{aci_var:.2f}% — {gap:.2f} percentage points MORE cautious than the 250-day Normal baseline "
                f"(-{norm_var:.2f}%) because current volatility, implied risk, or tail behavior looks elevated."
            )
        else:
            summary = (
                f"For {portfolio_label}, TailLens HAR-ML + AgACI estimates a 1-day {conf_str} VaR of "
                f"-{aci_var:.2f}% — {abs(gap):.2f} percentage points calmer than the 250-day Normal baseline "
                f"(-{norm_var:.2f}%), reflecting quieter recent volatility than the trailing 1-year average."
            )
    else:
        summary = f"Downside risk summary for {portfolio_label} at the {conf_str} confidence level."

    top_pos = [d for d in latest_shap if d["approx_vol_pct_effect"] > 0.5][:3]
    top_neg = [d for d in latest_shap if d["approx_vol_pct_effect"] < -0.5][:2]
    drivers: list[str] = []
    if top_pos:
        parts = [f"{d['label']} ({d['approx_vol_pct_effect']:+.1f}%)" for d in top_pos]
        drivers.append("Pushing risk higher vs. 1Y norm: " + ", ".join(parts) + ".")
    if top_neg:
        parts = [f"{d['label']} ({d['approx_vol_pct_effect']:+.1f}%)" for d in top_neg]
        drivers.append("Pulling risk lower vs. 1Y norm: " + ", ".join(parts) + ".")
    if not drivers:
        drivers.append("Risk drivers are currently close to their trailing 250-day averages.")

    disagreement_note = (
        f"Across all {len(model_forecasts)} models, 1-day {conf_str} VaR ranges from -{min_var:.2f}% to -{max_var:.2f}% "
        f"(model-disagreement spread: {spread:.2f} pp). "
        + (
            "Wide disagreement signals genuine model uncertainty — treat any single number cautiously."
            if spread >= 0.75
            else "Models broadly agree under recent conditions, though sudden shocks can still break consensus."
        )
    )

    frag_tier = fragility.get("fragility_tier", "moderate")
    ar_pct = fragility.get("absorption_percentile")
    frag_note = (
        f"Systemic coupling (Absorption Ratio) sits at the {ar_pct:.0f}th historical percentile ({frag_tier} fragility)."
        if ar_pct is not None
        else "Systemic coupling data unavailable."
    )

    return {
        "headline": summary,
        "drivers": drivers,
        "disagreement_note": disagreement_note,
        "fragility_note": frag_note,
        "verify_checklist": [
            "Check whether your actual holdings match the static weights (hidden concentration or single-stock risk isn't captured by broad ETFs).",
            f"Remember {conf_str} VaR is NOT the worst-case loss — roughly {freq_label} are expected to break it, and Expected Shortfall averages losses past that line.",
            "Confirm whether market structure or correlations shifted recently (e.g., 2022 inflation broke the decades-old stock-bond hedge).",
            "Account for real-world frictions ignored here: bid-ask spreads, bond-ETF NAV discounts in panics (up to ~6% in Mar 2020), taxes, trading halts, and overnight gap risk.",
            "Cross-check the Backtest & Failure Tabs: a model that failed Kupiec or Christoffersen tests shouldn't be trusted blindly.",
        ],
    }


def explain_failures(
    returns: Any,
    forecasts: dict[str, Any],
    alpha: float = 0.01,
) -> list[dict[str, Any]]:
    """Extract the worst historical VaR failure episodes (largest unexpected misses)."""
    aci = forecasts.get("har_ml_agaci") or forecasts["har_ml_aci"]
    norm = forecasts["normal_250"]
    df = (
        returns.to_frame("ret")
        .join(aci.var.rename("aci_var"))
        .join(aci.es.rename("aci_es"))
        .join(norm.var.rename("norm_var"))
        .dropna()
    )
    df["aci_miss"] = (-df["ret"]) - df["aci_var"]
    df["norm_miss"] = (-df["ret"]) - df["norm_var"]
    conf_num = (1.0 - alpha) * 100.0
    conf_str = f"{conf_num:.1f}%" if abs(conf_num - round(conf_num)) > 0.05 else f"{int(round(conf_num))}%"
    worst = df[df["aci_miss"] > 0].sort_values("aci_miss", ascending=False).head(8)

    items: list[dict[str, Any]] = []
    for d, row in worst.iterrows():
        realized = float(row["ret"] * 100.0)
        pred_v = float(row["aci_var"] * 100.0)
        pred_es = float(row["aci_es"] * 100.0)
        norm_v = float(row["norm_var"] * 100.0)
        severity = "extreme" if (-realized) > pred_es else "moderate"
        items.append(
            {
                "date": str(d.date()),
                "realized_return_pct": round(realized, 2),
                "har_ml_agaci_var_pct": round(-pred_v, 2),
                "har_ml_agaci_es_pct": round(-pred_es, 2),
                "normal_var_pct": round(-norm_v, 2),
                "miss_pp": round(float(row["aci_miss"] * 100.0), 2),
                "beat_es_warning": bool((-realized) > pred_es),
                "severity": severity,
                "why_failed": (
                    "Realized loss exceeded BOTH predicted VaR and Expected Shortfall — typical of a sudden gap shock "
                    "or rapid regime break before volatility features updated."
                    if severity == "extreme"
                    else f"Realized loss breached the {conf_str} VaR line but stayed within the Expected Shortfall cushion."
                ),
            }
        )
    return items
