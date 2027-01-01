import { useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { FlaskConical } from 'lucide-react'
import type { SyntheticResponse, ThemeMode } from '../types'
import { chartPalette } from '../utils/format'
import { EChart } from './EChart'

const DISPLAY_LABELS: Record<string, string> = {
  oracle_true: 'True Oracle VaR/ES',
  normal_250: 'Normal (250d)',
  hs_250: 'Historical Sim',
  ewma: 'EWMA (λ=0.94)',
  garch_t: 'GARCH(1,1)-t',
  gjr_garch_t: 'GJR-GARCH(1,1)-t',
  har_ml: 'HAR-ML (Static)',
  har_ml_agaci: 'HAR-ML + AgACI',
}

export function SyntheticView({
  synthetic,
  theme,
  useAlpha99 = false,
}: {
  synthetic: SyntheticResponse | null
  theme: ThemeMode
  useAlpha99?: boolean
}) {
  const [worldId, setWorldId] = useState('student_t_fat_tail')
  const p = chartPalette(theme)

  const activeWorlds = useMemo(() => {
    if (!synthetic) return []
    return useAlpha99 && synthetic.worlds_99?.length ? synthetic.worlds_99 : synthetic.worlds
  }, [synthetic, useAlpha99])

  const world = useMemo(() => {
    if (!activeWorlds.length) return null
    return activeWorlds.find((w) => w.world_id === worldId) ?? activeWorlds[0]
  }, [activeWorlds, worldId])

  const confLabel = useAlpha99 ? '99%' : 'FRTB 97.5%'
  const targetPct = useAlpha99 ? '1.0%' : '2.5%'

  const option: EChartsOption = useMemo(() => {
    if (!world) return {}
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.tooltipBg,
        borderColor: p.tooltipBorder,
        textStyle: { color: p.tooltipText, fontSize: 11.5 },
      },
      legend: { top: 0, right: 0, textStyle: { color: p.sub, fontSize: 11 } },
      grid: { left: 48, right: 18, top: 34, bottom: 28 },
      xAxis: {
        type: 'category',
        data: world.sample_series.map((_, i) => `Day ${i + 1}`),
        axisLabel: { color: p.sub, fontSize: 10 },
      },
      yAxis: { type: 'value', axisLabel: { color: p.sub, formatter: '{value}%', fontSize: 10.5 }, splitLine: { lineStyle: { color: p.grid } } },
      series: [
        { name: 'Simulated Return', type: 'bar', data: world.sample_series.map((s) => s.ret_pct), itemStyle: { color: p.barBase }, barMaxWidth: 3 },
        { name: `True Oracle ${confLabel} VaR`, type: 'line', showSymbol: false, data: world.sample_series.map((s) => s.true_var_pct), itemStyle: { color: p.text }, lineStyle: { color: p.text, width: 2, type: 'dashed' } },
        { name: 'Normal (250d)', type: 'line', showSymbol: false, data: world.sample_series.map((s) => s.normal_var_pct), itemStyle: { color: p.amber }, lineStyle: { color: p.amber, width: 1.4 } },
        { name: 'GJR-GARCH-t', type: 'line', showSymbol: false, data: world.sample_series.map((s) => s.gjr_var_pct), itemStyle: { color: p.violet }, lineStyle: { color: p.violet, width: 1.5 } },
        { name: 'HAR-ML + AgACI', type: 'line', showSymbol: false, data: world.sample_series.map((s) => s.har_ml_agaci_var_pct), itemStyle: { color: p.brand }, lineStyle: { color: p.brand, width: 1.9 } },
      ],
    }
  }, [world, p, confLabel])

  if (!synthetic || !world) {
    return (
      <div className="card rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
        Loading Synthetic Truth Lab…
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[var(--accent-violet)]" />
            Synthetic Truth Lab — 5 Seeded Worlds ({confLabel})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Seed <span className="font-mono">{synthetic.seed}</span> · Showing trailing {world.sample_series.length} of {synthetic.n_days_per_world} simulated days · exact oracle ground truth proves when every model succeeds or breaks.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 mb-5">
          {activeWorlds.map((w) => (
            <button
              key={w.world_id}
              type="button"
              onClick={() => setWorldId(w.world_id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                w.world_id === worldId
                  ? 'border-[var(--accent-violet)] bg-[var(--accent-violet-soft)] text-[var(--accent-violet)]'
                  : 'border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="card-subtle rounded-xl p-4 mb-5 border-l-4 border-l-[var(--accent-violet)]">
          <div className="text-xs text-[var(--text-primary)]">{world.description}</div>
          <div className="text-xs text-[var(--accent-violet)] mt-1">
            <b>Pre-registered hypothesis:</b> {world.hypothesis}
          </div>
        </div>

        <EChart option={option} height={310} />

        <div className="overflow-x-auto mt-5">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-card)] text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2.5 pr-3">Model</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Breach % ({targetPct})</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">Kupiec p</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">CC p</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">FZ0</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">MAE VaR</th>
                <th className="py-2.5 px-2 text-right whitespace-nowrap">MAE ES</th>
                <th className="py-2.5 pl-2 text-right whitespace-nowrap">ES×</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-card)]">
              {world.models.map((r) => (
                <tr
                  key={r.model_id}
                  className={
                    r.model_id === 'oracle_true'
                      ? 'bg-[var(--bg-subtle)] font-semibold'
                      : r.model_id === 'har_ml_agaci'
                        ? 'bg-[var(--brand-soft)]'
                        : ''
                  }
                >
                  <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {DISPLAY_LABELS[r.model_id] ?? r.model_id}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">{r.breach_rate_pct?.toFixed(2)}%</td>
                  <td className={`py-2.5 px-2 text-right font-mono whitespace-nowrap ${r.kupiec_pass ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'}`}>
                    {r.kupiec_p?.toFixed(3)} {r.kupiec_pass ? '✓' : '✗'}
                  </td>
                  <td className={`py-2.5 px-2 text-right font-mono whitespace-nowrap ${r.christoffersen_cc_pass ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'}`}>
                    {r.christoffersen_cc_p?.toFixed(3)} {r.christoffersen_cc_pass ? '✓' : '✗'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-semibold whitespace-nowrap">{r.mean_fz0.toFixed(4)}</td>
                  <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">{r.mae_vs_true_var_bps.toFixed(1)}</td>
                  <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">
                    {r.mae_vs_true_es_bps != null ? r.mae_vs_true_es_bps.toFixed(1) : '—'}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono whitespace-nowrap">
                    {r.es_severity_ratio != null ? `${r.es_severity_ratio.toFixed(2)}×` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
