import { useMemo, useState } from 'react'
import type { CurrencyCode } from '../types'
import { fmtPctAsMoney } from '../utils/format'
import { LiquidCard } from './LiquidCard'

/** Apple Liquid Glass twilight sky mosaic: 100 translucent days, warm stars for rare shocks. */
export function WeatherGrid100({
  normalDayAbsPct,
  var975Pct,
  es975Pct,
  naiveBreachPer100,
  agaciBreachPer100,
  totalAmount,
  currency,
}: {
  normalDayAbsPct: number
  var975Pct: number
  es975Pct: number
  naiveBreachPer100?: number
  agaciBreachPer100?: number
  totalAmount: number
  currency: CurrencyCode
}) {
  const [compareNaive, setCompareNaive] = useState(false)
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  const agaciDots = Math.max(2, Math.min(5, Math.round(agaciBreachPer100 ?? 3)))
  const naiveRaw = naiveBreachPer100 ?? agaciBreachPer100 ?? 3
  const agaciRaw = agaciBreachPer100 ?? 3
  const diffRaw = naiveRaw - agaciRaw
  const naiveDots = Math.max(agaciDots, Math.min(8, Math.round(naiveRaw)))
  const extraMissed = naiveDots > agaciDots ? naiveDots - agaciDots : diffRaw >= 0.25 ? 1 : 0
  const partialMissed = naiveDots === agaciDots && diffRaw >= 0.25

  const dotTypes = useMemo(() => {
    const agPositions = [18, 46, 77, 89, 31].slice(0, agaciDots)
    const missedPositions = [24, 62, 83, 55, 11].filter((x) => !agPositions.includes(x)).slice(0, extraMissed)
    return Array.from({ length: 100 }, (_, i) => {
      if (agPositions.includes(i)) return 'rough' as const
      if (compareNaive && missedPositions.includes(i)) return 'missed' as const
      return 'calm' as const
    })
  }, [agaciDots, extraMissed, compareNaive])

  const activeKind = activeIdx != null ? dotTypes[activeIdx] : null

  return (
    <LiquidCard className="w-full max-w-[300px] rounded-[30px] p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] uppercase tracking-[0.14em] font-medium text-[var(--text-muted)]">
          100 Days
        </span>
        <button
          type="button"
          onClick={() => {
            setActiveIdx(null)
            setCompareNaive((v) => !v)
          }}
          className={`text-[10.5px] font-medium px-2.5 py-0.5 rounded-full transition cursor-pointer whitespace-nowrap border ${
            compareNaive
              ? 'bg-[var(--accent-coral)] text-[var(--on-coral)] border-[var(--accent-coral)] shadow-[0_0_16px_rgba(255,107,129,0.4)]'
              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-card)] hover:border-[var(--border-strong)]'
          }`}
        >
          {compareNaive ? 'Bell Curve On' : 'vs. Bell Curve'}
        </button>
      </div>

      {/* 10 x 10 translucent liquid-glass sky dots */}
      <div
        className="grid grid-cols-10 gap-[7px]"
        role="grid"
        aria-label="100 trading days risk mosaic"
        onMouseLeave={() => setActiveIdx(null)}
      >
        {dotTypes.map((kind, i) => (
          <button
            key={i}
            type="button"
            onMouseEnter={() => setActiveIdx(i)}
            onFocus={() => setActiveIdx(i)}
            onClick={() => setActiveIdx(i === activeIdx ? null : i)}
            aria-label={
              kind === 'rough'
                ? `Rough day ${i + 1}: drops past warning line`
                : kind === 'missed'
                  ? `Extra surprise day missed by bell curve`
                  : `Calm day ${i + 1}`
            }
            className={`aspect-square rounded-full transition-all duration-200 cursor-pointer ${
              kind === 'rough'
                ? 'bg-[radial-gradient(circle_at_35%_30%,#fff6d6,#ffd166_58%,#d97706)] shadow-[0_0_12px_rgba(255,209,102,0.85)] hover:scale-125'
                : kind === 'missed'
                  ? partialMissed
                    ? 'bg-[var(--accent-coral)]/50 border border-dashed border-[var(--accent-coral)] hover:scale-125'
                    : 'bg-[radial-gradient(circle_at_35%_30%,#ffe4e6,#ff6b81_62%,#e11d48)] shadow-[0_0_14px_rgba(255,107,129,0.9)] animate-pulse hover:scale-125'
                  : 'bg-[var(--text-primary)]/14 hover:bg-[var(--text-primary)]/34 hover:scale-115'
            } ${activeIdx === i ? 'ring-2 ring-[var(--text-primary)] scale-125' : ''}`}
          />
        ))}
      </div>

      <div className="text-[11.5px] leading-snug text-[var(--text-secondary)] min-h-[34px] pt-2.5 border-t border-[var(--border-card)]">
        {activeKind === 'rough' ? (
          <span>
            <b className="text-[var(--accent-amber)]">Rough day:</b> past{' '}
            <b className="whitespace-nowrap">{fmtPctAsMoney(-var975Pct, totalAmount, currency)}</b> (avg{' '}
            <b className="whitespace-nowrap">{fmtPctAsMoney(-es975Pct, totalAmount, currency)}</b>).
          </span>
        ) : activeKind === 'missed' ? (
          <span>
            <b className="text-[var(--accent-coral)]">Surprise missed:</b> bell curve under-predicted this day.
          </span>
        ) : activeKind === 'calm' ? (
          <span>
            <b className="text-[var(--text-primary)]">Calm day:</b> drifts around{' '}
            <b className="whitespace-nowrap">±{fmtPctAsMoney(normalDayAbsPct, totalAmount, currency, false)}</b>.
          </span>
        ) : compareNaive && diffRaw > 0.05 ? (
          <span>
            Bell curve broke <b className="text-[var(--accent-coral)]">{naiveRaw.toFixed(1)}</b> vs.{' '}
            <b className="text-[var(--accent-amber)]">{agaciRaw.toFixed(1)}</b> for TailLens
            {extraMissed === 0 ? ' (fractional gap).' : partialMissed ? ' (dashed = tighter gap).' : '.'}
          </span>
        ) : (
          <span>
            <span className="inline-block w-2 h-2 rounded-full bg-[var(--accent-amber)] shadow-[0_0_8px_rgba(255,209,102,0.7)] mr-1.5 align-middle" />
            <b className="text-[var(--text-primary)]">~{agaciDots} rough days</b> in 100 · touch any orb
          </span>
        )}
      </div>
    </LiquidCard>
  )
}
