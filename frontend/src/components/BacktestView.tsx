import { useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import type { AnalyzeResponse, ThemeMode } from '../types'
import { chartPalette } from '../utils/format'
import { EChart } from './EChart'
import { InfoTip } from './InfoTip'

const SLICES: { key: string; label: string }[] = [
  { key: 'full_oos', label: 'All Years (2015–2026)' },
  { key: 'validation_2015_2023', label: 'Validation (2015–2023)' },
  { key: 'holdout_2024_2026', label: 'Locked Holdout (2024–2026)' },
  { key: 'regime_calm', label: 'Calm Days' },
  { key: 'regime_elevated', label: 'Bumpy Days' },
  { key: 'regime_stress', label: 'Panic Days (VIX ≥ 25)' },
]

export function BacktestView({
  data,
  theme,
}: {
  data: AnalyzeResponse
  theme: ThemeMode
}) {
  const [sliceKey, setSliceKey] = useState('full_oos')
  const [showNormal, setShowNormal] = useState(true)
  const [showGjr, setShowGjr] = useState(true)
  const [showAgaci, setShowAgaci] = useState(true)
  const p = chartPalette(theme)
  const rows = data.slices[sliceKey] ?? []
  const isFrtb = Math.abs(data.alpha - 0.025) < 0.004

  const chartOption: EChartsOption = useMemo(() => {
    const dates = data.series.map((pt) => pt.date)
    const rets = data.series.map((pt) => pt.ret_pct)
    const breaches = data.series
      .map((pt, i) => (pt.breach_agaci ? [dates[i], pt.ret_pct] : null))
      .filter(Boolean) as [string, number][]

    const series: EChartsOption['series'] = [
      {
        name: 'Daily Return',
        type: 'bar',
        data: rets,
        itemStyle: { color: p.barBase },
        barMaxWidth: 3,
        markArea: {
          silent: true,
          itemStyle: { color: theme === 'dark' ? 'rgba(167,139,250,0.08)' : 'rgba(124,58,237,0.06)' },
          data: [
            [
              {
                name: 'Locked Holdout (2024+)',
                xAxis: dates.find((d) => d >= data.eval_window.holdout_start) ?? dates[dates.length - 1],
              },
              { xAxis: dates[dates.length - 1] },
            ],
          ],
          label: { color: p.violet, fontSize: 10.5, position: 'insideTop' },
        },
      },
    ]
    if (showNormal) {
      series.push({
        name: 'Normal (250d)',
        type: 'line',
        showSymbol: false,
        data: data.series.map((pt) => pt.normal_var_pct),
        itemStyle: { color: p.amber },
        lineStyle: { color: p.amber, width: 1.4, type: 'dashed' },
      })
    }
    if (showGjr) {
      series.push({
        name: 'GJR-GARCH(1,1)-t',
        type: 'line',
        showSymbol: false,
        data: data.series.map((pt) => pt.gjr_var_pct),
        itemStyle: { color: p.violet },
        lineStyle: { color: p.violet, width: 1.4 },
      })
    }
    if (showAgaci) {
      series.push({
        name: 'HAR-ML + AgACI',
        type: 'line',
        showSymbol: false,
        data: data.series.map((pt) => pt.har_ml_agaci_var_pct),
        itemStyle: { color: p.brand },
        lineStyle: { color: p.brand, width: 2 },
      })
    }
    series.push({
      name: 'Breaches',
      type: 'scatter',
      data: breaches,
      symbolSize: 6,
      itemStyle: { color: p.coral, borderColor: p.heatBorder, borderWidth: 1 },
      z: 10,
    })

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.tooltipBg,
        borderColor: p.tooltipBorder,
        textStyle: { color: p.tooltipText, fontSize: 11.5 },
      },
      legend: { top: 0, right: 0, textStyle: { color: p.sub, fontSize: 11 } },
      grid: { left: 48, right: 44, top: 38, bottom: 54 },
      xAxis: { type: 'category', data: dates, axisLabel: { color: p.sub, fontSize: 10.5 }, axisLine: { lineStyle: { color: p.axis } } },
      yAxis: { type: 'value', axisLabel: { color: p.sub, formatter: '{value}%', fontSize: 10.5 }, splitLine: { lineStyle: { color: p.grid } } },
      dataZoom: [
        { type: 'inside', start: 0, end: 100 },
        { type: 'slider', height: 18, bottom: 10, borderColor: p.axis, textStyle: { color: p.sub, fontSize: 10 } },
      ],
      series,
    }
  }, [data, showNormal, showGjr, showAgaci, p, theme])

  const alphaPathOption: EChartsOption = useMemo(() => {
    const pairs = data.series
      .filter((pt) => pt.alpha_eff != null)
      .map((pt) => [pt.date, Number(((pt.alpha_eff ?? 0) * 100).toFixed(3))] as [string, number])
    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.tooltipBg,
        borderColor: p.tooltipBorder,
        textStyle: { color: p.tooltipText, fontSize: 11.5 },
        formatter: (params: unknown) => {
          const item = (params as { data: [string, number] }[])[0]
          if (!item?.data) return ''
          return `<div>${item.data[0]}</div><div>Adaptive αₜ: <b>${Number(item.data[1]).toFixed(2)}%</b></div>`
        },
      },
      grid: { left: 48, right: 86, top: 24, bottom: 30 },
      xAxis: { type: 'time', axisLabel: { color: p.sub, fontSize: 10.5, hideOverlap: true }, axisLine: { lineStyle: { color: p.axis } } },
      yAxis: { type: 'value', axisLabel: { color: p.sub, formatter: '{value}%', fontSize: 10.5 }, splitLine: { lineStyle: { color: p.grid } } },
      series: [
        {
          type: 'line',
          showSymbol: false,
          data: pairs,
          lineStyle: { color: p.violet, width: 1.8 },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: p.brand, type: 'dashed' },
            label: {
              formatter: 'Target {c}%',
              color: p.brand,
              fontSize: 10,
              position: 'end',
              padding: [0, 0, 0, 6],
            },
            data: [{ yAxis: data.alpha * 100 }],
          },
        },
      ],
    }
  }, [data, p])

  // Only show v3 -> v4 ablation when viewing a slice that actually exists in aci_ablation (no mismatched slice comparisons!)
  const abKey = sliceKey === 'full_oos' || sliceKey === 'holdout_2024_2026' ? sliceKey : null
  const v3Ab = abKey ? data.aci_ablation?.[abKey] : null
  const v4Row = rows.find((r) => r.model_id === 'har_ml_agaci')

  return (
    <div className="space-y-6">
      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Walk-Forward {isFrtb ? 'FRTB 97.5%' : `${data.confidence_pct}%`} Tail Backtest — {data.portfolio_label}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Strictly causal 1-day-ahead forecasts. Shaded 2024+ window is locked out-of-sample holdout.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              { label: 'HAR-ML + AgACI', on: showAgaci, toggle: () => setShowAgaci((v) => !v) },
              { label: 'GJR-GARCH-t', on: showGjr, toggle: () => setShowGjr((v) => !v) },
              { label: 'Normal (250d)', on: showNormal, toggle: () => setShowNormal((v) => !v) },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.toggle}
                className={`rounded-full px-3 py-1 border font-medium transition cursor-pointer ${
                  b.on
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'border-[var(--border-card)] text-[var(--text-muted)]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        <EChart option={chartOption} height={320} />
      </section>

      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              7-Model Statistical Scoreboard ({isFrtb ? 'FRTB 97.5% ES' : `${data.confidence_pct}% VaR`})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Target breach rate: <b>{(data.alpha * 100).toFixed(1)}%</b>. Lower (more negative) <b>FZ0</b> joint loss is better (Patton, Ziegel &amp; Chen, 2019).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SLICES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSliceKey(s.key)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                  sliceKey === s.key
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px] tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-card)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-2 pr-2">Model</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">Breaches</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">
                  Kupiec <InfoTip text="p ≥ 0.05 passes exact unconditional coverage." />
                </th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">
                  CC p <InfoTip text="Christoffersen conditional coverage: tests rate AND absence of clustering." />
                </th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">
                  FZ0 <InfoTip text="Strictly consistent joint (VaR, ES) loss. Lower (more negative) is better." />
                </th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">Pinball</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">ES×</th>
                <th className="py-2 px-1.5 text-right whitespace-nowrap">Z2</th>
                {data.alpha <= 0.015 && <th className="py-2 px-1.5 text-center whitespace-nowrap">Red</th>}
                <th className="py-2 pl-1.5 text-right whitespace-nowrap">DM vs GJR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-card)]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-[var(--text-muted)]">
                    Not enough trading days in this slice.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const flagship = r.model_id === 'har_ml_agaci'
                  const dm = r.dm_fz0_vs_gjr_garch_t
                  let dmText = '—'
                  let dmCls = 'text-[var(--text-muted)]'
                  if (dm && dm.p_value !== null) {
                    if (dm.winner_05 === 'a') {
                      dmText = `Win (${dm.p_value.toFixed(2)})`
                      dmCls = 'text-[var(--brand)]'
                    } else if (dm.winner_05 === 'b') {
                      dmText = `GJR (${dm.p_value.toFixed(2)})`
                      dmCls = 'text-[var(--accent-coral)]'
                    } else {
                      dmText = `Tie (${dm.p_value.toFixed(2)})`
                    }
                  }
                  return (
                    <tr key={r.model_id} className={flagship ? 'bg-[var(--brand-soft)]' : ''}>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <div className={`font-medium ${flagship ? 'text-[var(--brand)] font-semibold' : 'text-[var(--text-primary)]'}`}>
                          {r.label}
                          {flagship && (
                            <span className="ml-1 rounded-full bg-[var(--brand)]/15 px-1.5 py-0.5 text-[9.5px]">
                              v4
                            </span>
                          )}
                        </div>
                        <div className="text-[9.5px] text-[var(--text-muted)]">{r.family}</div>
                      </td>
                      <td className="py-2 px-1.5 text-right text-[var(--text-primary)] whitespace-nowrap">
                        {r.breaches} <span className="text-[var(--text-muted)]">({r.breach_rate_pct?.toFixed(2)}%)</span>
                      </td>
                      <td className={`py-2 px-1.5 text-right font-mono whitespace-nowrap ${r.kupiec_pass ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'}`}>
                        {r.kupiec_p?.toFixed(3)} {r.kupiec_pass ? '✓' : '✗'}
                      </td>
                      <td className={`py-2 px-1.5 text-right font-mono whitespace-nowrap ${r.christoffersen_cc_pass ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'}`}>
                        {r.christoffersen_cc_p?.toFixed(3)} {r.christoffersen_cc_pass ? '✓' : '✗'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono font-semibold">{r.mean_fz0.toFixed(4)}</td>
                      <td className="py-2 px-1.5 text-right font-mono">{r.mean_pinball_bps.toFixed(2)}</td>
                      <td className="py-2 px-1.5 text-right font-mono">
                        {r.es_severity_ratio != null ? `${r.es_severity_ratio.toFixed(2)}×` : '—'}
                      </td>
                      <td className="py-2 px-1.5 text-right font-mono">
                        {r.acerbi_z2 != null ? `${r.acerbi_z2 >= 0 ? '+' : ''}${r.acerbi_z2.toFixed(2)}` : '—'}
                      </td>
                      {data.alpha <= 0.015 && (
                        <td className="py-2 px-1.5 text-center font-mono">
                          {r.basel ? `${r.basel.red_pct.toFixed(1)}%` : '—'}
                        </td>
                      )}
                      <td className={`py-2 pl-1.5 text-right font-mono text-[10.5px] whitespace-nowrap ${dmCls}`}>
                        {dmText}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Transparent v3 -> v4 Calibration Ablation */}
        {v3Ab && v4Row && (
          <div className="mt-5 card-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">v3 → v4 Ablation:</span>{' '}
              <span className="text-[var(--text-secondary)]">
                Fixed-γ ACI ({v3Ab.breach_rate_pct?.toFixed(2)}% breaches, FZ0 {v3Ab.mean_fz0.toFixed(4)}) vs. Parameter-Free AgACI ({v4Row.breach_rate_pct?.toFixed(2)}% breaches, FZ0 {v4Row.mean_fz0.toFixed(4)})
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              AgACI aggregates 5 step-sizes γ online (Zaffran et al., ICML 2022)
            </span>
          </div>
        )}
      </section>

      <section className="card rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-1">
          Parameter-Free AgACI — Adaptive Miscoverage Path αₜ
        </h2>
        <p className="text-xs text-[var(--text-muted)] mb-2">
          Blends 5 online ACI experts by exponentially weighted pinball loss: tightens αₜ after losses and relaxes during calm regimes.
        </p>
        <EChart option={alphaPathOption} height={210} />
      </section>
    </div>
  )
}
