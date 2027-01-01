import { useState } from 'react'
import { Activity, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import type { AiXRay, ExposureResponse } from '../types'

/** Open, borderless editorial strip making the real ML + TreeSHAP forecast transparent. */
export function AiXRayStrip({
  xray,
  betaProfile,
  onOpenMethodology,
}: {
  xray: AiXRay
  betaProfile?: ExposureResponse['beta_profile']
  onOpenMethodology: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const delta = xray.vol_vs_baseline_pct ?? 0
  const calmer = delta < -3
  const hotter = delta > 3
  const topDriver = (hotter ? xray.shap_up[0] : xray.shap_down[0]) ?? xray.shap_up[0] ?? xray.shap_down[0]

  const vix = xray.vix_latest
  const vixLabel = vix == null ? '—' : vix < 16 ? 'Calm' : vix < 25 ? 'Normal' : 'Elevated'
  const corr = xray.eq_bond_corr_latest
  const corrLabel = corr == null ? '—' : corr < -0.15 ? 'Cushioning' : corr < 0.25 ? 'Mixed' : 'Moving together'

  const maxEffect = Math.max(
    4,
    ...[...xray.shap_up, ...xray.shap_down].map((d) => Math.abs(d.approx_vol_pct_effect))
  )

  return (
    <section className="px-1 sm:px-2 py-3 space-y-3.5">
      <div className="hairline-divider mb-3" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            <Sparkles className="w-3 h-3 text-[var(--brand)]" />
            Live AI X-Ray · What the Model Reads Right Now
          </div>
          <p className="text-[15px] sm:text-base text-[var(--text-primary)] leading-relaxed">
            Today&apos;s risk estimate sits{' '}
            <span className={`font-display italic text-[22px] leading-none px-0.5 ${hotter ? 'text-[var(--accent-coral)]' : calmer ? 'text-[var(--brand)]' : ''}`}>
              {Math.abs(delta) < 3
                ? 'right at its 1-year average'
                : `${Math.abs(delta).toFixed(0)}% ${hotter ? 'higher' : 'calmer'} than normal`}
            </span>
            {topDriver ? (
              <>
                {' '}— driven primarily by <b className="font-medium text-[var(--text-primary)]">{topDriver.label.toLowerCase()}</b>.
              </>
            ) : (
              '.'
            )}
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer whitespace-nowrap"
        >
          <Activity className="w-3.5 h-3.5 text-[var(--brand)]" />
          {expanded ? 'Hide exact drivers' : 'Why this number?'}
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Three quiet live signal indicators */}
      <div className="flex flex-wrap gap-2 text-xs tabular-nums">
        <span className="rounded-full bg-[var(--bg-subtle)] border border-[var(--border-card)] px-3 py-1 text-[var(--text-secondary)]">
          Market Fear (VIX): <b className="text-[var(--text-primary)]">{vix != null ? `${vix.toFixed(1)} · ${vixLabel}` : '—'}</b>
        </span>
        <span className="rounded-full bg-[var(--bg-subtle)] border border-[var(--border-card)] px-3 py-1 text-[var(--text-secondary)]">
          Stock–Bond Hedge: <b className="text-[var(--text-primary)]">{corr != null ? `${corrLabel} (${corr >= 0 ? '+' : ''}${corr.toFixed(2)})` : '—'}</b>
        </span>
        {betaProfile && (
          <span className="rounded-full bg-[var(--bg-subtle)] border border-[var(--border-card)] px-3 py-1 text-[var(--text-secondary)]">
            Sensitivity vs. S&amp;P 500: <b className="text-[var(--text-primary)]">{betaProfile.beta_to_spy.toFixed(2)}×</b>
          </span>
        )}
      </div>

      {/* Inline expandable TreeSHAP waterfall */}
      {expanded && (
        <div className="card rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-coral)]">
              Pushing Risk Higher Today
            </div>
            {xray.shap_up.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Nothing is meaningfully pushing swings above normal right now.</p>
            ) : (
              xray.shap_up.map((d) => (
                <div key={d.feature} className="space-y-1">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-primary)] truncate pr-2">{d.label}</span>
                    <span className="font-semibold text-[var(--accent-coral)] whitespace-nowrap">
                      +{d.approx_vol_pct_effect.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-coral)]"
                      style={{ width: `${Math.max(8, (Math.abs(d.approx_vol_pct_effect) / maxEffect) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand)]">
              Pulling Risk Lower Today
            </div>
            {xray.shap_down.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Nothing is meaningfully dampening swings below normal right now.</p>
            ) : (
              xray.shap_down.map((d) => (
                <div key={d.feature} className="space-y-1">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-primary)] truncate pr-2">{d.label}</span>
                    <span className="font-semibold text-[var(--brand)] whitespace-nowrap">
                      {d.approx_vol_pct_effect.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--brand)]"
                      style={{ width: `${Math.max(8, (Math.abs(d.approx_vol_pct_effect) / maxEffect) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="md:col-span-2 pt-3 border-t border-[var(--border-card)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <span>
              Exact TreeSHAP contributions vs. trailing 1-year baseline — zero LLM guesses. Historical bell curve missed{' '}
              <b>{xray.naive_breach_per_100.toFixed(1)}</b>/100 days vs. <b>{xray.agaci_breach_per_100.toFixed(1)}</b>/100 for TailLens.
            </span>
            <button
              type="button"
              onClick={onOpenMethodology}
              className="text-[var(--text-primary)] font-medium underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              Inspect full backtest →
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
