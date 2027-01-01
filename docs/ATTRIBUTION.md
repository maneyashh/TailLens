# Attribution & Transparency — TailLens v0.5.0 (Engine v4)

## 1. Datasets

- **Public Market ETF & Index Prices:** 22 broad, sector, and bond ETFs (`SPY`, `QQQ`, `IWM`, `EFA`, `EEM`, `XLF`, `XLK`, `SMH`, `XLV`, `XLE`, `XLP`, `XLU`, `XLI`, `VNQ`, `SHY`, `IEF`, `TLT`, `TIP`, `LQD`, `HYG`, `GLD`, `DBC`), `^VIX`, `^TNX`, and optional `BTC-USD`, fetched via [`yfinance`](https://github.com/ranaroussi/yfinance) from Yahoo Finance on December 31, 2026 (`2007-04-11` to `2026-12-30`). Stored locally under `data/` with SHA-256 provenance hashes in `data/manifest.json` solely for non-commercial educational research. Verify source terms before commercial redistribution.
- **Optional Live Ticker Lookup:** User-requested single-stock tickers (e.g., `AAPL`, `NVDA`, `HDFCBANK.NS`) fetch daily adjusted closes via `yfinance` when online; offline presets require zero network access.
- **Synthetic Benchmark Data:** Generated deterministically by `src/taillens/synthetic.py` using fixed seed `20261231`.

## 2. Academic Papers, Regulatory Standards & Behavioral Research

### Econometrics, Scoring & Conformal Risk Calibration
- **Kupiec, P. H. (1995).** *Techniques for Verifying the Accuracy of Risk Measurement Models.* Journal of Derivatives, 3(2), 73–84.
- **Christoffersen, P. F. (1998).** *Evaluating Interval Forecasts.* International Economic Review, 39(4), 841–862.
- **Diebold, F. X., & Mariano, R. S. (1995).** *Comparing Predictive Accuracy.* Journal of Business & Economic Statistics, 13(3), 253–263.
- **Glosten, L. R., Jagannathan, R., & Runkle, D. E. (1993).** *On the Relation between the Expected Value and the Volatility of the Nominal Excess Return on Stocks.* Journal of Finance, 48(5), 1779–1801 (`GJR-GARCH`).
- **Duan, N. (1983).** *Smearing Estimate: A Nonparametric Retransformation Method.* Journal of the American Statistical Association, 78(383), 605–610.
- **Corsi, F. (2009).** *A Simple Approximate Long-Memory Model of Realized Volatility.* Journal of Financial Econometrics, 7(2), 174–196 (`HAR`).
- **Acerbi, C., & Szekely, B. (2014).** *Back-testing Expected Shortfall.* Risk Magazine (`Z2`).
- **Fissler, T., & Ziegel, J. F. (2016).** *Higher Order Elicitability and Osband's Principle.* Annals of Statistics, 44(4), 1680–1707.
- **Patton, A. J., Ziegel, J. F., & Chen, R. (2019).** *Dynamic Semiparametric Models for Expected Shortfall (and Value-at-Risk).* Journal of Econometrics, 211(2), 388–413 (`FZ0` strictly consistent joint loss).
- **Gibbs, I., & Candès, E. (2021).** *Adaptive Conformal Inference Under Distribution Shift.* NeurIPS 2021 (`ACI`).
- **Zaffran, M., Féron, O., Goude, Y., Josse, J., & Dieuleveut, A. (2022).** *Adaptive Conformal Predictions for Time Series.* ICML 2022 (`AgACI`).
- **Angelopoulos, A. N., Candès, E. J., & Tibshirani, R. J. (2023).** *Conformal PID Control for Time Series Prediction.* NeurIPS 2023 (conceptual framing for online conformal adaptation).

### Portfolio Covariance, Diversification & Standards
- **Ledoit, O., & Wolf, M. (2004).** *A Well-Conditioned Estimator for Large-Dimensional Covariance Matrices.* Journal of Multivariate Analysis, 88(2), 365–411.
- **Meucci, A. (2009).** *Managing Diversification.* Risk Magazine, 22(5), 74–79 (Effective Number of Bets via Shannon entropy).
- **Kritzman, M., Li, Y., Page, S., & Rigobon, R. (2011).** *Principal Components as a Measure of Systemic Risk.* Journal of Portfolio Management, 37(4), 112–126 (Absorption Ratio).
- **Basel Committee on Banking Supervision (BCBS) — FRTB.** Minimum capital requirements for market risk (`97.5%` Expected Shortfall & liquidity horizon buckets).
- **EU PRIIPs Regulation (RTS).** `1–7` annualized-volatility risk scale inspiration for calm retail framing.

### Behavioral Finance & Risk Communication
- **Gigerenzer, G.** *Natural frequencies* framing (e.g., *"2–3 out of 100 days"* instead of abstract percentages).
- **Benartzi, S., & Thaler, R. H. (1995).** *Myopic Loss Aversion and the Equity Premium Puzzle.* Quarterly Journal of Economics, 110(1), 73–92 (multi-year horizon framing & recovery durations).
- **Oxford Risk.** Separation of *Risk Capacity* (horizon / ability to wait) vs. *Risk Composure* (sleep-line comfort with drops).

## 3. Open-Source Libraries & Exact Verified Versions

Verified build/test environment: **Python `3.12.5`** · **Node.js `v26.13.0`**.

### Backend / Quantitative Engine (Python)
| Package | Verified Version | Role |
|---|---|---|
| `numpy` | `2.6.0` | Numerical arrays and linear algebra |
| `pandas` | `3.1.2` | Time-series alignment and rolling windows |
| `scipy` | `1.18.1` | Statistical distributions and hypothesis tests |
| `scikit-learn` | `1.10.0` | `LedoitWolf` shrinkage covariance estimator |
| `lightgbm` | `4.7.0` | Gradient-boosted HAR-ML volatility trees & exact native TreeSHAP (`pred_contrib=True`) |
| `arch` | `9.0.0` | Student-t `GARCH(1,1)` and asymmetric `GJR-GARCH(1,1)` baselines |
| `fastapi` | `0.170.9` | API server and validation |
| `uvicorn` | `0.58.0` | ASGI runtime server |
| `pydantic` | `2.14.4` | Request schema validation |
| `pyyaml` | `6.0.5` | Frozen evaluation config loading |
| `requests` | `2.34.2` | HTTP client utilities |
| `matplotlib` | `3.11.2` | Static publication figures in `reports/figures/` |
| `yfinance` | `1.9.0` | Reproducible public data ingestion & optional live lookup |
| `pytest` / `httpx` | `9.2.0` / `0.29.0` | Automated leakage, math, security & API test suite |

*(Plus `python-multipart` for CSV upload parsing.)*

### Frontend (TypeScript / React — Self-Hosted Offline Bundle)
| Package | Verified Version | Role |
|---|---|---|
| `react` / `react-dom` | `19.3.1` | Component UI & lazy code-splitting |
| `typescript` | `5.9.3` | Strict compile-time type safety |
| `vite` | `6.4.6` | Production bundling & vendor chunking |
| `tailwindcss` (`@tailwindcss/vite`) | `4.3.5` | Design-token styling & print styles |
| `echarts` | `5.6.0` | Interactive crash replays, heatmaps & zoomable backtests |
| `lucide-react` | `0.468.0` | Crisp UI iconography |
| `@fontsource/instrument-serif` | `6.0.1` | Self-hosted editorial serif display font |
| `@fontsource/plus-jakarta-sans` | `6.0.2` | Self-hosted UI sans-serif font |
| `@fontsource/jetbrains-mono` | `6.0.2` | Self-hosted tabular monospace font |

## 4. Conceptual Hackathon Inspiration

- Pre-registered VaR/Kupiec statistical rigor inspired by **Team Tau** (*FINOS Fall 2026 Hackathon*).
- Forward-looking implied + ML volatility risk framing inspired by **AdvisorIQ** (*The FinTech Hackathon*, Devpost).

## 5. AI Coding Assistance Disclosure

Parts of TailLens's scaffolding, code implementation, test suite, UI components, and documentation were authored collaboratively with **Google Antigravity** (AI coding assistant). All quantitative metrics, benchmark tables, and charts were computed directly by executing `python -m taillens.reproduce` against real cached market data and seeded synthetic generators — never fabricated by an LLM.
