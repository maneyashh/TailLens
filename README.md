<div align="center">
  <img src="frontend/public/favicon.svg" alt="TailLens Logo" width="80" height="80" />
  <h1>TailLens</h1>
  <p><strong>Institutional-grade downside risk math behind an Apple Liquid Glass, artist-crafted interface.</strong></p>
  <p>
    Type what you own in plain English (<em>“Banks”</em>, <em>“AI Chips”</em>, <em>“Gold”</em>, <em>“Apple”</em>, <em>“HDFC Bank”</em>)
    or drop a CSV spreadsheet — zero percentage math, zero jargon, zero accounts, zero API keys.
    Watch the room shift atmospheric mood with your portfolio’s risk, explore a <strong>100-Day Mosaic</strong>,
    inspect the <strong>Live AI X-Ray</strong> (<code>TreeSHAP</code>), replay <strong>4 real crashes</strong>
    (including the Aug 2024 Yen Shock), and drag <strong>Add a Cushion</strong> using real <code>Ledoit–Wolf</code> math.
  </p>
  <p>
    <em>Educational research tool only — never promises returns or provides personalized investment advice.</em>
  </p>
</div>

---

## Gallery

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-balanced-jade.png" alt="TailLens Balanced Mix — Jade Twilight Hero" /><br />
      <sub><strong>Balanced Mix (Calm Mood)</strong> — Full-bleed twilight sky, Instrument Serif headline, hairline trio &amp; 100-Day Liquid Glass Mosaic.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-ai-amethyst.png" alt="TailLens AI & Tech — Amethyst Storm Hero" /><br />
      <sub><strong>AI &amp; Tech (High Energy Mood)</strong> — The entire room shifts to amethyst &amp; ember as volatility jumps from 7.2% to 23.9%.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/glass-orbs-cushion.png" alt="3D Glass Orbs & Add a Cushion Sandbox" /><br />
      <sub><strong>3D Glass Orbs + “Add a Cushion”</strong> — Exposes 4 tech holdings acting as <code>1.0</code> independent bet, with a live <code>Ledoit–Wolf</code> cushion slider.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/methodology-backtest.png" alt="Methodology & Benchmarks Dark Backtest" /><br />
      <sub><strong>Methodology &amp; Benchmarks</strong> — 7-model walk-forward FRTB 97.5% ES backtest, locked 2024+ holdout &amp; exact <code>FZ0</code> joint scoring.</sub>
    </td>
  </tr>
</table>

---

## What Makes TailLens Different

1. **Explorable, Zero-Jargon Experience (`v5`):**
   - **100-Day Liquid Glass Mosaic:** Replaces abstract `α = 0.025` jargon with 100 translucent days — toggle **`vs. Bell Curve`** to reveal the extra surprise days textbook models miss.
   - **Live AI X-Ray (`TreeSHAP`):** Explains in plain English why today’s forecast sits calmer or higher than its 1-year norm, alongside live `^VIX`, Stock–Bond correlation, and portfolio `Beta`.
   - **Rolling Horizon Barcode (`1Y / 2Y / 5Y / 10Y`):** Hover any bar from `2007–2026` to read exact calendar dates and real-money outcomes (past history, not a promise).
   - **Living Racing Crash Replays (`Play ▶`):** Animate **2020 Freeze · 2022 Rate Flip · 2023 Bank Panic · Aug 2024 Yen Shock** peak → trough → break-even against peer mixes.
   - **Interactive “Add a Cushion” Sandbox:** Shift `0%–40%` into `SHY`, `IEF`, or `GLD` via `POST /api/cushion-sim` (real `Ledoit–Wolf` covariance & historical drawdowns).
   - **Power Tools One Keystroke Away:** **`Ctrl+K` / `⌘K` Command Palette**, inline **`Break This Mix`** stress presets, direct **CSV upload** (`ticker,weight` or `date,return`), 1-click **Mix Studio archetypes** (*Big Tech*, *India Leaders*, *Gold & Treasury*), local **Saved Mixes** with side-by-side comparison, and 1-click **Print / PDF Risk Report Card**.
2. **Offline-First & Institutional Rigor:**
   - **22 core ETFs (`2007-04-11` → `2026-12-30`, `4,963` trading days)** + `^VIX` + `^TNX` + optional `BTC-USD`, cached offline with SHA-256 verification.
   - **100% self-hosted typography** (`Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono` bundled locally via `@fontsource/*` — zero external CDN fetches).
   - **Optional live stock lookup** (`AAPL`, `NVDA`, `HDFCBANK.NS`, `TCS.NS`, `RELIANCE.NS`) via `yfinance` when online.
   - **Code-split & fast:** `MethodologyView` lazy-loads on demand; `echarts`, `react`, and `icons` ship in isolated vendor chunks; backend report JSON uses `mtime_ns`-keyed in-memory caching for `<1ms` repeat reads.

---

## 30-Second Quickstart

### Option 1 — Local Python (Recommended, no Node.js required)
```bash
git clone <your-repo-url>
cd taillens
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt
python run.py
```
Open **http://127.0.0.1:8000** in your browser. (`./start.ps1` / `./start.sh` also supported; override port via `PORT=8080`, disable browser auto-open via `TAILLENS_NO_BROWSER=1`.)

### Option 2 — Docker
```bash
docker build -t taillens .
docker run --rm -p 8000:8000 taillens
```

### Reproduce Every Number & Run Tests
```bash
python -m taillens.reproduce   # Regenerates reports/*, 4 figures, and docs/EVALUATION.md (~4.8 min)
pytest -v                      # 36 automated tests: FZ0, AgACI, LW-ENB, leakage, security & v5 APIs
```

---

## Verified Out-of-Sample Results (`2015–2026`)

Every number below is generated directly by `python -m taillens.reproduce` in [docs/EVALUATION.md](docs/EVALUATION.md). Zero manual edits.

### Locked Final Holdout (`2024–2026`, FRTB `97.5%` Expected Shortfall)
- **Kupiec POF + Christoffersen CC:** `HAR-ML + AgACI` passed **`7 / 7`** portfolios on **both** tests (vs. `Normal` `4/7` Kupiec, `EWMA` `5/7`, `GARCH-t` `6/7`).
- **Lowest Pinball Loss:** **`#1`** across **`5 / 7`** portfolios (`Classic 60/40`: `4.77 bps`, `Banking & Bonds`: `3.96 bps`, `AI & Tech Heavy`: `12.19 bps`, `Corporate Credit Mix`: `1.95 bps`, `Equal-Weight`: `4.51 bps`).
- **Best Joint `FZ0` Loss (most negative):** **`#1`** on **`3 / 7`** (`Banking & Bonds`: `-4.2100`, `Corporate Credit Mix`: `-4.8932`, `Equal-Weight`: `-4.0168`).
- **Tail Severity Calibration (`ES Ratio`):** **`0.94–1.09`** (`1.00` on Balanced All-Weather, `1.04` on AI & Tech Heavy, `1.05` on Banking & Bonds — vs. `1.12–1.25` for `Normal` / `EWMA`).

### Full 12-Year OOS (`2015–2026`, `3,016` trading days)
- **vs. Asymmetric `GJR-GARCH(1,1)-t`:** `HAR-ML + AgACI` **statistically tied `GJR-GARCH-t` on all `7 / 7` portfolios** under Newey–West HAC Diebold–Mariano `FZ0` tests (zero DM losses; stronger point estimate on `AI & Tech Heavy` and `Equal-Weight`).
- **Stress Regime (`^VIX ≥ 25`, target `2.50%`):** Cut breach rates from `6.98%–8.73%` (`Normal`) down to **`2.00%–4.24%`**.
- **Legacy `99%` VaR Basel Red Zone:** **`0.0%`** across all **`7 / 7`** portfolios for `HAR-ML + AgACI` (vs. `6.9%–32.6%` for `Normal`).
- **Honest `v3 → v4` Ablation:** Parameter-free `AgACI` beat fixed-γ `ACI` on `FZ0` joint loss in **`12 / 14`** `(portfolio, alpha)` pairs (**`7 / 7`** at FRTB `97.5%`), while fixed-γ `ACI` achieved higher Kupiec pass counts (`6/7` vs. `2/7` at `97.5%`; `7/7` vs. `2/7` at `99%`). Both are reported transparently.

### Institutional Diversification (`Ledoit–Wolf` + Meucci `ENB` & FRTB Liquidity)
| Portfolio | Holdings | Sample ENB | **LW ENB** | PRIIPs (`1–7`) | FRTB Exit Window |
|---|---:|---:|---:|---:|---:|
| AI & Tech Heavy | 4 | 1.01 | **1.01** | `7 / 7` | `17d` (`SMH` `20d`) |
| Equal-Weight Multi-Asset | 11 | 1.26 | **1.28** | `3 / 7` | `19d` (`HYG` `60d`) |
| Classic 60/40 | 2 | 1.38 | **1.43** | `3 / 7` | `10d` |
| Balanced All-Weather | 7 | 2.98 | **3.06** | `3 / 7` | `12d` (`DBC` `40d`) |
| Corporate Credit Mix | 5 | 2.14 | **2.15** | `2 / 7` | `36d` (`HYG` `60d`) |

![FRTB 97.5% Expected Shortfall — Joint FZ0 Loss](reports/figures/fig4_fz0_comparison.png)

![Classic 60/40 Out-of-Sample FRTB 97.5% VaR & ES Backtest](reports/figures/fig1_60_40_var975_backtest.png)

![Synthetic Truth Lab Tracking Error](reports/figures/fig3_synthetic_mae.png)

---

## Brand & Logo Mark

<p align="left">
  <img src="frontend/public/favicon.svg" alt="TailLens Mark" width="56" height="56" align="left" hspace="12" />
  The <strong>TailLens</strong> mark frames a magnifying lens directly over the <em>left tail</em> of a return distribution — shifting from calm emerald in the body to warning amber and coral at the extreme edge — paired with <code>Instrument Serif</code> editorial display typography.
</p>
<br clear="left" />

---

## Architecture & Repository Layout

```text
taillens/
├── .github/workflows/ci.yml   # Clean Ubuntu CI: pytest + TypeScript/Vite build
├── configs/eval_config.yaml   # Frozen splits, 22 ETFs, FRTB liquidity horizons & seeds
├── data/                      # SHA-256-verified offline CSVs + manifest.json
├── docs/                      # Project description, auto-generated EVALUATION.md, risks, attribution, screenshots
├── frontend/                  # React 19 + Vite + Tailwind v4 + ECharts + bundled @fontsource fonts
│   └── dist/                  # Prebuilt static bundle (served by FastAPI — no Node needed!)
├── protocol/                  # Pre-registered hypotheses & locked holdout protocol
├── reports/                   # JSON benchmarks, summary_table.csv, and 4 publication figures
├── src/taillens/              # Modular engine: baselines, models (LightGBM/AgACI), stats (FZ0),
│                              #   diversification (LW+ENB), personal, weather, exposure, recovery, api
├── tests/                     # 36 automated tests (leakage invariance, FZ0, AgACI, LW-ENB, security, API)
├── Dockerfile                 # Self-contained container build
└── run.py                     # Zero-config local launcher (supports HOST, PORT, TAILLENS_NO_BROWSER)
```

---

## Documentation & Submission Artifacts

- [Project Description](docs/PROJECT_DESCRIPTION.md) — Problem, intended users, data, methods & architecture
- [Evaluation Report](docs/EVALUATION.md) — Auto-generated tables across FRTB `97.5%` ES, `99%` VaR, `v3 → v4` ablation & 5 synthetic worlds
- [Limitations, Risks & Verification](docs/LIMITATIONS_AND_RISKS.md) — Mar 2020 `~6%` bond-ETF NAV discount, `2.5–3%` inflation flip, Aug 2024 yen carry unwind, user checklist
- [Attribution & AI Disclosure](docs/ATTRIBUTION.md) — Academic papers, FRTB/PRIIPs standards, behavioral finance sources, libraries & AI assistance disclosure
- [Pre-Registration Protocol](protocol/preregistration.md) — Frozen splits, targets, tests & falsifiable hypotheses

## License & Disclaimer

Code released under the **MIT License**. Market data is cached solely for non-commercial educational research — verify source terms before commercial redistribution. **TailLens never promises returns or provides personalized investment advice.**
