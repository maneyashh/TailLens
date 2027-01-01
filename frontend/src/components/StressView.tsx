import { useEffect, useMemo, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { AlertTriangle, SlidersHorizontal } from 'lucide-react'
import { api } from '../api'
import type { CurrencyCode, StressResponse, ThemeMode } from '../types'
import { chartPalette, fmtPctAsMoney } from '../utils/format'
import { EChart } from './EChart'

const SCENARIO_PRESETS = [
  { id: 'mild', label: 'Mild Rough Patch', desc: '1.3× bumpiness, calm bonds', vol: 1.3, eqb: -0.2, useEqb: true, floor: 0, df: 10 },
  { id: 'rates', label: '2022 Both Fall', desc: '1.8× vol, stocks & bonds +0.60', vol: 1.8, eqb: 0.6, useEqb: true, floor: 0, df: 4 },
  { id: 'panic', label: 'Severe Panic', desc: '2.5× vol, everything sells together', vol: 2.5, eqb: 0.7, useEqb: true, floor: 0.6, df: 3 },
]

export function StressView({
  portfolioId,
  customWeights,
  alpha,
  horizonDays,
  amount,
  currency,
  mode,
  theme,
}: {
  portfolioId: string
  customWeights: Record<string, number> | null
  alpha: number
  horizonDays: number
  amount: number
  currency: CurrencyCode
  mode: 'simple' | 'quant'
  theme: ThemeMode
}) {
  const [volMult, setVolMult] = useState(1.8)
  const [corrFloor, setCorrFloor] = useState(0)
  const [eqBondOverride, setEqBondOverride] = useState(0.6)
  const [useEqBond, setUseEqBond] = useState(true)
  const [tailDf, setTailDf] = useState(4)
  const [selectedEp, setSelectedEp] = useState('bank_stress_2023')
  const [showSliders, setShowSliders] = useState(mode === 'quant')
  const [res, setRes] = useState<StressResponse | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const p = chartPalette(theme)

  useEffect(() => {
    if (mode === 'quant') setShowSliders(true)
  }, [mode])

  useEffect(() => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      setErr(null)
      api
        .stress(
          {
            portfolio_id: customWeights ? undefined : portfolioId,
            weights: customWeights ?? undefined,
            vol_multiplier: volMult,
            correlation_floor: corrFloor > 0 ? corrFloor : null,
            eq_bond_corr_override: useEqBond ? eqBondOverride : null,
            tail_df: tailDf,
            horizon_days: horizonDays,
            alpha,
          },
          ctrl.signal
        )
        .then((d) => setRes(d))
        .catch((e) => {
          if ((e as Error)?.name !== 'AbortError') setErr(e instanceof Error ? e.message : String(e))
        })
    }, 180)
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [portfolioId, customWeights, volMult, corrFloor, eqBondOverride, useEqBond, tailDf, alpha, horizonDays])

  const activeEp = useMemo(() => {
    if (!res) return null
    return res.historical_replays.find((e) => e.id === selectedEp) ?? res.historical_replays[0] ?? null
  }, [res, selectedEp])

  const replayOption: EChartsOption = useMemo(() => {
    if (!activeEp?.available || !activeEp.series) return {}
    return {
      tooltip: { trigger: 'axis', backgroundColor: p.tooltipBg, borderColor: p.tooltipBorder, textStyle: { color: p.tooltipText, fontSize: 12 } },
      legend: { right: 0, top: 0, textStyle: { color: p.sub, fontSize: 11 } },
      grid: { left: 48, right: 20, top: 30, bottom: 28 },
      xAxis: { type: 'category', data: activeEp.series.map((s) => s.date), axisLabel: { color: p.sub, fontSize: 10.5 } },
      yAxis: { type: 'value', axisLabel: { color: p.sub, formatter: '{value}%', fontSize: 10.5 }, splitLine: { lineStyle: { color: p.grid } } },
      series: [
        { name: 'Gain / Loss %', type: 'line', showSymbol: false, data: activeEp.series.map((s) => s.cum_pct), itemStyle: { color: p.brand }, lineStyle: { color: p.brand, width: 2.2 } },
        { name: 'Drop From Peak %', type: 'line', showSymbol: false, data: activeEp.series.map((s) => s.dd_pct), itemStyle: { color: p.coral }, lineStyle: { color: p.coral, width: 1.5 }, areaStyle: { color: theme === 'dark' ? 'rgba(244,63,94,0.16)' : 'rgba(235,91,60,0.12)' } },
      ],
    }
  }, [activeEp, p, theme])

  const decompOption: EChartsOption = useMemo(() => {
    if (!res) return {}
    const d = res.custom_shock.decomposition_pct_of_var
    return {
      tooltip: { trigger: 'axis', backgroundColor: p.tooltipBg, borderColor: p.tooltipBorder, textStyle: { color: p.tooltipText, fontSize: 12 } },
      grid: { left: 48, right: 20, top: 24, bottom: 38 },
      xAxis: {
        type: 'category',
        data: ['Normal Guess', '+ Bigger Swings', '+ Hedges Fail', '+ Fat Tails', '+ Combined', 'Stressed Risk'],
        axisLabel: { color: p.sub, fontSize: 10.5, interval: 0 },
      },
      yAxis: { type: 'value', axisLabel: { color: p.sub, formatter: '{value}%', fontSize: 10.5 }, splitLine: { lineStyle: { color: p.grid } } },
      series: [
        {
          type: 'bar',
          barMaxWidth: 42,
          data: [
            { value: d.baseline_normal_var_pct, itemStyle: { color: p.slate } },
            { value: d.vol_shock_delta_pp, itemStyle: { color: p.amber } },
            { value: d.corr_shock_delta_pp, itemStyle: { color: p.violet } },
            { value: d.fat_tail_delta_pp, itemStyle: { color: p.blue } },
            { value: d.interaction_delta_pp, itemStyle: { color: p.brand } },
            { value: res.custom_shock.stressed.var_pct, itemStyle: { color: p.coral } },
          ].map((x) => ({ ...x, itemStyle: { ...x.itemStyle, borderRadius: [6, 6, 0, 0] } })),
        },
      ],
    }
  }, [res, p])

  return (
    <div className="space-y-6">
      {err && <div className="rounded-xl border border-[var(--accent-coral)]/30 bg-[var(--accent-coral-soft)] p-3 text-xs text-[var(--accent-coral)]">{err}</div>}

      {/* Historical Sector Crash Replays (Primary First!) */}
      <section className="card rounded-2xl p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Tap a Real Past Crash (Including Sector-Only Shocks)
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">
          Try comparing <b>Banks + Bonds</b> vs. <b>AI &amp; Tech</b> inside <b>2023 Bank Panic</b> vs. <b>2022 Inflation</b> — industries behave totally differently!
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 mb-5">
          {(res?.historical_replays ?? []).map((ep) => {
            const active = selectedEp === ep.id
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => setSelectedEp(ep.id)}
                className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)]'
                    : 'border-[var(--border-card)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className={`text-xs font-semibold ${active ? 'text-[var(--brand)]' : 'text-[var(--text-primary)]'}`}>
                  {ep.label}
                </div>
                {ep.sector_tag && (
                  <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">{ep.sector_tag}</div>
                )}
              </button>
            )
          })}
        </div>

        {activeEp && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{activeEp.note}</p>
            {activeEp.excluded_tickers.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--accent-amber)]/30 bg-[var(--accent-amber-soft)] px-3 py-2 text-xs text-[var(--accent-amber)]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Excluded (no trading history yet): <b>{activeEp.excluded_tickers.join(', ')}</b>. Remaining holdings rebalanced proportionally.</span>
              </div>
            )}
            {activeEp.available ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="card-subtle rounded-xl p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Biggest Drop (Peak → Low)</div>
                    <div className="text-xl font-bold text-[var(--accent-coral)] tabular-nums mt-0.5">
                      {fmtPctAsMoney(activeEp.max_drawdown_pct ?? 0, amount, currency)}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">{activeEp.max_drawdown_pct?.toFixed(1)}%</div>
                  </div>
                  <div className="card-subtle rounded-xl p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Total Over Episode</div>
                    <div className={`text-xl font-bold tabular-nums mt-0.5 ${(activeEp.total_return_pct ?? 0) >= 0 ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'}`}>
                      {fmtPctAsMoney(activeEp.total_return_pct ?? 0, amount, currency)}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                      {(activeEp.total_return_pct ?? 0) >= 0 ? '+' : ''}{activeEp.total_return_pct?.toFixed(1)}%
                    </div>
                  </div>
                  <div className="card-subtle rounded-xl p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Worst Single Day</div>
                    <div className="text-xl font-bold text-[var(--accent-coral)] tabular-nums mt-0.5">
                      {fmtPctAsMoney(activeEp.worst_day_pct ?? 0, amount, currency)}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{activeEp.worst_day_date}</div>
                  </div>
                  <div className="card-subtle rounded-xl p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">99% VaR Surprises</div>
                    <div className="text-xl font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {activeEp.naive_var99_breaches ?? '—'}{' '}
                      <span className="text-xs font-normal text-[var(--text-muted)]">(exp. {activeEp.expected_var99_breaches?.toFixed(1)})</span>
                    </div>
                  </div>
                </div>
                <EChart option={replayOption} height={275} />
              </>
            ) : (
              <div className="py-8 text-center text-sm text-[var(--text-muted)]">{activeEp.message}</div>
            )}
          </div>
        )}
      </section>

      {/* What-If Simulator (Simple 1-Click Presets + Optional Sliders) */}
      <section className="card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[var(--brand)]" />
              What-If Stress Test
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Pick a storm preset or tweak individual assumptions.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowSliders((v) => !v)}
            className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {showSliders ? 'Hide Fine Sliders' : 'Customize Sliders'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-5">
          {SCENARIO_PRESETS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setVolMult(sc.vol)
                setEqBondOverride(sc.eqb)
                setUseEqBond(sc.useEqb)
                setCorrFloor(sc.floor)
                setTailDf(sc.df)
              }}
              className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3.5 py-2 text-left hover:border-[var(--brand)] transition cursor-pointer"
            >
              <div className="text-xs font-semibold text-[var(--text-primary)]">{sc.label}</div>
              <div className="text-[10.5px] text-[var(--text-muted)]">{sc.desc}</div>
            </button>
          ))}
        </div>

        {showSliders && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <div className="card-subtle rounded-xl p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Swing Multiplier</span>
                <span className="font-mono font-semibold text-[var(--accent-amber)]">{volMult.toFixed(1)}×</span>
              </div>
              <input type="range" min={0.8} max={3.5} step={0.1} value={volMult} aria-label="Swing multiplier" onChange={(e) => setVolMult(Number(e.target.value))} className="w-full" />
            </div>
            <div className="card-subtle rounded-xl p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] cursor-pointer">
                  <input type="checkbox" checked={useEqBond} onChange={(e) => setUseEqBond(e.target.checked)} className="accent-[var(--brand)]" />
                  Stock–Bond Corr
                </label>
                <span className="font-mono font-semibold text-[var(--accent-violet)]">{useEqBond ? eqBondOverride.toFixed(2) : 'off'}</span>
              </div>
              <input type="range" min={-0.8} max={0.9} step={0.05} disabled={!useEqBond} value={eqBondOverride} aria-label="Stock bond correlation override" onChange={(e) => setEqBondOverride(Number(e.target.value))} className="w-full disabled:opacity-40" />
            </div>
            <div className="card-subtle rounded-xl p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Contagion Floor</span>
                <span className="font-mono font-semibold text-[var(--accent-blue)]">{corrFloor > 0 ? `≥ ${corrFloor.toFixed(2)}` : 'off'}</span>
              </div>
              <input type="range" min={0} max={0.9} step={0.05} value={corrFloor} aria-label="Contagion correlation floor" onChange={(e) => setCorrFloor(Number(e.target.value))} className="w-full" />
            </div>
            <div className="card-subtle rounded-xl p-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Tail Shape (df)</span>
                <span className="font-mono font-semibold text-[var(--accent-coral)]">{tailDf >= 25 ? 'Normal' : `df=${tailDf}`}</span>
              </div>
              <input type="range" min={3} max={30} step={1} value={tailDf} aria-label="Tail shape degrees of freedom (left is fatter crashes, right is normal)" onChange={(e) => setTailDf(Number(e.target.value))} className="w-full" />
              <div className="flex justify-between text-[9.5px] text-[var(--text-muted)]">
                <span>← Fatter crashes</span>
                <span>Normal →</span>
              </div>
            </div>
          </div>
        )}

        {res && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-4 space-y-3">
              <div className="card-subtle rounded-xl p-4">
                <div className="text-[11px] text-[var(--text-muted)]">Calm Bad Day (250d Gaussian VaR)</div>
                <div className="text-2xl font-bold tabular-nums text-[var(--text-primary)] mt-1">
                  {fmtPctAsMoney(-res.custom_shock.baseline_normal.var_pct, amount, currency)}
                </div>
              </div>
              <div className="card-subtle rounded-xl p-4 border-[var(--accent-coral)]/40">
                <div className="text-[11px] font-semibold text-[var(--accent-coral)]">Stressed Bad Day ({Math.round((1 - alpha) * 1000) / 10}% VaR)</div>
                <div className="text-2xl font-bold tabular-nums text-[var(--accent-coral)] mt-1">
                  {fmtPctAsMoney(-res.custom_shock.stressed.var_pct, amount, currency)}{' '}
                  <span className="text-xs font-medium opacity-80">({res.custom_shock.stressed.var_multiplier.toFixed(1)}× worse)</span>
                </div>
              </div>
            </div>
            <div className="lg:col-span-8">
              <EChart option={decompOption} height={225} />
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
