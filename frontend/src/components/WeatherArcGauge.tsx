/** Expressive glowing Calm -> Wild semicircle weather gauge with comparison ghost dots. */
export function WeatherArcGauge({
  score,
  label,
  markers,
}: {
  score: number
  label: string
  markers?: Record<string, { label: string; arc_score: number }>
}) {
  const cx = 140
  const cy = 122
  const r = 96

  // Convert 0..100 score to point along upper semicircle (180 deg -> 0 deg)
  const pt = (s: number, rad = r) => {
    const clamped = Math.max(2, Math.min(98, s))
    const angle = Math.PI * (1 - clamped / 100)
    return {
      x: cx + rad * Math.cos(angle),
      y: cy - rad * Math.sin(angle),
    }
  }

  const active = pt(score)
  const ghostList = markers
    ? Object.entries(markers)
        .filter(([k]) => k === 'all_weather' || k === 'ai_tech_heavy')
        .map(([k, v]) => ({
          key: k,
          ...v,
          pos: pt(v.arc_score),
          lblPos: pt(v.arc_score, r + 24),
          tooClose: Math.abs(v.arc_score - score) < 9,
        }))
    : []

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 280 148" className="w-full max-w-[290px] overflow-visible" aria-label={`Bumpiness meter: ${label}`}>
        <defs>
          <linearGradient id="tl-arc-grad" x1="28" y1="122" x2="252" y2="122" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="48%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#FB7185" />
          </linearGradient>
        </defs>

        {/* Soft background track */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Active glowing gradient arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="url(#tl-arc-grad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeOpacity="0.92"
        />

        {/* Subtle reference ghost markers */}
        {ghostList.map((g) => (
          <g key={g.key}>
            <circle cx={g.pos.x} cy={g.pos.y} r="4" fill="rgba(255,255,255,0.45)" stroke="rgba(255,255,255,0.8)" strokeWidth="1" />
            {!g.tooClose && (
              <text
                x={g.lblPos.x}
                y={g.lblPos.y}
                textAnchor="middle"
                fill="rgba(255,255,255,0.8)"
                fontSize="9.5"
                fontWeight="500"
              >
                {g.key === 'all_weather' ? 'Balanced' : 'AI & Tech'}
              </text>
            )}
          </g>
        ))}

        {/* Current mix indicator dot */}
        <circle
          cx={active.x}
          cy={active.y}
          r="13"
          fill="rgba(255,255,255,0.24)"
          style={{ transition: 'cx 0.45s cubic-bezier(.22,1,.36,1), cy 0.45s cubic-bezier(.22,1,.36,1)' }}
        />
        <circle
          cx={active.x}
          cy={active.y}
          r="7"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeOpacity="0.2"
          strokeWidth="2"
          style={{ transition: 'cx 0.45s cubic-bezier(.22,1,.36,1), cy 0.45s cubic-bezier(.22,1,.36,1)' }}
        />

        {/* Center label */}
        <text x={cx} y={cy - 22} textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="700">
          {label}
        </text>
        <text x={cx} y={cy - 4} textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="11">
          Typical Bumpiness Meter
        </text>

        {/* End captions */}
        <text x={cx - r} y={cy + 20} textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="10.5">
          Calm
        </text>
        <text x={cx + r} y={cy + 20} textAnchor="middle" fill="rgba(255,255,255,0.75)" fontSize="10.5">
          Wild
        </text>
      </svg>
    </div>
  )
}
