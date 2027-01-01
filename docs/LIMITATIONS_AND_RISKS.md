# Limitations, Risks & Verification Guide — TailLens v0.5.0 (Engine v4)

> **Educational Challenge Notice:** TailLens is an educational risk-comprehension tool, **not** personalized investment advice, a trading signal generator, or a guarantee of future returns or maximum loss.

## 1. Major Failure Cases (Where TailLens Can Fail)

1. **Unannounced Jump & Gap Risk:**  
   All causal models — including `HAR-ML + AgACI` and `GJR-GARCH(1,1)-t` — estimate risk from information available through yesterday's close (`t - 1`). Sudden overnight earnings shocks, geopolitical surprises, bank runs, or policy announcements can cause single-day losses that exceed **both** predicted VaR and Expected Shortfall. Our *Synthetic Truth Lab* (`jump_diffusion` world) demonstrates this explicitly.
2. **Sudden Regime Transitions (Including Aug 2024 Yen Carry Unwind):**  
   On August 5, 2024, an unexpected Bank of Japan rate hike briefly pushed the VIX near `~65` inside days. During sharp inflection points following long calm stretches (also Feb–Mar 2020 or early 2022), volatility features and online conformal calibration (`AgACI`) need several sessions to adapt — expect brief breach clusters right at the turn.
3. **Inflation Threshold & Correlation Flips (`~2.5%–3.0%`):**  
   For roughly two decades before 2022 (low inflation), US Treasuries tended to cushion equity drops. When inflation rose sustainably above `~2.5%–3.0%`, stock–bond correlation flipped positive and both fell simultaneously. Historical correlation matrices and static backtests cannot promise future diversification benefits.
4. **Sector Divergence (2023 SVB Bank Panic):**  
   Market-wide averages hide massive industry dispersion: during March–May 2023, banking stocks sold off sharply while AI and semiconductor stocks rallied strongly. Portfolio-specific beta features reduce this gap, but concentrated single-stock risks still exceed sector ETF averages.
5. **VaR Is Not a Worst-Case Cap:**  
   Even at the FRTB **`97.5%`** standard, roughly **`2–3` out of every `100` trading days (`~6/year`)** are expected to break the threshold. At `99%`, expect `~2–3/year`. Real crash losses can be `2×–4×` larger — always inspect **Expected Shortfall (CVaR)** and historical recovery durations alongside VaR.
6. **Custom Live & Short-History Portfolios:**  
   Assets with shorter histories (such as `BTC-USD`, starting September 2014, or newer single stocks) lack 2008 GFC data and are never backfilled with synthetic values. Very short overlapping histories reduce statistical test power (Kupiec/Christoffersen have wide uncertainty below `~500` days).
7. **Model Disagreement & Hyperparameter Uncertainty:**  
   `HAR-ML + AgACI` does *not* strictly dominate strong econometric baselines like `GJR-GARCH(1,1)-t` or `GARCH(1,1)-t` on every portfolio, metric, and slice. Read the exact `FZ0` Diebold–Mariano tests inside **Methodology & Benchmarks → Benchmarks & Backtest** for honest wins, ties, and losses.

## 2. Structural Assumptions & Real-World Blind Spots Ignored by Daily Math

- **Bond-ETF NAV Discounts (March 2020):** During extreme market freezes, market prices of bond ETFs traded up to **`~6%` below net asset value** intraday before snapping back. Close-to-close daily models understate forced-exit panic costs.
- **Zero trading frictions:** Daily constant-weight rebalancing assumes zero commissions, taxes, bid–ask spreads, slippage, borrow costs, or market impact.
- **Indicative FRTB Liquidity Horizons:** Exit windows (`10d`–`60d`) are educational approximations inspired by Basel FRTB asset-class liquidity buckets — not live order-book market-depth quotes.
- **Close-to-close prices only:** Intraday flash crashes, margin-call liquidations, and exchange trading halts are invisible to daily closing data.
- **Survivorship bias:** The 22 core ETFs are liquid surviving funds in existence since 2007. Delisted funds, bankrupt issuers, and illiquid private assets are excluded.
- **Past rolling horizons ≠ future promises:** Rolling `1Y/2Y/5Y/10Y` outcome bands (*"X out of 10 finished positive"*) summarize past market history (`2007–2026`), not expected future returns.

## 3. What Users Should Independently Verify Before Relying on Any Risk Estimate

1. **Actual holdings vs. proxies:** Check whether your real portfolio holds concentrated single stocks, leverage, options, or illiquid assets that behave very differently from broad ETFs.
2. **Data freshness & source accuracy:** Compare `data/manifest.json` timestamps and SHA-256 checksums against official issuer/exchange closing prices for current conditions.
3. **Statistical test pass/fail status:** Inspect Kupiec POF, Christoffersen CC, `FZ0`, Acerbi `Z2`, and Basel Red % inside **Methodology & Benchmarks** — never trust a model that fails out-of-sample calibration blindly.
4. **Tail magnitude & exit speed:** Always pair VaR with Expected Shortfall (`97.5%` ES), real crash recovery months, and indicative liquidity horizons.
5. **Capacity vs. Composure (personal fit):** Volatility math cannot measure your emergency cash buffer, debt, taxes, or emotional tolerance during multi-year underwater stretches. Consult a qualified, licensed financial professional for personal decisions.
