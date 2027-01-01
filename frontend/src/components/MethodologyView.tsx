import { useState } from 'react'
import { ArrowLeft, Database, Layers, ShieldAlert } from 'lucide-react'
import type {
  AnalyzeResponse,
  CurrencyCode,
  MetaResponse,
  SyntheticResponse,
  ThemeMode,
  WeatherSummaryResponse,
} from '../types'
import { BacktestView } from './BacktestView'
import { FailuresView } from './FailuresView'
import { StressView } from './StressView'
import { SyntheticView } from './SyntheticView'

type MethodTab = 'benchmarks' | 'math' | 'blindspots' | 'synthetic' | 'stress'

export function MethodologyView({
  data,
  meta,
  weatherSummary,
  synthetic,
  portfolioId,
  customWeights,
  alpha,
  amount,
  currency,
  theme,
  onChangeAlpha,
  onBack,
}: {
  data: AnalyzeResponse | null
  meta: MetaResponse | null
  weatherSummary: WeatherSummaryResponse | null
  synthetic: SyntheticResponse | null
  portfolioId: string
  customWeights: Record<string, number> | null
  alpha: number
  amount: number
  currency: CurrencyCode
  theme: ThemeMode
  onChangeAlpha: (a: number) => void
  onBack: () => void
}) {
  const [tab, setTab] = useState<MethodTab>('benchmarks')
  const isFrtb = Math.abs(alpha - 0.025) < 0.004
  const sc = isFrtb ? weatherSummary?.trust_scorecard.frtb_975 : weatherSummary?.trust_scorecard.legacy_99

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to your mix
          </button>
          <h1 className="font-display text-3xl sm:text-4xl text-[var(--text-primary)] tracking-tight leading-none">
            Methodology &amp; <span className="italic">Benchmarks</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Every claim is backed by offline SHA-256-verified data, strictly causal walk-forward tests, and disclosed failure cases.
          </p>
        </div>

        {/* FRTB 97.5% ES vs Legacy 99% VaR toggle */}
        <div className="flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] p-1 border border-[var(--border-card)] text-xs">
          <button
            type="button"
            onClick={() => onChangeAlpha(0.025)}
            className={`px-3 py-1 rounded-full font-medium cursor-pointer transition whitespace-nowrap ${
              isFrtb ? 'bg-[var(--bg-surface)] text-[var(--brand)] font-semibold shadow-xs' : 'text-[var(--text-muted)]'
            }`}
          >
            FRTB 97.5% ES
          </button>
          <button
            type="button"
            onClick={() => onChangeAlpha(0.01)}
            className={`px-3 py-1 rounded-full font-medium cursor-pointer transition whitespace-nowrap ${
              !isFrtb ? 'bg-[var(--bg-surface)] text-[var(--brand)] font-semibold shadow-xs' : 'text-[var(--text-muted)]'
            }`}
          >
            Legacy 99% VaR
          </button>
        </div>
      </div>

      {/* Cross-portfolio scorecard strip */}
      {sc && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="card rounded-2xl p-4">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">HAR-ML + AgACI</div>
            <div className="font-display text-4xl leading-none text-[var(--brand)] mt-1.5">
              {sc.har_ml_agaci_kupiec_pass}/{sc.total}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Kupiec POF passed</div>
          </div>
          <div className="card rounded-2xl p-4">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">GJR-GARCH(1,1)-t</div>
            <div className="font-display text-4xl leading-none text-[var(--text-primary)] mt-1.5">
              {sc.gjr_kupiec_pass}/{sc.total}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Kupiec POF passed</div>
          </div>
          <div className="card rounded-2xl p-4">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">Normal (250d)</div>
            <div className="font-display text-4xl leading-none text-[var(--accent-coral)] mt-1.5">
              {sc.normal_kupiec_pass}/{sc.total}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Kupiec POF passed</div>
          </div>
          <div className="card rounded-2xl p-4">
            <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              {isFrtb ? 'Christoffersen CC' : 'Zero Basel Red'}
            </div>
            <div className="font-display text-4xl leading-none text-[var(--text-primary)] mt-1.5">
              {isFrtb ? sc.har_ml_agaci_cc_pass : sc.har_ml_agaci_zero_red}/{sc.total}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {isFrtb ? 'AgACI joint passes' : '0.0% rolling red-zone days'}
            </div>
          </div>
        </div>
      )}

      {/* Clean sub-tab bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-card)] pb-3">
        {[
          { id: 'benchmarks', label: 'Benchmarks' },
          { id: 'math', label: 'Diversification & Math' },
          { id: 'blindspots', label: 'Blind Spots' },
          { id: 'synthetic', label: 'Synthetic Lab' },
          { id: 'stress', label: 'Stress Lab' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as MethodTab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
              tab === t.id
                ? 'bg-[var(--text-primary)] text-[var(--bg-page)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'benchmarks' &&
        (data ? (
          <BacktestView data={data} theme={theme} />
        ) : (
          <div className="card rounded-3xl p-12 text-center text-sm text-[var(--text-muted)] animate-pulse">
            Loading 7-model walk-forward backtest…
          </div>
        ))}

      {tab === 'math' && (
        <div className="space-y-6">
          {/* Ledoit-Wolf vs Sample ENB across all 7 preset portfolios */}
          <section className="card rounded-2xl p-5 sm:p-6">
            <div className="flex items-start gap-2.5 mb-4">
              <Layers className="w-4 h-4 text-[var(--brand)] mt-0.5 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Ledoit-Wolf Shrinkage vs. Sample Covariance — Effective Number of Bets
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Meucci (2009) Shannon entropy of orthogonal PCA risk contributions. Shrinking noisy correlations exposes overlapping bets honestly.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border-card)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4">Preset Mix</th>
                    <th className="py-2.5 px-3 text-right">Holdings</th>
                    <th className="py-2.5 px-3 text-right">Sample ENB</th>
                    <th className="py-2.5 px-3 text-right">Ledoit-Wolf ENB</th>
                    <th className="py-2.5 px-3 text-right">Shrinkage δ</th>
                    <th className="py-2.5 px-3 text-right">PRIIPs (1–7)</th>
                    <th className="py-2.5 pl-3 text-right">FRTB Exit Window</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-card)]">
                  {Object.values(weatherSummary?.cards ?? {}).map((c) => {
                    const d = c.diversification
                    if (!d?.available) return null
                    return (
                      <tr key={c.portfolio_id}>
                        <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">{c.label}</td>
                        <td className="py-2.5 px-3 text-right">{d.n_holdings}</td>
                        <td className="py-2.5 px-3 text-right text-[var(--text-muted)]">{d.sample_enb?.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[var(--brand)]">{d.lw_enb?.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{d.lw_shrinkage?.toFixed(3)}</td>
                        <td className="py-2.5 px-3 text-right">{d.priips_scale} / 7</td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          {d.liquidity ? `${Math.round(d.liquidity.weighted_days)}d (${d.liquidity.slowest_ticker} ${d.liquidity.slowest_days}d)` : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Method notes & SHA-256 provenance */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <ShieldAlert className="w-4 h-4 text-[var(--accent-violet)]" />
                Model Architecture (v4 Engine)
              </div>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
                <li><b>Stage 1 — Volatility Scale:</b> Regularized LightGBM trained strictly causally on 5-day realized log variance (<code className="font-mono text-[11px]">i + 5 ≤ t</code>) using HAR lags, downside semi-vol, leverage, <code className="font-mono text-[11px]">^VIX</code>, <code className="font-mono text-[11px]">^TNX</code>, portfolio beta to <code className="font-mono text-[11px]">SPY</code>, and idiosyncratic volatility share. Unbiased via winsorized Duan smearing.</li>
                <li><b>Stage 2 — Tail Calibration:</b> Parameter-free multi-expert <b>AgACI</b> (Zaffran et al., ICML 2022) blends 5 online ACI experts by exponentially weighted pinball loss — zero hand-tuned step size γ.</li>
                <li><b>Joint Scoring:</b> Exact zero-homogeneous Fissler-Ziegel <b>FZ0</b> loss (Patton, Ziegel &amp; Chen, 2019) + Newey-West HAC Diebold-Mariano tests, Kupiec POF, Christoffersen CC, and Acerbi-Szekely Z2.</li>
                <li><b>Asymmetric Benchmark:</b> Rolling monthly-refit <b>GJR-GARCH(1,1)-t</b> (Glosten, Jagannathan &amp; Runkle, 1993) captures downside leverage effects with fat Student-t tails.</li>
              </ul>
            </div>

            <div className="card rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Database className="w-4 h-4 text-[var(--accent-blue)]" />
                Offline Dataset &amp; SHA-256 Provenance
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Range: <b>{meta?.manifest.date_range.start}</b> → <b>{meta?.manifest.date_range.end}</b> ({meta?.manifest.date_range.trading_days.toLocaleString()} trading days, zero NaNs in core 22 ETFs).
              </div>
              <div className="space-y-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                {Object.entries(meta?.manifest.files ?? {}).map(([fname, f]) => (
                  <div key={fname} className="card-subtle rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-primary)]">{fname}</span>
                    <span className="truncate">{f.sha256.slice(0, 16)}… ({f.rows} rows)</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Reproduce every number and figure offline with <code className="font-mono">python -m taillens.reproduce</code>.
              </p>
            </div>
          </section>
        </div>
      )}

      {tab === 'blindspots' && data && <FailuresView data={data} amount={amount} currency={currency} />}

      {tab === 'synthetic' && <SyntheticView synthetic={synthetic} theme={theme} useAlpha99={!isFrtb} />}

      {tab === 'stress' && (
        <StressView
          portfolioId={portfolioId}
          customWeights={customWeights}
          alpha={alpha}
          horizonDays={1}
          amount={amount}
          currency={currency}
          mode="quant"
          theme={theme}
        />
      )}
    </div>
  )
}
