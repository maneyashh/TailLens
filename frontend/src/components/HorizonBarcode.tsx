import { useState } from 'react'
import type { CurrencyCode, HorizonBarcodeTick } from '../types'
import { fmtPctAsMoney } from '../utils/format'

/** Fine-art illuminated rolling timeline needle strip with exact calendar hover readouts. */
export function HorizonBarcode({
  ticks,
  years,
  totalAmount,
  currency,
}: {
  ticks: HorizonBarcodeTick[]
  years: number
  totalAmount: number
  currency: CurrencyCode
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  if (!ticks.length) return null

  const maxAbs = Math.max(15, ...ticks.map((t) => Math.abs(t.return_pct)))
  const active = hoverIdx != null ? ticks[hoverIdx] : null

  return (
    <div className="space-y-2.5">
      <div
        className="relative flex items-end gap-[1px] sm:gap-[2.5px] h-[72px] w-full overflow-hidden px-2 sm:px-3 py-2.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)]"
        onMouseLeave={() => setHoverIdx(null)}
        aria-label={`Historical ${years}-year rolling outcome strip`}
      >
        {ticks.map((tk, i) => {
          const pos = tk.return_pct >= 0
          const hPct = Math.max(16, (Math.abs(tk.return_pct) / maxAbs) * 100)
          const selected = hoverIdx === i
          return (
            <button
              key={`${tk.start}-${i}`}
              type="button"
              onMouseEnter={() => setHoverIdx(i)}
              onFocus={() => setHoverIdx(i)}
              onClick={() => setHoverIdx(i)}
              aria-label={`${tk.start} to ${tk.end}: ${tk.return_pct >= 0 ? '+' : ''}${tk.return_pct.toFixed(1)}%`}
              className={`flex-1 min-w-0 rounded-full transition-all duration-150 cursor-pointer ${
                pos
                  ? 'bg-gradient-to-t from-emerald-600/80 to-emerald-300'
                  : 'bg-gradient-to-t from-rose-700/85 to-rose-400'
              } ${
                selected
                  ? 'opacity-100 scale-y-105 ring-2 ring-[var(--text-primary)]/90 z-10 shadow-md'
                  : tk.is_worst || tk.is_best
                    ? 'opacity-95'
                    : 'opacity-58 hover:opacity-100'
              }`}
              style={{ height: `${hPct}%` }}
            />
          )
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] tabular-nums min-h-[20px]">
        {active ? (
          <>
            <span className="text-[var(--text-secondary)]">
              <span className="font-mono text-[10.5px]">{active.start}</span> →{' '}
              <span className="font-mono text-[10.5px]">{active.end}</span>
              {active.is_worst && (
                <span className="ml-2 rounded-full bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] px-1.5 py-0.5 text-[9.5px] font-semibold">
                  Worst stretch
                </span>
              )}
              {active.is_best && (
                <span className="ml-2 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] px-1.5 py-0.5 text-[9.5px] font-semibold">
                  Best stretch
                </span>
              )}
            </span>
            <span
              className={`font-semibold ${
                active.return_pct >= 0 ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'
              }`}
            >
              {fmtPctAsMoney(active.return_pct, totalAmount, currency)} ({active.return_pct >= 0 ? '+' : ''}
              {active.return_pct.toFixed(1)}%)
            </span>
          </>
        ) : (
          <>
            <span className="text-[var(--text-muted)] font-mono text-[10.5px]">{ticks[0].start.slice(0, 4)}</span>
            <span className="text-[var(--text-muted)]">Glide across any bar to read that exact {years}-year stretch</span>
            <span className="text-[var(--text-muted)] font-mono text-[10.5px]">{ticks[ticks.length - 1].end.slice(0, 4)}</span>
          </>
        )}
      </div>
    </div>
  )
}
