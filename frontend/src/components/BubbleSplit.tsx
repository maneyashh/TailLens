import { useState } from 'react'
import type { SectorExposure } from '../types'

// Refined gallery-grade jewel tones (top highlight -> deep body)
const ORB_PALETTES = [
  { hi: '#7dd3fc', mid: '#0ea5e9', deep: '#0369a1', dot: '#38bdf8' },
  { hi: '#6ee7b7', mid: '#10b981', deep: '#047857', dot: '#34d399' },
  { hi: '#fcd34d', mid: '#f59e0b', deep: '#b45309', dot: '#fbbf24' },
  { hi: '#d8b4fe', mid: '#a855f7', deep: '#6b21a8', dot: '#c084fc' },
]

const RISK_HERO_PALETTE = { hi: '#fecdd3', mid: '#f43f5e', deep: '#9f1239', dot: '#fb7185' }

const SHORT_SECTOR: Record<string, string> = {
  'Corporate Bonds': 'Corp. Bonds',
  'Gold & Commodities': 'Gold & Raw',
  'Broad Market': 'US Market',
  'Safe Bonds': 'Safe Bonds',
  'Long Bonds': 'Long Bonds',
  'Tech & AI': 'AI & Tech',
}

function OrbCluster({
  idPrefix,
  title,
  subtitle,
  items,
  mode,
}: {
  idPrefix: string
  title: string
  subtitle: string
  items: SectorExposure[]
  mode: 'money' | 'risk'
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  const top = [...items]
    .filter((x) => (mode === 'money' ? x.money_pct : x.risk_pct) >= 2)
    .sort((a, b) => (mode === 'money' ? b.money_pct - a.money_pct : b.risk_pct - a.risk_pct))
    .slice(0, 4)

  const layout = [
    { cx: 120, cy: 112, maxR: 72 },
    { cx: 222, cy: 148, maxR: 47 },
    { cx: 212, cy: 64, maxR: 35 },
    { cx: 56, cy: 170, maxR: 29 },
  ]

  return (
    <div className="flex flex-col items-center text-center">
      <div className="text-[13px] font-semibold text-[var(--text-primary)]">{title}</div>
      <div className="text-[11px] text-[var(--text-muted)] mb-2">{subtitle}</div>
      <svg viewBox="0 0 280 218" className="w-full max-w-[295px] overflow-visible" aria-label={title}>
        <defs>
          {top.map((s, idx) => {
            const pal = mode === 'risk' && idx === 0 ? RISK_HERO_PALETTE : ORB_PALETTES[idx % ORB_PALETTES.length]
            return (
              <radialGradient key={`${idPrefix}-g-${idx}`} id={`${idPrefix}-orb-${idx}`} cx="34%" cy="28%" r="72%">
                <stop offset="0%" stopColor={pal.hi} stopOpacity="0.96" />
                <stop offset="52%" stopColor={pal.mid} stopOpacity="0.90" />
                <stop offset="100%" stopColor={pal.deep} stopOpacity="0.95" />
              </radialGradient>
            )
          })}
          <filter id={`${idPrefix}-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {top.map((s, idx) => {
          const pct = Math.max(0, mode === 'money' ? s.money_pct : s.risk_pct)
          const r = Math.max(21, Math.min(layout[idx]?.maxR ?? 28, Math.sqrt(pct / 100) * 86))
          const slot = layout[idx] ?? { cx: 140, cy: 108 }
          const pal = mode === 'risk' && idx === 0 ? RISK_HERO_PALETTE : ORB_PALETTES[idx % ORB_PALETTES.length]
          const shortName = SHORT_SECTOR[s.sector] ?? s.sector
          const isActive = hovered === s.sector
          const dim = hovered !== null && !isActive

          return (
            <g
              key={s.sector}
              onMouseEnter={() => setHovered(s.sector)}
              onMouseLeave={() => setHovered(null)}
              style={{
                opacity: dim ? 0.42 : 1,
                transition: 'opacity 0.22s ease, transform 0.3s cubic-bezier(.22,1,.36,1)',
                transformOrigin: `${slot.cx}px ${slot.cy}px`,
                transform: isActive ? 'scale(1.06)' : 'scale(1)',
                cursor: 'pointer',
              }}
            >
              {/* Soft outer ambient halo */}
              <circle cx={slot.cx} cy={slot.cy} r={r + 4} fill={pal.mid} fillOpacity={isActive ? 0.28 : 0.12} filter={`url(#${idPrefix}-glow)`} />
              {/* Main luminous glass orb */}
              <circle
                cx={slot.cx}
                cy={slot.cy}
                r={r}
                fill={`url(#${idPrefix}-orb-${idx})`}
                stroke="var(--bg-surface)"
                strokeWidth="2.5"
                style={{ transition: 'r 0.4s cubic-bezier(.22,1,.36,1)' }}
              />
              {/* Delicate specular highlight arc */}
              <ellipse
                cx={slot.cx - r * 0.26}
                cy={slot.cy - r * 0.32}
                rx={r * 0.34}
                ry={r * 0.16}
                fill="#FFFFFF"
                fillOpacity="0.22"
                transform={`rotate(-28 ${slot.cx - r * 0.26} ${slot.cy - r * 0.32})`}
              />
              <text
                x={slot.cx}
                y={slot.cy - (r >= 34 ? 2 : -4)}
                textAnchor="middle"
                fill="#FFFFFF"
                className="font-display"
                fontSize={r >= 52 ? '30' : r >= 34 ? '21' : '15'}
                fontWeight="400"
              >
                {pct.toFixed(0)}%
              </text>
              {r >= 30 && (
                <text
                  x={slot.cx}
                  y={slot.cy + (r >= 52 ? 15 : 12)}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.90)"
                  fontSize={r >= 52 ? '10.5' : '8.5'}
                  fontWeight="500"
                >
                  {shortName}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1.5 mt-1">
        {top.map((s, idx) => {
          const pct = Math.max(0, mode === 'money' ? s.money_pct : s.risk_pct)
          const pal = mode === 'risk' && idx === 0 ? RISK_HERO_PALETTE : ORB_PALETTES[idx % ORB_PALETTES.length]
          return (
            <span
              key={s.sector}
              onMouseEnter={() => setHovered(s.sector)}
              onMouseLeave={() => setHovered(null)}
              className={`inline-flex items-center gap-1.5 text-[11px] cursor-pointer transition ${
                hovered === s.sector ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pal.dot, boxShadow: `0 0 8px ${pal.dot}80` }} />
              {SHORT_SECTOR[s.sector] ?? s.sector} <b className="tabular-nums">{pct.toFixed(0)}%</b>
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function BubbleSplit({ sectors }: { sectors: SectorExposure[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
      <OrbCluster
        idPrefix="money"
        title="Where You Put Your Money"
        subtitle="Capital split across assets"
        items={sectors}
        mode="money"
      />
      <OrbCluster
        idPrefix="risk"
        title="Where the Waves Come From"
        subtitle="True share of daily turbulence"
        items={sectors}
        mode="risk"
      />
    </div>
  )
}
