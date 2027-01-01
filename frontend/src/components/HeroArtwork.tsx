/** James Turrell / Apple keynote-inspired luminous astronomical horizon rings. */
export function HeroArtwork({ theme }: { theme: 'calm' | 'breezy' | 'waves' | 'choppy' | 'stormy' }) {
  const pal = {
    calm: { ring: '#6ee7b7', arc: '#34d399', spark: '#ffd166' },
    breezy: { ring: '#7dd3fc', arc: '#38bdf8', spark: '#ffd166' },
    waves: { ring: '#a5b4fc', arc: '#60a5fa', spark: '#fb923c' },
    choppy: { ring: '#d8b4fe', arc: '#c084fc', spark: '#ff6b81' },
    stormy: { ring: '#fda4af', arc: '#fb7185', spark: '#fb923c' },
  }[theme]

  const radii = theme === 'calm' ? [220, 290, 360, 440] : theme === 'choppy' || theme === 'stormy' ? [180, 240, 315, 405] : [205, 270, 340, 420]

  return (
    <div className="pointer-events-none absolute inset-x-0 -top-24 h-[520px] overflow-x-clip -z-10" aria-hidden="true">
    <svg
      viewBox="0 0 1100 520"
      preserveAspectRatio="xMidYMid slice"
      className="absolute top-0 left-1/2 -translate-x-1/2 w-[125%] max-w-[1440px] h-[520px] opacity-60 prism-pulse"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="turrell-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pal.arc} stopOpacity="0.18" />
          <stop offset="55%" stopColor={pal.ring} stopOpacity="0.06" />
          <stop offset="100%" stopColor={pal.ring} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="turrell-arc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="45%" stopColor={pal.ring} stopOpacity="0.30" />
          <stop offset="100%" stopColor={pal.spark} stopOpacity="0.12" />
        </linearGradient>
      </defs>

      <circle cx="550" cy="240" r="320" fill="url(#turrell-core)" />

      {radii.map((r, i) => (
        <ellipse
          key={i}
          cx="550"
          cy="260"
          rx={r * 1.48}
          ry={r * 0.62}
          fill="none"
          stroke="url(#turrell-arc)"
          strokeWidth={i === 1 ? 1.15 : 0.7}
          strokeOpacity={0.34 - i * 0.065}
          transform={`rotate(${-6 + i * 3} 550 260)`}
        />
      ))}

      {/* Minimal star point marking the rare tail horizon in open sky */}
      <circle cx="712" cy="128" r="3" fill={pal.spark} fillOpacity="0.9" />
      <circle cx="712" cy="128" r="14" fill="none" stroke={pal.spark} strokeWidth="0.7" strokeOpacity="0.4" />
    </svg>
    </div>
  )
}
