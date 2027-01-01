# Pre-Registered Evaluation Protocol — TailLens

**Frozen:** December 31, 2026 (prior to running final holdout evaluation on `2024-01-01` onward).  
**Purpose:** Commit to datasets, splits, models, statistical tests, and falsifiable hypotheses in advance so results cannot be cherry-picked or p-hacked.

---

## 1. Educational Scope & Non-Advisory Commitment

TailLens measures and explains **downside market risk** and **model failure modes**. It does not forecast expected returns, recommend trades, or provide personalized investment advice.

## 2. Data & Splits

- **Core universe:** 11 liquid, public ETFs (`SPY`, `QQQ`, `IWM`, `EFA`, `EEM`, `TLT`, `IEF`, `HYG`, `SHY`, `GLD`, `DBC`) with daily adjusted close returns from `2007-04-11` through latest available close in `2026`.
- **Forward-looking market context:** CBOE Volatility Index (`^VIX`) and 10-Year US Treasury yield (`^TNX`). Optional `BTC-USD` is analyzed only from `2014-09` onward with explicit missing-history flags (never backfilled).
- **Splits (strictly chronological, zero shuffling):**
  - **Warm-up / initial fit:** `2007-04-11` to `2014-12-31`
  - **Walk-forward validation:** `2015-01-01` to `2023-12-31`
  - **Locked final holdout:** `2024-01-01` to latest close (evaluated once with frozen config)
- **Return convention:** Simple daily close-to-close portfolio returns rebalanced daily to fixed target weights (ignoring transaction costs, taxes, and slippage — explicitly disclosed as an assumption).

## 3. Target Quantities & Estimators

For confidence levels `95%` (`alpha = 0.05`) and `99%` (`alpha = 0.01`), 1-day ahead:
- **Value at Risk (`VaR_alpha`):** Predicted positive loss threshold `L_t` such that `P(r_t < -L_t | F_{t-1}) = alpha`.
- **Expected Shortfall (`ES_alpha`):** Predicted average loss magnitude conditional on `r_t < -L_t`.

Models compared on identical trading days:
1. `normal_250` — 250-day rolling Parametric Gaussian VaR/ES.
2. `hs_250` — 250-day rolling Historical Simulation empirical quantile/ES.
3. `ewma` — RiskMetrics EWMA (`lambda = 0.94`) with Normal quantile/ES.
4. `garch_t` — Rolling `GARCH(1,1)` with Student-t innovations (1000-day window, refit every 21 trading days).
5. `har_ml` — Volatility-scaled LightGBM HAR-ML forecaster (strictly lagged features, refit quarterly) with trailing standardized residual quantile (no online conformal update — ablation baseline).
6. `har_ml_aci` — Flagship: `har_ml` wrapped with **Adaptive Conformal Inference (ACI)** (Gibbs & Candes, 2021) so target miscoverage `alpha_t` adapts online after breach clusters.

## 4. Statistical Evaluation Metrics

1. **Kupiec Proportion of Failures (POF) test** — exact likelihood ratio test for unconditional coverage (`p >= 0.05` = fail to reject correct coverage).
2. **Christoffersen Independence (IND) & Conditional Coverage (CC) tests** — tests whether breaches cluster consecutively (`p >= 0.05` = no significant clustering / calibrated conditional coverage).
3. **Basel Traffic Light Zone** (trailing 250-day rolling windows at `99%` VaR: Green `<= 4`, Yellow `5–9`, Red `>= 10` breaches).
4. **Mean Pinball (Quantile) Loss & Diebold–Mariano (DM) test** — evaluates joint calibration + sharpness so overly wide/conservative forecasts are penalized. Two-sided DM test compares `har_ml_aci` vs. `ewma` and `garch_t` (Newey-West lag = 5).
5. **Expected Shortfall Exceedance Residual Ratio** — average realized loss on breach days divided by average predicted ES on breach days (ideal = `1.00`; `> 1.00` means tail losses were *worse* than predicted) plus Acerbi–Szekely Z2 statistic.
6. **Slice & Stress Reporting:** Every model is reported across (a) Full out-of-sample `2015–2026`, (b) Validation `2015–2023`, (c) Locked Holdout `2024–2026`, (d) Stress vs. Calm regimes (`^VIX >= 25` vs. `< 25`), (e) Named historical crises, and (f) 5 seeded synthetic worlds with analytic ground-truth VaR.

## 5. Pre-Registered Hypotheses

- **H1 (Thin-Tail Failure):** `normal_250` fails unconditional (`Kupiec p < 0.05`) or conditional coverage (`CC p < 0.05`) at `99%` VaR on equity-heavy portfolios over `2015–2026`.
- **H2 (Reduced Clustering):** `har_ml_aci` reduces breach clustering and Red/Yellow Basel windows relative to static `normal_250` and `hs_250` across all 5 preset portfolios.
- **H3 (Competitive Against Strong Baselines):** `har_ml_aci` achieves lower or statistically indistinguishable pinball loss relative to `ewma` and `garch_t` (reported honestly with DM p-values, including every portfolio/slice where `ewma` or `garch_t` wins).
- **H4 (Honest Jump-Crash Failure):** On the synthetic Jump-Diffusion Flash Crash DGP, *every* model (including `har_ml_aci`) under-covers or severely under-predicts tail magnitude during unannounced jump shocks.

## 6. Deviation Policy

If any runtime or numerical adjustment is needed after freezing this file (e.g., solver convergence fallback on short synthetic windows or data start-date adjustment), it must be logged transparently in a **Deviations from Pre-Registration** section inside `docs/EVALUATION.md`. No metric or portfolio will be dropped post-hoc.
