import { useEffect, useMemo, useState } from 'react'
import type { EChartsOption, LineSeriesOption } from 'echarts'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { CrashPathData, CurrencyCode, ThemeMode } from '../types'
import { chartPalette, fmtAmount } from '../utils/format'
import { EChart } from './EChart'

const PEER_COLORS: Record<string, string> = {
  all_weather: '#059669',
  classic_60_40: '#0284C7',
  banking_bonds: '#D97706',
  ai_tech_heavy: '#7C3AED',
}

/** Living racing mountain replay: Peak -> Trough -> Recovery with Play ▶ & scrubber. */
export function CrashReplayChart({
  path,
  label,
  totalAmount,
  currency,
  theme,
}: {
  path: CrashPathData
  label: string
  totalAmount: number
  currency: CurrencyCode
  theme: ThemeMode
}) {
  const totalFrames = path.dates.length
  const [frame, setFrame] = useState<number>(totalFrames)
  const [playing, setPlaying] = useState<boolean>(false)
  const p = chartPalette(theme)

  // Reset to full path whenever user switches crash episode or portfolio
  useEffect(() => {
    setPlaying(false)
    setFrame(path.dates.length)
  }, [path])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setFrame((f) => {
        if (f >= totalFrames) {
          setPlaying(false)
          return totalFrames
        }
        return f + 1
      })
    }, 45)
    return () => window.clearInterval(timer)
  }, [playing, totalFrames])

  const peerColors: Record<string, string> = useMemo(
    () =>
      theme === 'dark'
        ? {
            all_weather: '#34d399',
            classic_60_40: '#38bdf8',
            banking_bonds: '#fbbf24',
            ai_tech_heavy: '#c084fc',
          }
        : PEER_COLORS,
    [theme]
  )

  const scaledCurrent = useMemo(
    () => path.current.map((v) => Math.round((v / 100) * totalAmount)),
    [path.current, totalAmount]
  )

  const scaledPeers = useMemo(
    () =>
      Object.entries(path.peers)
        .filter(([pid]) => pid === 'all_weather' || pid === 'classic_60_40' || pid === 'ai_tech_heavy' || pid === 'banking_bonds')
        .map(([pid, peer]) => ({
          pid,
          label: peer.label,
          values: peer.values.map((v) => Math.round((v / 100) * totalAmount)),
        })),
    [path.peers, totalAmount]
  )

  const count = Math.max(2, frame)
  const curMoneyNow = scaledCurrent[Math.min(frame - 1, totalFrames - 1)] ?? Math.round(totalAmount)
  const curDateNow = path.dates[Math.min(frame - 1, totalFrames - 1)] ?? ''

  const option: EChartsOption = useMemo(() => {
    const lineSeries: LineSeriesOption[] = [
      {
        name: `${label} (You)`,
        type: 'line',
        showSymbol: false,
        smooth: 0.15,
        data: scaledCurrent.slice(0, count),
        itemStyle: { color: p.coral },
        lineStyle: { color: p.coral, width: 2.6 },
        areaStyle: {
          color: theme === 'dark' ? 'rgba(244,63,94,0.14)' : 'rgba(224,82,60,0.10)',
        },
        z: 10,
      },
      ...scaledPeers.map((peer): LineSeriesOption => ({
        name: peer.label,
        type: 'line',
        showSymbol: false,
        smooth: 0.15,
        data: peer.values.slice(0, count),
        itemStyle: { color: peerColors[peer.pid] ?? p.slate },
        lineStyle: { color: peerColors[peer.pid] ?? p.slate, width: 1.5, type: 'dashed', opacity: 0.78 },
      })),
    ]

    return {
      animation: false,
      tooltip: {
        trigger: 'axis',
        backgroundColor: p.tooltipBg,
        borderColor: p.tooltipBorder,
        textStyle: { color: p.tooltipText, fontSize: 11.5 },
        valueFormatter: (v: unknown) => {
          const n = Number(v)
          return Number.isFinite(n) ? fmtAmount(n, currency) : '—'
        },
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: p.sub, fontSize: 10.5 },
      },
      grid: { left: 70, right: 20, top: 34, bottom: 30 },
      xAxis: {
        type: 'category',
        data: path.dates,
        axisLabel: { color: p.sub, fontSize: 10, hideOverlap: true, margin: 10 },
        axisLine: { lineStyle: { color: p.axis } },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { color: p.sub, fontSize: 10, formatter: (val: number) => fmtAmount(val, currency) },
        splitLine: { lineStyle: { color: p.grid } },
      },
      series: lineSeries,
    }
  }, [path.dates, label, count, scaledCurrent, scaledPeers, peerColors, currency, theme, p])

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (frame >= totalFrames) setFrame(2)
              setPlaying((v) => !v)
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-page)] px-3 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
          >
            {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {playing ? 'Pause' : 'Play Replay'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setFrame(totalFrames)
            }}
            aria-label="Reset replay to full timeline"
            className="p-1.5 rounded-full border border-[var(--border-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
        <div className="text-xs tabular-nums text-[var(--text-secondary)]">
          <span className="font-mono">{curDateNow}</span> · <b>{fmtAmount(curMoneyNow, currency)}</b>
        </div>
      </div>

      <EChart option={option} height={225} />

      <div className="flex items-center gap-3 px-1">
        <span className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap">{path.dates[0]}</span>
        <input
          type="range"
          min={2}
          max={totalFrames}
          value={frame}
          aria-label="Scrub crash timeline"
          onChange={(e) => {
            setPlaying(false)
            setFrame(Number(e.target.value))
          }}
          className="flex-1"
        />
        <span className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap">
          {path.dates[totalFrames - 1]}
        </span>
      </div>
    </div>
  )
}
