# Project Description — TailLens v0.5.0 (Engine v4)

## 1. The Problem

Retail and student investors are routinely handed two broken options: oversimplified charts built on fragile bell-curve assumptions, or intimidating institutional risk terminals filled with percentages, ticker symbols, and jargon. When real stress hits — the March 2020 bond-ETF freeze (`~6%` NAV discounts), the 2022 inflation threshold (`~2.5–3%`) flipping stock–bond correlation positive, the 2023 SVB bank panic (`Banks −4.2%` vs. `AI & Tech +18.3%`), or the August 2024 yen carry unwind (`VIX ~ 65`) — bell-curve averages break sharply and in clusters.

Equally risky, generic AI finance wrappers often produce unverified prose with zero causal backtests, zero strictly consistent loss scoring, and no disclosure of blind spots.

## 2. Intended Users

- **Everyday learners & beginner investors (ages 14+)** who want plain-English answers in real money (*"On a rough day, how much do I keep?"*, *"How long until it recovered?"*, *"Am I actually spread out?"*) without memorizing ticker codes or doing `%` math.
- **Finance educators & clubs** needing an offline, zero-API-key lab that demonstrates fat tails, asymmetric leverage volatility, correlation flips, and real-world blind spots honestly.
- **Quantitative reviewers** who want FRTB `97.5%` Expected Shortfall, `FZ0` joint loss, `GJR-GARCH(1,1)-t`, parameter-free `AgACI`, `Ledoit–Wolf` shrinkage, SHA-256 provenance, and automated leakage tests.

**Non-advisory boundary:** TailLens strictly measures downside risk, recovery history, and model uncertainty. It never forecasts expected returns, recommends buying/selling securities, or presents personalized investment advice.

## 3. Data Sources

All core data is public, cached offline under `data/`, and verified by SHA-256 checksums in `data/manifest.json`:

- **22 core liquid ETFs (daily adjusted close, `2007-04-11` → `2026-12-30`, 4,963 trading days):** Broad market (`SPY`, `QQQ`, `IWM`, `EFA`, `EEM`), 9 equity sectors (`XLF` Banks, `XLK` Tech, `SMH` AI Chips/Semiconductors, `XLV` Healthcare, `XLE` Energy, `XLP` Staples, `XLU` Utilities, `XLI` Industrials, `VNQ` Real Estate), 6 bond duration/credit tiers (`SHY`, `IEF`, `TLT`, `TIP`, `LQD`, `HYG`), and real assets (`GLD`, `DBC`).
- **Plain-English alias index (`personal.py`):** 37 curated offline and popular-stock aliases (US & India names such as `Apple`, `Nvidia`, `Banks`, `AI Chips`, `Safe Bonds`, `Gold`, `HDFC Bank`, `Reliance`, `TCS`) so users never need ticker codes.
- **Optional live stock lookup:** Fetches daily closes via `yfinance` when online; offline mode stays 100% functional with clear error messaging.
- **Forward-looking market context:** `^VIX` and `^TNX` (0 nulls, aligned to trading calendar).
- **Optional crypto sleeve:** `BTC-USD` (`2014-09-17+`, 3,090 days; never backfilled before inception).
- **Synthetic Truth Lab (5 seeded worlds, 3,000 days each, seed `20261231`):** IID Gaussian control, Student-t (`df=4`), GARCH(1,1)-t clustering, correlation flip (`−0.45 → +0.65`), and jump-diffusion flash crashes.

## 4. Quantitative & Behavioral Methods

Deterministic Python code computes **every number**; no LLM guesses or fabricates financial metrics.

### Baselines & Institutional Econometrics (7 Models Total)
1. **`normal_250`** — Rolling 250-day parametric Gaussian baseline.
2. **`hs_250`** — Rolling 250-day empirical Historical Simulation.
3. **`ewma`** — RiskMetrics EWMA (`λ = 0.94`).
4. **`garch_t`** — Rolling 1,000-day symmetric `GARCH(1,1)` with Student-t tails.
5. **`gjr_garch_t`** — Rolling asymmetric **`GJR-GARCH(1,1)-t`** (Glosten, Jagannathan & Runkle, 1993) capturing downside leverage spikes.
6. **`har_ml`** — Portfolio-beta-aware LightGBM HAR-ML volatility model (strictly causal 5-day realized log variance target, `i + 5 ≤ t`, Duan smearing) with static trailing residuals.
7. **`har_ml_agaci`** — TailLens v4 flagship: wraps `har_ml` with parameter-free multi-expert **AgACI** (Zaffran et al., ICML 2022), aggregating 5 online ACI experts via exponentially weighted pinball loss. (Fixed-γ `har_ml_aci` v3 is preserved in `aci_ablation` for transparent comparison.)

### Strictly Consistent Scoring & Diversification
- **FRTB `97.5%` Expected Shortfall (`α = 0.025`)** primary standard alongside legacy Basel `99%` VaR (`α = 0.01`) and `95%` (`α = 0.05`).
- **Fissler–Ziegel `FZ0` joint loss** (Patton, Ziegel & Chen, 2019) + Newey–West HAC Diebold–Mariano tests, Kupiec POF, Christoffersen CC, Acerbi–Szekely `Z2`, and rolling 250-day Basel Traffic Light zones.
- **Ledoit–Wolf shrinkage covariance + Meucci (2009) Shannon-entropy ENB:** Exposes hidden concentration honestly (e.g., `AI & Tech` 4 holdings = `1.01` independent bets; `Equal-Weight 11` = `1.28`; `Balanced All-Weather` = `3.06`).
- **Indicative FRTB Liquidity Horizons (`10d`–`60d`)** showing calm stress-exit speed.
- **Behavioral Risk Framing:** EU **PRIIPs `1–7`** scale, Gigerenzer **natural frequencies** (*"2–3 out of 100 days"*), Benartzi–Thaler **Goal Horizon rolling outcome bands** (`1Y/2Y/5Y/10Y`), and Oxford Risk separation of **Capacity** (horizon) vs. **Composure** (interactive **Sleep-Line** drawdown crossing counter).

## 5. Architecture & Key Design Choices

- **Ruthlessly calm single-page UX:** Eliminates multi-tab clutter and `"For Judges"` banners. Home answers 4 human questions (*What do I own?*, *What's a rough day?*, *Can I hold & sleep through it?*, *How did real crashes hit it & am I spread out?*), plus `localStorage` **Saved Mixes** and 1-click **Print / Save PDF Risk Report Card** (`@media print`).
- **Quiet `Methodology & Benchmarks` page:** Houses all 7-model tables (`FZ0`, DM-on-`FZ0`, `v3 → v4` ablation), `Ledoit–Wolf vs. Sample ENB`, Real-World Blind Spots, SHA-256 provenance, Synthetic Truth Lab, and Market Stress Lab.
- **Shared multi-alpha volatility fits:** `baselines.py` and `models.py` fit `GARCH-t`, `GJR-GARCH-t`, and LightGBM **once** per portfolio across `α ∈ {0.05, 0.025, 0.01}`, cutting full reproduction time ~3× (`290s`) with zero math change.
- **Strict causality enforced by CI tests:** `tests/test_leakage.py` perturbs future data and asserts bit-for-bit identical past outputs for features, baselines, `GJR-GARCH-t`, `HAR-ML`, `ACI`, and `AgACI`.
