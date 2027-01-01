# Evaluation Results — TailLens v4

> **Auto-generated** from `python -m taillens.reproduce` on `2027-01-01T04:53:59.245062+00:00`.  
> Every number below is computed directly from the cached, SHA-256-verified dataset and frozen config (`configs/eval_config.yaml`). Zero manual edits.

## 1. Test Periods & Experimental Setup

- **Dataset range:** `2007-04-11` to `2026-12-30` (4963 trading days, 22 public broad/sector/bond ETFs + `^VIX` + `^TNX`)
- **Warm-up / initial training:** up to `2014-12-31`
- **Walk-forward validation slice:** `2015-01-01` to `2023-12-31`
- **Locked final holdout slice:** `2024-01-01` to `2026-12-30`
- **Confidence levels evaluated:** FRTB **`97.5%` ES** (`α = 0.025`, primary), Basel legacy **`99%` VaR** (`α = 0.01`), and `95%` (`α = 0.05`)
- **Models compared (7):** `normal_250`, `hs_250`, `ewma`, `garch_t`, `gjr_garch_t` (asymmetric leverage), `har_ml` (static ML ablation), and `har_ml_agaci` (parameter-free multi-expert AgACI)
- **RNG seed:** `20261231`
- **Key assumptions:** Daily close-to-close simple returns, constant-weight daily rebalancing, zero commissions/slippage/taxes/borrow costs.

## 2. Primary FRTB 97.5% ES Joint Backtest (`α = 0.025`, Full OOS 2015–2026)

Ideal breach rate is **2.50%**. **FZ0** is the strictly consistent zero-homogeneous joint `(VaR, ES)` loss of Patton, Ziegel & Chen (2019) — **lower (more negative) is better**. Acerbi `Z2` near `0.00` means ES matched tail losses (`< 0` = under-estimated severity).

### Classic 60/40 (`classic_60_40`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 113 (3.75%) | 0.000 ✗ | 0.000 ✗ | -3.6971 | 5.46 | 1.29 | -0.97 | GJR win (p=0.006) |
| Historical Sim (250d) | 92 (3.05%) | 0.061 ✓ | 0.000 ✗ | -3.8212 | 5.39 | 1.11 | -0.38 | GJR win (p=0.007) |
| EWMA (λ=0.94) | 100 (3.32%) | 0.006 ✗ | 0.004 ✗ | -3.9779 | 4.79 | 1.19 | -0.60 | GJR win (p=0.014) |
| GARCH(1,1)-t | 107 (3.55%) | 0.001 ✗ | 0.000 ✗ | -4.0530 | 4.59 | 1.05 | -0.52 | Tie (p=0.450) |
| GJR-GARCH(1,1)-t | 101 (3.35%) | 0.004 ✗ | 0.004 ✗ | -4.0645 | 4.54 | 1.07 | -0.46 | — |
| HAR-ML (Static) | 74 (2.45%) | 0.870 ✓ | 0.039 ✗ | -4.0245 | 4.83 | 1.09 | -0.06 | Tie (p=0.536) |
| HAR-ML + AgACI | 98 (3.25%) | 0.012 ✗ | 0.001 ✗ | -4.0565 | 4.65 | 1.00 | -0.30 | Tie (p=0.821) |

### Banking & Bonds (`banking_bonds`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 102 (3.38%) | 0.003 ✗ | 0.000 ✗ | -3.7943 | 5.37 | 1.32 | -0.77 | GJR win (p=0.007) |
| Historical Sim (250d) | 91 (3.02%) | 0.078 ✓ | 0.000 ✗ | -3.8868 | 5.41 | 1.13 | -0.36 | GJR win (p=0.002) |
| EWMA (λ=0.94) | 106 (3.52%) | 0.001 ✗ | 0.000 ✗ | -4.0099 | 4.67 | 1.17 | -0.66 | GJR win (p=0.000) |
| GARCH(1,1)-t | 95 (3.15%) | 0.028 ✗ | 0.025 ✗ | -4.1194 | 4.35 | 1.03 | -0.31 | GJR win (p=0.012) |
| GJR-GARCH(1,1)-t | 89 (2.95%) | 0.123 ✓ | 0.122 ✓ | -4.1651 | 4.16 | 1.01 | -0.22 | — |
| HAR-ML (Static) | 88 (2.92%) | 0.152 ✓ | 0.000 ✗ | -4.0449 | 4.95 | 1.10 | -0.25 | Tie (p=0.095) |
| HAR-ML + AgACI | 101 (3.35%) | 0.004 ✗ | 0.004 ✗ | -4.1206 | 4.57 | 0.97 | -0.31 | Tie (p=0.154) |

### AI & Tech Heavy (`ai_tech_heavy`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 132 (4.38%) | 0.000 ✗ | 0.000 ✗ | -2.9989 | 11.46 | 1.21 | -1.14 | GJR win (p=0.007) |
| Historical Sim (250d) | 107 (3.55%) | 0.001 ✗ | 0.000 ✗ | -3.1253 | 11.14 | 1.07 | -0.53 | Tie (p=0.068) |
| EWMA (λ=0.94) | 115 (3.81%) | 0.000 ✗ | 0.000 ✗ | -3.1846 | 10.28 | 1.16 | -0.80 | Tie (p=0.052) |
| GARCH(1,1)-t | 119 (3.95%) | 0.000 ✗ | 0.000 ✗ | -3.2405 | 10.01 | 1.01 | -0.65 | Tie (p=0.512) |
| GJR-GARCH(1,1)-t | 107 (3.55%) | 0.001 ✗ | 0.002 ✗ | -3.2568 | 9.77 | 1.03 | -0.54 | — |
| HAR-ML (Static) | 74 (2.45%) | 0.870 ✓ | 0.701 ✓ | -3.2659 | 10.18 | 1.04 | -0.04 | Tie (p=0.871) |
| HAR-ML + AgACI | 89 (2.95%) | 0.123 ✓ | 0.279 ✓ | -3.2646 | 10.07 | 1.02 | -0.23 | Tie (p=0.834) |

### Growth Starter (`student_tech`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 126 (4.18%) | 0.000 ✗ | 0.000 ✗ | -3.1724 | 9.38 | 1.27 | -1.13 | GJR win (p=0.007) |
| Historical Sim (250d) | 104 (3.45%) | 0.002 ✗ | 0.000 ✗ | -3.3187 | 9.12 | 1.09 | -0.53 | GJR win (p=0.031) |
| EWMA (λ=0.94) | 107 (3.55%) | 0.001 ✗ | 0.002 ✗ | -3.3970 | 8.20 | 1.20 | -0.76 | GJR win (p=0.026) |
| GARCH(1,1)-t | 113 (3.75%) | 0.000 ✗ | 0.000 ✗ | -3.4883 | 7.82 | 1.03 | -0.59 | Tie (p=0.467) |
| GJR-GARCH(1,1)-t | 102 (3.38%) | 0.003 ✗ | 0.012 ✗ | -3.5119 | 7.52 | 1.04 | -0.49 | — |
| HAR-ML (Static) | 79 (2.62%) | 0.677 ✓ | 0.186 ✓ | -3.4926 | 8.28 | 1.07 | -0.12 | Tie (p=0.783) |
| HAR-ML + AgACI | 95 (3.15%) | 0.028 ✗ | 0.076 ✓ | -3.4937 | 8.16 | 1.02 | -0.30 | Tie (p=0.707) |

### Balanced All-Weather (`all_weather`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 103 (3.42%) | 0.002 ✗ | 0.000 ✗ | -4.2363 | 3.36 | 1.26 | -0.74 | GJR win (p=0.044) |
| Historical Sim (250d) | 91 (3.02%) | 0.078 ✓ | 0.000 ✗ | -4.3293 | 3.30 | 1.06 | -0.34 | Tie (p=0.104) |
| EWMA (λ=0.94) | 95 (3.15%) | 0.028 ✗ | 0.011 ✗ | -4.4227 | 3.11 | 1.18 | -0.50 | Tie (p=0.201) |
| GARCH(1,1)-t | 103 (3.42%) | 0.002 ✗ | 0.000 ✗ | -4.4407 | 3.08 | 1.07 | -0.46 | Tie (p=0.207) |
| GJR-GARCH(1,1)-t | 101 (3.35%) | 0.004 ✗ | 0.002 ✗ | -4.4535 | 3.06 | 1.08 | -0.45 | — |
| HAR-ML (Static) | 82 (2.72%) | 0.448 ✓ | 0.006 ✗ | -4.3989 | 3.20 | 1.02 | -0.12 | Tie (p=0.360) |
| HAR-ML + AgACI | 93 (3.08%) | 0.048 ✗ | 0.014 ✗ | -4.4380 | 3.11 | 0.96 | -0.20 | Tie (p=0.607) |

### Corporate Credit Mix (`high_yield_income`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 106 (3.52%) | 0.001 ✗ | 0.000 ✗ | -4.4907 | 2.67 | 1.32 | -0.82 | GJR win (p=0.015) |
| Historical Sim (250d) | 89 (2.95%) | 0.123 ✓ | 0.000 ✗ | -4.5909 | 2.67 | 1.15 | -0.36 | GJR win (p=0.014) |
| EWMA (λ=0.94) | 99 (3.28%) | 0.009 ✗ | 0.002 ✗ | -4.7932 | 2.26 | 1.16 | -0.51 | GJR win (p=0.044) |
| GARCH(1,1)-t | 102 (3.38%) | 0.003 ✗ | 0.006 ✗ | -4.8295 | 2.18 | 1.02 | -0.40 | GJR win (p=0.005) |
| GJR-GARCH(1,1)-t | 88 (2.92%) | 0.152 ✓ | 0.346 ✓ | -4.8558 | 2.14 | 1.07 | -0.25 | — |
| HAR-ML (Static) | 78 (2.59%) | 0.763 ✓ | 0.060 ✓ | -4.7612 | 2.40 | 1.03 | -0.07 | Tie (p=0.210) |
| HAR-ML + AgACI | 91 (3.02%) | 0.078 ✓ | 0.095 ✓ | -4.8123 | 2.28 | 0.96 | -0.15 | Tie (p=0.217) |

### Equal-Weight Multi-Asset (`equal_weight_11`, 3016 days)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio | Acerbi Z2 | FZ0 DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 110 (3.65%) | 0.000 ✗ | 0.000 ✗ | -3.8429 | 4.87 | 1.30 | -0.90 | GJR win (p=0.040) |
| Historical Sim (250d) | 98 (3.25%) | 0.012 ✗ | 0.001 ✗ | -3.9712 | 4.79 | 1.08 | -0.43 | Tie (p=0.095) |
| EWMA (λ=0.94) | 101 (3.35%) | 0.004 ✗ | 0.007 ✗ | -4.0639 | 4.37 | 1.20 | -0.63 | Tie (p=0.159) |
| GARCH(1,1)-t | 97 (3.22%) | 0.016 ✗ | 0.032 ✗ | -4.1156 | 4.23 | 1.08 | -0.41 | Tie (p=0.935) |
| GJR-GARCH(1,1)-t | 102 (3.38%) | 0.003 ✗ | 0.012 ✗ | -4.1174 | 4.18 | 1.09 | -0.49 | — |
| HAR-ML (Static) | 85 (2.82%) | 0.272 ✓ | 0.172 ✓ | -4.1072 | 4.44 | 1.04 | -0.18 | Tie (p=0.881) |
| HAR-ML + AgACI | 93 (3.08%) | 0.048 ✗ | 0.014 ✗ | -4.1398 | 4.32 | 0.98 | -0.22 | Tie (p=0.593) |

## 3. Legacy Basel 99% VaR Backtest (`α = 0.01`, Full OOS 2015–2026)

Ideal breach rate is **1.00%**. Includes rolling 250-day Basel Traffic Light Red-Zone percentage (`≥10` breaches in 250 days).

### Classic 60/40 (`classic_60_40`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 69 (2.29%) | 0.000 ✗ | 0.000 ✗ | 3.15 | -3.0991 | 25.1% | GJR win (p=0.024) |
| Historical Sim (250d) | 42 (1.39%) | 0.041 ✗ | 0.000 ✗ | 3.01 | -3.4606 | 5.4% | GJR win (p=0.013) |
| EWMA (λ=0.94) | 65 (2.15%) | 0.000 ✗ | 0.000 ✗ | 2.54 | -3.5893 | 1.7% | GJR win (p=0.017) |
| GARCH(1,1)-t | 50 (1.66%) | 0.001 ✗ | 0.000 ✗ | 2.28 | -3.8008 | 2.0% | Tie (p=0.573) |
| GJR-GARCH(1,1)-t | 53 (1.76%) | 0.000 ✗ | 0.000 ✗ | 2.26 | -3.8093 | 2.0% | — |
| HAR-ML (Static) | 36 (1.19%) | 0.300 ✓ | 0.002 ✗ | 2.63 | -3.7132 | 3.4% | Tie (p=0.204) |
| HAR-ML + AgACI | 40 (1.33%) | 0.086 ✓ | 0.013 ✗ | 2.41 | -3.7702 | 0.0% | Tie (p=0.237) |

### Banking & Bonds (`banking_bonds`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 60 (1.99%) | 0.000 ✗ | 0.000 ✗ | 3.15 | -3.2223 | 12.1% | GJR win (p=0.026) |
| Historical Sim (250d) | 47 (1.56%) | 0.004 ✗ | 0.000 ✗ | 3.01 | -3.5600 | 5.6% | GJR win (p=0.014) |
| EWMA (λ=0.94) | 65 (2.15%) | 0.000 ✗ | 0.000 ✗ | 2.46 | -3.6404 | 6.9% | GJR win (p=0.004) |
| GARCH(1,1)-t | 45 (1.49%) | 0.011 ✗ | 0.001 ✗ | 2.15 | -3.8980 | 0.0% | Tie (p=0.066) |
| GJR-GARCH(1,1)-t | 42 (1.39%) | 0.041 ✗ | 0.009 ✗ | 2.07 | -3.9372 | 0.0% | — |
| HAR-ML (Static) | 45 (1.49%) | 0.011 ✗ | 0.000 ✗ | 2.82 | -3.7502 | 3.3% | Tie (p=0.058) |
| HAR-ML + AgACI | 46 (1.52%) | 0.007 ✗ | 0.001 ✗ | 2.31 | -3.9080 | 0.0% | Tie (p=0.153) |

### AI & Tech Heavy (`ai_tech_heavy`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 91 (3.02%) | 0.000 ✗ | 0.000 ✗ | 6.28 | -2.5252 | 32.6% | GJR win (p=0.019) |
| Historical Sim (250d) | 52 (1.72%) | 0.000 ✗ | 0.000 ✗ | 5.73 | -2.8574 | 6.0% | Tie (p=0.084) |
| EWMA (λ=0.94) | 67 (2.22%) | 0.000 ✗ | 0.000 ✗ | 5.37 | -2.7961 | 6.3% | GJR win (p=0.017) |
| GARCH(1,1)-t | 53 (1.76%) | 0.000 ✗ | 0.000 ✗ | 5.00 | -2.9969 | 0.0% | Tie (p=0.193) |
| GJR-GARCH(1,1)-t | 52 (1.72%) | 0.000 ✗ | 0.001 ✗ | 4.87 | -2.9800 | 0.0% | — |
| HAR-ML (Static) | 35 (1.16%) | 0.388 ✓ | 0.457 ✓ | 5.16 | -3.0076 | 0.0% | Tie (p=0.481) |
| HAR-ML + AgACI | 44 (1.46%) | 0.018 ✗ | 0.031 ✗ | 5.25 | -2.9698 | 0.0% | Tie (p=0.205) |

### Growth Starter (`student_tech`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 83 (2.75%) | 0.000 ✗ | 0.000 ✗ | 5.33 | -2.6234 | 31.3% | GJR win (p=0.020) |
| Historical Sim (250d) | 52 (1.72%) | 0.000 ✗ | 0.000 ✗ | 4.91 | -2.9824 | 5.5% | GJR win (p=0.039) |
| EWMA (λ=0.94) | 69 (2.29%) | 0.000 ✗ | 0.000 ✗ | 4.42 | -2.9453 | 8.2% | GJR win (p=0.013) |
| GARCH(1,1)-t | 53 (1.76%) | 0.000 ✗ | 0.000 ✗ | 3.98 | -3.2130 | 0.0% | Tie (p=0.136) |
| GJR-GARCH(1,1)-t | 49 (1.62%) | 0.002 ✗ | 0.004 ✗ | 3.84 | -3.2079 | 0.0% | — |
| HAR-ML (Static) | 38 (1.26%) | 0.168 ✓ | 0.095 ✓ | 4.27 | -3.2333 | 0.0% | Tie (p=0.309) |
| HAR-ML + AgACI | 43 (1.43%) | 0.027 ✗ | 0.079 ✓ | 4.17 | -3.2430 | 0.0% | Tie (p=0.258) |

### Balanced All-Weather (`all_weather`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 62 (2.06%) | 0.000 ✗ | 0.000 ✗ | 1.88 | -3.7352 | 6.9% | Tie (p=0.075) |
| Historical Sim (250d) | 40 (1.33%) | 0.086 ✓ | 0.013 ✗ | 1.82 | -3.9714 | 0.0% | Tie (p=0.050) |
| EWMA (λ=0.94) | 59 (1.96%) | 0.000 ✗ | 0.000 ✗ | 1.62 | -4.0877 | 5.9% | Tie (p=0.068) |
| GARCH(1,1)-t | 51 (1.69%) | 0.001 ✗ | 0.000 ✗ | 1.55 | -4.1821 | 4.0% | Tie (p=0.068) |
| GJR-GARCH(1,1)-t | 52 (1.72%) | 0.000 ✗ | 0.000 ✗ | 1.52 | -4.2031 | 1.7% | — |
| HAR-ML (Static) | 33 (1.09%) | 0.609 ✓ | 0.135 ✓ | 1.76 | -4.0820 | 0.0% | Tie (p=0.145) |
| HAR-ML + AgACI | 44 (1.46%) | 0.018 ✗ | 0.005 ✗ | 1.64 | -4.1584 | 0.0% | GJR win (p=0.024) |

### Corporate Credit Mix (`high_yield_income`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 63 (2.09%) | 0.000 ✗ | 0.000 ✗ | 1.54 | -3.9370 | 13.3% | GJR win (p=0.044) |
| Historical Sim (250d) | 46 (1.52%) | 0.007 ✗ | 0.001 ✗ | 1.44 | -4.2680 | 7.7% | GJR win (p=0.030) |
| EWMA (λ=0.94) | 62 (2.06%) | 0.000 ✗ | 0.000 ✗ | 1.16 | -4.4963 | 1.4% | Tie (p=0.140) |
| GARCH(1,1)-t | 48 (1.59%) | 0.003 ✗ | 0.005 ✗ | 1.09 | -4.6003 | 0.0% | GJR win (p=0.010) |
| GJR-GARCH(1,1)-t | 50 (1.66%) | 0.001 ✗ | 0.004 ✗ | 1.05 | -4.6347 | 0.0% | — |
| HAR-ML (Static) | 28 (0.93%) | 0.689 ✓ | 0.080 ✓ | 1.39 | -4.4297 | 2.6% | Tie (p=0.075) |
| HAR-ML + AgACI | 40 (1.33%) | 0.086 ✓ | 0.194 ✓ | 1.15 | -4.5555 | 0.0% | GJR win (p=0.045) |

### Equal-Weight Multi-Asset (`equal_weight_11`)

| Model | Breaches (%) | Kupiec p | Christ. CC p | Pinball (bps) | Mean FZ0 | Basel Red % | DM vs GJR-GARCH-t |
|---|---:|---:|---:|---:|---:|---:|---|
| Normal (250d) | 71 (2.35%) | 0.000 ✗ | 0.000 ✗ | 2.79 | -3.2946 | 19.6% | Tie (p=0.083) |
| Historical Sim (250d) | 44 (1.46%) | 0.018 ✗ | 0.000 ✗ | 2.67 | -3.6168 | 0.0% | Tie (p=0.070) |
| EWMA (λ=0.94) | 62 (2.06%) | 0.000 ✗ | 0.000 ✗ | 2.35 | -3.6589 | 8.7% | Tie (p=0.054) |
| GARCH(1,1)-t | 52 (1.72%) | 0.000 ✗ | 0.000 ✗ | 2.18 | -3.8270 | 0.0% | Tie (p=0.181) |
| GJR-GARCH(1,1)-t | 53 (1.76%) | 0.000 ✗ | 0.000 ✗ | 2.14 | -3.8328 | 0.0% | — |
| HAR-ML (Static) | 37 (1.23%) | 0.227 ✓ | 0.002 ✗ | 2.44 | -3.8067 | 0.0% | Tie (p=0.300) |
| HAR-ML + AgACI | 43 (1.43%) | 0.027 ✗ | 0.079 ✓ | 2.22 | -3.8726 | 0.0% | Tie (p=0.484) |

## 4. Locked Final Holdout Slice (2024–2026, FRTB 97.5% ES)

| Portfolio | Model | Breaches (%) | Kupiec p | Christ. CC p | Mean FZ0 | Pinball (bps) | ES Ratio |
|---|---|---:|---:|---:|---:|---:|---:|
| Classic 60/40 | Normal (250d) | 26 (3.46%) | 0.112 ✓ | 0.280 ✓ | -3.8544 | 5.15 | 1.16 |
| Classic 60/40 | EWMA (λ=0.94) | 25 (3.32%) | 0.168 ✓ | 0.380 ✓ | -3.9042 | 4.86 | 1.19 |
| Classic 60/40 | GARCH(1,1)-t | 21 (2.79%) | 0.614 ✓ | 0.775 ✓ | -3.9557 | 4.82 | 1.12 |
| Classic 60/40 | GJR-GARCH(1,1)-t | 20 (2.66%) | 0.781 ✓ | 0.808 ✓ | -3.9632 | 4.85 | 1.14 |
| Classic 60/40 | HAR-ML + AgACI | 22 (2.92%) | 0.467 ✓ | 0.701 ✓ | -3.9594 | 4.77 | 1.09 |
| Banking & Bonds | Normal (250d) | 20 (2.66%) | 0.781 ✓ | 0.808 ✓ | -4.1194 | 4.01 | 1.22 |
| Banking & Bonds | EWMA (λ=0.94) | 21 (2.79%) | 0.614 ✓ | 0.775 ✓ | -4.1507 | 4.02 | 1.24 |
| Banking & Bonds | GARCH(1,1)-t | 18 (2.39%) | 0.851 ✓ | 0.735 ✓ | -4.1632 | 4.04 | 1.14 |
| Banking & Bonds | GJR-GARCH(1,1)-t | 19 (2.53%) | 0.963 ✓ | 0.795 ✓ | -4.1700 | 4.03 | 1.13 |
| Banking & Bonds | HAR-ML + AgACI | 22 (2.92%) | 0.467 ✓ | 0.701 ✓ | -4.2100 | 3.96 | 1.05 |
| AI & Tech Heavy | Normal (250d) | 38 (5.05%) | 0.000 ✗ | 0.000 ✗ | -2.8267 | 13.41 | 1.19 |
| AI & Tech Heavy | EWMA (λ=0.94) | 30 (3.99%) | 0.016 ✗ | 0.054 ✓ | -2.9356 | 12.90 | 1.20 |
| AI & Tech Heavy | GARCH(1,1)-t | 31 (4.12%) | 0.009 ✗ | 0.032 ✗ | -2.9589 | 12.89 | 1.11 |
| AI & Tech Heavy | GJR-GARCH(1,1)-t | 25 (3.32%) | 0.168 ✓ | 0.377 ✓ | -3.0254 | 12.25 | 1.12 |
| AI & Tech Heavy | HAR-ML + AgACI | 23 (3.06%) | 0.343 ✓ | 0.318 ✓ | -3.0165 | 12.19 | 1.04 |
| Growth Starter | Normal (250d) | 33 (4.39%) | 0.003 ✗ | 0.005 ✗ | -3.2250 | 8.95 | 1.25 |
| Growth Starter | EWMA (λ=0.94) | 33 (4.39%) | 0.003 ✗ | 0.010 ✗ | -3.3126 | 8.48 | 1.18 |
| Growth Starter | GARCH(1,1)-t | 27 (3.59%) | 0.072 ✓ | 0.198 ✓ | -3.3699 | 8.35 | 1.15 |
| Growth Starter | GJR-GARCH(1,1)-t | 23 (3.06%) | 0.343 ✓ | 0.601 ✓ | -3.4437 | 7.89 | 1.14 |
| Growth Starter | HAR-ML + AgACI | 26 (3.46%) | 0.112 ✓ | 0.279 ✓ | -3.3771 | 8.34 | 1.08 |
| Balanced All-Weather | Normal (250d) | 25 (3.32%) | 0.168 ✓ | 0.059 ✓ | -4.2803 | 3.39 | 1.16 |
| Balanced All-Weather | EWMA (λ=0.94) | 23 (3.06%) | 0.343 ✓ | 0.601 ✓ | -4.3361 | 3.24 | 1.18 |
| Balanced All-Weather | GARCH(1,1)-t | 22 (2.92%) | 0.467 ✓ | 0.283 ✓ | -4.3583 | 3.23 | 1.05 |
| Balanced All-Weather | GJR-GARCH(1,1)-t | 21 (2.79%) | 0.614 ✓ | 0.775 ✓ | -4.3544 | 3.25 | 1.09 |
| Balanced All-Weather | HAR-ML + AgACI | 24 (3.19%) | 0.244 ✓ | 0.490 ✓ | -4.3075 | 3.36 | 1.00 |
| Corporate Credit Mix | Normal (250d) | 21 (2.79%) | 0.614 ✓ | 0.282 ✓ | -4.7924 | 2.08 | 1.12 |
| Corporate Credit Mix | EWMA (λ=0.94) | 21 (2.79%) | 0.614 ✓ | 0.775 ✓ | -4.8117 | 2.01 | 1.16 |
| Corporate Credit Mix | GARCH(1,1)-t | 22 (2.92%) | 0.467 ✓ | 0.701 ✓ | -4.8039 | 2.05 | 1.06 |
| Corporate Credit Mix | GJR-GARCH(1,1)-t | 23 (3.06%) | 0.343 ✓ | 0.601 ✓ | -4.7992 | 2.07 | 1.07 |
| Corporate Credit Mix | HAR-ML + AgACI | 24 (3.19%) | 0.244 ✓ | 0.490 ✓ | -4.8932 | 1.95 | 0.94 |
| Equal-Weight Multi-Asset | Normal (250d) | 30 (3.99%) | 0.016 ✗ | 0.043 ✗ | -3.9076 | 4.74 | 1.20 |
| Equal-Weight Multi-Asset | EWMA (λ=0.94) | 25 (3.32%) | 0.168 ✓ | 0.380 ✓ | -3.9340 | 4.65 | 1.24 |
| Equal-Weight Multi-Asset | GARCH(1,1)-t | 25 (3.32%) | 0.168 ✓ | 0.380 ✓ | -3.9676 | 4.67 | 1.14 |
| Equal-Weight Multi-Asset | GJR-GARCH(1,1)-t | 25 (3.32%) | 0.168 ✓ | 0.380 ✓ | -3.9884 | 4.59 | 1.13 |
| Equal-Weight Multi-Asset | HAR-ML + AgACI | 24 (3.19%) | 0.244 ✓ | 0.239 ✓ | -4.0168 | 4.51 | 1.05 |

## 5. Calibration Ablation: Fixed-γ ACI (v3) vs. Parameter-Free AgACI (v4)

| Portfolio | Alpha | ACI v3 Breach % | AgACI v4 Breach % | ACI v3 FZ0 | AgACI v4 FZ0 | ACI v3 Kupiec | AgACI v4 Kupiec |
|---|---:|---:|---:|---:|---:|---:|---:|
| Classic 60/40 | 0.025 | 2.85% | 3.25% | -4.0393 | -4.0565 | ✓ | ✗ |
| Classic 60/40 | 0.01 | 1.19% | 1.33% | -3.7695 | -3.7702 | ✓ | ✓ |
| Banking & Bonds | 0.025 | 3.08% | 3.35% | -4.1016 | -4.1206 | ✗ | ✗ |
| Banking & Bonds | 0.01 | 1.29% | 1.52% | -3.8961 | -3.9080 | ✓ | ✗ |
| AI & Tech Heavy | 0.025 | 2.85% | 2.95% | -3.2581 | -3.2646 | ✓ | ✓ |
| AI & Tech Heavy | 0.01 | 1.19% | 1.46% | -3.0019 | -2.9698 | ✓ | ✗ |
| Growth Starter | 0.025 | 2.95% | 3.15% | -3.4897 | -3.4937 | ✓ | ✗ |
| Growth Starter | 0.01 | 1.26% | 1.43% | -3.2540 | -3.2430 | ✓ | ✗ |
| Balanced All-Weather | 0.025 | 2.85% | 3.08% | -4.4239 | -4.4380 | ✓ | ✗ |
| Balanced All-Weather | 0.01 | 1.29% | 1.46% | -4.1336 | -4.1584 | ✓ | ✗ |
| Corporate Credit Mix | 0.025 | 2.98% | 3.02% | -4.7929 | -4.8123 | ✓ | ✓ |
| Corporate Credit Mix | 0.01 | 1.09% | 1.33% | -4.5314 | -4.5555 | ✓ | ✓ |
| Equal-Weight Multi-Asset | 0.025 | 2.92% | 3.08% | -4.1187 | -4.1398 | ✓ | ✗ |
| Equal-Weight Multi-Asset | 0.01 | 1.13% | 1.43% | -3.8292 | -3.8726 | ✓ | ✗ |

## 6. Stress Regime Slice (`^VIX >= 25`, FRTB 97.5% ES, target 2.50%)

| Portfolio | Normal % | HS % | EWMA % | GARCH-t % | GJR-GARCH-t % | HAR-ML+AgACI % |
|---|---:|---:|---:|---:|---:|---:|
| Classic 60/40 | 8.73% | 6.73% | 4.99% | 4.99% | 4.99% | 3.99% |
| Banking & Bonds | 6.98% | 6.98% | 4.74% | 4.24% | 3.49% | 4.24% |
| AI & Tech Heavy | 8.48% | 7.48% | 3.74% | 4.24% | 2.74% | 2.00% |
| Growth Starter | 7.73% | 6.73% | 5.24% | 4.74% | 3.24% | 2.74% |
| Balanced All-Weather | 7.73% | 6.73% | 4.74% | 6.48% | 5.74% | 3.74% |
| Corporate Credit Mix | 8.23% | 7.23% | 5.49% | 5.49% | 4.24% | 4.24% |
| Equal-Weight Multi-Asset | 7.73% | 7.23% | 5.74% | 4.99% | 3.74% | 3.24% |

## 7. Institutional Diversification: Ledoit-Wolf vs. Sample ENB & Liquidity Horizon

Compares raw noisy sample-covariance Meucci (2009) Effective Number of Bets (`Sample ENB`) against Ledoit-Wolf shrinkage (`LW ENB`), plus PRIIPs `1–7` scale and indicative FRTB exit horizon.

| Portfolio | # Holdings | Sample ENB | LW ENB | Shrinkage | PRIIPs (1–7) | FRTB Liquidity (d) | Slowest Asset |
|---|---:|---:|---:|---:|---:|---:|---|
| Classic 60/40 | 2 | 1.38 | **1.43** | 0.154 | 3 / 7 | 10d | `SPY` (10d) |
| Banking & Bonds | 3 | 1.16 | **1.17** | 0.020 | 3 / 7 | 24d | `LQD` (40d) |
| AI & Tech Heavy | 4 | 1.01 | **1.01** | 0.026 | 7 / 7 | 17d | `SMH` (20d) |
| Growth Starter | 5 | 1.14 | **1.15** | 0.026 | 5 / 7 | 12d | `IWM` (20d) |
| Balanced All-Weather | 7 | 2.98 | **3.06** | 0.042 | 3 / 7 | 12d | `DBC` (40d) |
| Corporate Credit Mix | 5 | 2.14 | **2.15** | 0.016 | 2 / 7 | 36d | `HYG` (60d) |
| Equal-Weight Multi-Asset | 11 | 1.26 | **1.28** | 0.030 | 3 / 7 | 19d | `HYG` (60d) |

## 8. Synthetic Truth Lab (Seeded Known-Oracle Worlds, FRTB 97.5% ES)

### IID Gaussian (Control)
*Calm bell-curve daily returns with constant 1.0% daily volatility.*  
**Pre-registered hypothesis:** Sanity check: Parametric Normal VaR/ES should pass Kupiec, Christoffersen & FZ0 cleanly.

| Model | Breach % | Kupiec p | Christ. CC p | Mean FZ0 | MAE VaR (bps) | MAE ES (bps) | ES Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `oracle_true` | 2.67% | 0.616 ✓ | 0.840 ✓ | -3.7606 | 0.00 | 0.00 | 0.99 |
| `normal_250` | 2.71% | 0.527 ✓ | 0.511 ✓ | -3.7531 | 7.30 | 8.82 | 0.99 |
| `hs_250` | 2.98% | 0.159 ✓ | 0.293 ✓ | -3.7436 | 13.66 | 15.94 | 1.02 |
| `ewma` | 2.93% | 0.200 ✓ | 0.439 ✓ | -3.7351 | 20.65 | 24.63 | 1.00 |
| `garch_t` | 2.76% | 0.445 ✓ | 0.488 ✓ | -3.7589 | 6.09 | 7.67 | 0.97 |
| `gjr_garch_t` | 2.71% | 0.527 ✓ | 0.511 ✓ | -3.7619 | 6.47 | 8.06 | 0.98 |
| `har_ml` | 2.98% | 0.159 ✓ | 0.293 ✓ | -3.7552 | 14.10 | 15.57 | 1.00 |
| `har_ml_agaci` | 2.93% | 0.200 ✓ | 0.439 ✓ | -3.7265 | 20.63 | 20.05 | 1.01 |

### Fat-Tail Student-t (df=4)
*Same variance as a calm market, but extreme crashes occur far more often.*  
**Pre-registered hypothesis:** Normal VaR/ES under-estimates heavy tails; Student-t & AgACI adapt cleanly.

| Model | Breach % | Kupiec p | Christ. CC p | Mean FZ0 | MAE VaR (bps) | MAE ES (bps) | ES Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `oracle_true` | 1.87% | 0.044 ✗ | 0.128 ✓ | -3.4602 | 0.00 | 0.00 | 1.00 |
| `normal_250` | 2.31% | 0.561 ✓ | 0.829 ✓ | -3.4513 | 24.86 | 66.00 | 1.19 |
| `hs_250` | 2.93% | 0.200 ✓ | 0.439 ✓ | -3.4510 | 29.08 | 77.57 | 0.96 |
| `ewma` | 2.80% | 0.371 ✓ | 0.218 ✓ | -3.3934 | 39.25 | 82.68 | 1.20 |
| `garch_t` | 2.31% | 0.561 ✓ | 0.829 ✓ | -3.4563 | 14.57 | 27.48 | 0.97 |
| `gjr_garch_t` | 2.27% | 0.471 ✓ | 0.763 ✓ | -3.4480 | 14.30 | 27.78 | 0.98 |
| `har_ml` | 2.80% | 0.371 ✓ | 0.457 ✓ | -3.4199 | 27.01 | 61.66 | 0.96 |
| `har_ml_agaci` | 3.29% | 0.022 ✗ | 0.046 ✗ | -3.3838 | 44.72 | 73.36 | 0.91 |

### GARCH(1,1)-t Volatility Clustering
*Calm periods alternate with self-reinforcing storm regimes (real-market analog).*  
**Pre-registered hypothesis:** Static Historical Simulation & Normal lag storms and fail Christoffersen independence.

| Model | Breach % | Kupiec p | Christ. CC p | Mean FZ0 | MAE VaR (bps) | MAE ES (bps) | ES Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `oracle_true` | 2.40% | 0.760 ✓ | 0.918 ✓ | -3.8680 | 0.00 | 0.00 | 0.97 |
| `normal_250` | 3.16% | 0.056 ✓ | 0.141 ✓ | -3.5955 | 45.61 | 61.76 | 1.22 |
| `hs_250` | 2.89% | 0.249 ✓ | 0.380 ✓ | -3.6289 | 43.98 | 63.40 | 1.07 |
| `ewma` | 3.24% | 0.030 ✗ | 0.088 ✓ | -3.8094 | 16.53 | 43.41 | 1.13 |
| `garch_t` | 2.40% | 0.760 ✓ | 0.918 ✓ | -3.8535 | 11.07 | 20.13 | 0.97 |
| `gjr_garch_t` | 2.40% | 0.760 ✓ | 0.918 ✓ | -3.8497 | 12.09 | 21.26 | 0.97 |
| `har_ml` | 2.71% | 0.527 ✓ | 0.790 ✓ | -3.8208 | 20.30 | 31.49 | 1.02 |
| `har_ml_agaci` | 3.20% | 0.041 ✗ | 0.113 ✓ | -3.7867 | 28.67 | 35.82 | 1.00 |

### Correlation Flip (2022 Analog)
*Every 500 days, equity-bond correlation flips from -0.45 (hedge) to +0.65 (double hit).*  
**Pre-registered hypothesis:** Models relying on long calm lookbacks miss sudden loss of diversification.

| Model | Breach % | Kupiec p | Christ. CC p | Mean FZ0 | MAE VaR (bps) | MAE ES (bps) | ES Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `oracle_true` | 2.71% | 0.527 ✓ | 0.149 ✓ | -3.8532 | 0.00 | 0.00 | 1.00 |
| `normal_250` | 3.42% | 0.008 ✗ | 0.005 ✗ | -3.6525 | 37.21 | 43.87 | 1.06 |
| `hs_250` | 3.51% | 0.004 ✗ | 0.007 ✗ | -3.6298 | 42.88 | 50.77 | 1.03 |
| `ewma` | 3.02% | 0.124 ✓ | 0.037 ✗ | -3.8053 | 21.95 | 26.19 | 1.04 |
| `garch_t` | 3.07% | 0.096 ✓ | 0.028 ✗ | -3.7996 | 23.93 | 29.20 | 0.99 |
| `gjr_garch_t` | 3.42% | 0.008 ✗ | 0.015 ✗ | -3.7538 | 25.85 | 30.69 | 1.01 |
| `har_ml` | 2.80% | 0.371 ✓ | 0.545 ✓ | -3.8251 | 24.57 | 29.54 | 1.00 |
| `har_ml_agaci` | 2.89% | 0.249 ✓ | 0.074 ✓ | -3.7977 | 27.62 | 29.46 | 1.01 |

### Jump-Diffusion Flash Crash
*Calm Gaussian days punctuated by random unannounced -6% average gap crashes.*  
**Pre-registered hypothesis:** Honesty test: ALL backward-looking & ML models miss instantaneous jump magnitude.

| Model | Breach % | Kupiec p | Christ. CC p | Mean FZ0 | MAE VaR (bps) | MAE ES (bps) | ES Ratio |
|---|---:|---:|---:|---:|---:|---:|---:|
| `oracle_true` | 2.13% | 0.253 ✓ | 0.187 ✓ | -3.4679 | 0.00 | 0.00 | 0.97 |
| `normal_250` | 2.18% | 0.317 ✓ | 0.208 ✓ | -3.4077 | 18.56 | 102.40 | 1.43 |
| `hs_250` | 2.98% | 0.159 ✓ | 0.049 ✗ | -3.4239 | 13.82 | 83.93 | 1.04 |
| `ewma` | 2.93% | 0.200 ✓ | 0.334 ✓ | -3.2876 | 28.44 | 117.45 | 1.40 |
| `garch_t` | 2.09% | 0.199 ✓ | 0.161 ✓ | -3.4440 | 7.55 | 85.73 | 1.31 |
| `gjr_garch_t` | 2.22% | 0.390 ✓ | 0.222 ✓ | -3.4429 | 8.16 | 87.36 | 1.29 |
| `har_ml` | 2.71% | 0.527 ✓ | 0.154 ✓ | -3.4449 | 19.23 | 75.35 | 1.02 |
| `har_ml_agaci` | 2.84% | 0.306 ✓ | 0.093 ✓ | -3.3939 | 27.21 | 75.05 | 1.04 |

## 9. Generated Figures

- `reports/figures/fig1_60_40_var975_backtest.png` — Classic 60/40 FRTB 97.5% VaR & Expected Shortfall backtest.
- `reports/figures/fig2_pinball_comparison.png` — 99% VaR pinball loss across all 7 preset portfolios (7 models).
- `reports/figures/fig3_synthetic_mae.png` — Tracking error vs. exact oracle conditional 97.5% VaR across 5 worlds.
- `reports/figures/fig4_fz0_comparison.png` — FRTB 97.5% ES joint Fissler-Ziegel (`FZ0`) loss across all 7 portfolios.

## 10. Deviations & Documented Iteration Log (v1 → v4)

- **v1 → v2 Volatility-Target Refinement:** Switched LightGBM target from noisy single-day `log(r_t^2 + 1e-8)` to strictly causal 5-day realized variance `log(mean(r_{i..i+4}^2) + 1e-8)` with shallower trees (`max_depth=3, num_leaves=7, min_child_samples=80, reg_lambda=10.0`) and winsorized Duan smearing `[0.5, 4.0]`. Cut IID Gaussian control MAE from `65.9 → 27.0 bps`.
- **v2 → v3 Sector Expansion & Portfolio-Specific Beta Features:** Expanded from 11 → 22 ETFs and added strictly lagged portfolio beta to `SPY`, beta-scaled `^VIX`, idiosyncratic vol, and idio variance share (resolved the Banking-vs-AI divergence gap).
- **v3 → v4 Institutional Engine & Ruthless Simplicity:** Adopted **FRTB `97.5%` Expected Shortfall** (`α = 0.025`) alongside legacy `99%` VaR, **Fissler-Ziegel `FZ0` joint loss**, asymmetric **`GJR-GARCH(1,1)-t`**, parameter-free **`AgACI`** multi-expert calibration (Zaffran et al., ICML 2022), **`Ledoit-Wolf`** shrinkage + Meucci (2009) **`ENB`**, **FRTB Liquidity Horizons**, **August 2024 Yen Carry Unwind** shock replay, **Sleep-Line** & **Goal Horizon** behavioral math, and **plain-English asset alias search**. Fixed-γ ACI is preserved in `aci_ablation` above for transparent comparison.
- For the synthetic suite, `garch_t` and `gjr_garch_t` refit every 42 days and `har_ml` every 126 days to keep full reproducibility fast on a laptop CPU.

## 11. Reproducing These Exact Results

```bash
python -m taillens.reproduce
```
