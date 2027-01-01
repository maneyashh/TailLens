import { useState } from 'react'
import { AlertOctagon, CheckSquare, ShieldCheck, Square } from 'lucide-react'
import type { AnalyzeResponse, CurrencyCode } from '../types'
import { fmtPctAsMoney } from '../utils/format'

const BLIND_SPOTS = [
  {
    title: 'Bond-ETF NAV Discounts (Mar 2020)',
    detail: 'During extreme freezes, market prices of bond ETFs traded up to ~6% below net asset value before recovering — daily closing models can understate intraday exit pain.',
  },
  {
    title: 'Inflation Threshold (~2.5%–3.0%)',
    detail: 'Below ~2.5% inflation, government bonds typically cushioned stocks. Above it (like 2022), stock–bond correlation flipped positive and both fell together.',
  },
  {
    title: 'Aug 2024 Yen Carry Unwind',
    detail: 'An unexpected Bank of Japan rate hike briefly pushed VIX near ~65 inside days — faster than any rolling 250-day estimator could react beforehand.',
  },
  {
    title: '2023 Regional Bank Divergence',
    detail: 'SVB-style duration mismatches hit bank shares sharply while AI/Tech surged. Sector tilts matter enormously; market-wide averages miss it.',
  },
  {
    title: 'Overnight Gaps & Zero Frictions',
    detail: 'Ignores brokerage fees, taxes, bid–ask spreads, trading halts, margin calls, and unannounced geopolitical/earnings gap risk.',
  },
  {
    title: 'Short Histories & Single-Stock Risk',
    detail: 'Bitcoin (2014+) never backfills fake 2008 data. Broad ETF averages also smooth away individual company fraud or bankruptcy risk.',
  },
]

export function FailuresView({
  data,
  amount,
  currency,
}: {
  data: AnalyzeResponse
  amount: number
  currency: CurrencyCode
}) {
  const checklist = data.explanation.verify_checklist
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const doneCount = Object.values(checked).filter(Boolean).length

  return (
    <div className="space-y-6">
      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3 mb-4">
          <AlertOctagon className="w-5 h-5 text-[var(--accent-coral)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Worst Surprise Days — {data.portfolio_label}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Instead of hiding mistakes, here are the 8 largest misses past TailLens HAR-ML + AgACI&apos;s warning line.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-card)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 pr-3">Date</th>
                <th className="py-2.5 px-3 text-right">Actual Drop</th>
                <th className="py-2.5 px-3 text-right">AgACI Warning</th>
                <th className="py-2.5 px-3 text-center">Severity</th>
                <th className="py-2.5 pl-3">Why It Missed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-card)]">
              {data.failures.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                    No surprise breaches recorded in this window.
                  </td>
                </tr>
              ) : (
                data.failures.map((f) => (
                  <tr key={f.date}>
                    <td className="py-3 pr-3 font-mono text-[var(--text-primary)] whitespace-nowrap">{f.date}</td>
                    <td className="py-3 px-3 text-right font-semibold text-[var(--accent-coral)] whitespace-nowrap">
                      {fmtPctAsMoney(f.realized_return_pct, amount, currency)}{' '}
                      <span className="text-[10.5px] font-normal opacity-80">({f.realized_return_pct.toFixed(1)}%)</span>
                    </td>
                    <td className="py-3 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap">
                      {fmtPctAsMoney(f.har_ml_agaci_var_pct, amount, currency)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          f.severity === 'extreme'
                            ? 'bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                            : 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                        }`}
                      >
                        {f.severity === 'extreme' ? 'Beat ES' : 'Past Line'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-[var(--text-muted)] max-w-md">{f.why_failed}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 card rounded-2xl p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">
            Real-World Blind Spots (Disclosed Honestly)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BLIND_SPOTS.map((a) => (
              <div key={a.title} className="card-subtle rounded-xl p-3.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{a.title}</div>
                <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)] mt-1">{a.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 card rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--brand)]" />
              What to Verify First
            </h3>
            <span className="text-xs font-mono font-semibold text-[var(--brand)]">
              {doneCount}/{checklist.length}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] mb-4 overflow-hidden">
            <div
              className="h-full bg-[var(--brand)] transition-all duration-300"
              style={{ width: `${(doneCount / Math.max(checklist.length, 1)) * 100}%` }}
            />
          </div>
          <div className="space-y-2.5 flex-1">
            {checklist.map((item, i) => {
              const on = !!checked[i]
              return (
                <button
                  key={i}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setChecked((prev) => ({ ...prev, [i]: !prev[i] }))}
                  className={`w-full text-left flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed transition cursor-pointer ${
                    on
                      ? 'border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {on ? (
                    <CheckSquare className="w-4 h-4 shrink-0 text-[var(--brand)] mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 shrink-0 text-[var(--text-muted)] mt-0.5" />
                  )}
                  <span>{item}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
