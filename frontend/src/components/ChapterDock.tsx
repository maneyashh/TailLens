import { useEffect, useState } from 'react'

const QUICK_MIXES = [
  { id: 'all_weather', short: 'Balanced' },
  { id: 'classic_60_40', short: '60/40' },
  { id: 'banking_bonds', short: 'Banks' },
  { id: 'ai_tech_heavy', short: 'AI & Tech' },
]

/** Floating bottom glass dock (appears only after scrolling) for effortless mix-switching & chapter jumps. */
export function ChapterDock({
  portfolioId,
  isCustom,
  onSelectStarter,
  onJump,
}: {
  portfolioId: string
  isCustom: boolean
  onSelectStarter: (id: string) => void
  onJump: (sectionId: string) => void
}) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      const distFromBottom =
        document.documentElement.scrollHeight - (window.scrollY + window.innerHeight)
      setVisible(window.scrollY > 360 && distFromBottom > 110)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (!visible) return null

  return (
    <div
      className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-30 hidden md:flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-header)] backdrop-blur-2xl px-2 py-1 opacity-90 hover:opacity-100 transition-opacity no-print animate-fade-up"
      style={{ boxShadow: 'var(--shadow-dock)' }}
    >
      <div className="flex items-center gap-0.5 pr-2 border-r border-[var(--border-card)]">
        {QUICK_MIXES.map((m) => {
          const active = !isCustom && portfolioId === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectStarter(m.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--brand-soft)] text-[var(--brand)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m.short}
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-0.5 pl-1">
        {[
          { id: 'section-top', label: '01 Check' },
          { id: 'section-sleep', label: '02 Sleep' },
          { id: 'section-crashes', label: '03 Crashes' },
          { id: 'section-cushion', label: '04 Cushion' },
          { id: 'section-break', label: '05 Stress' },
        ].map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => onJump(ch.id)}
            className="px-2.5 py-1 rounded-full text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer whitespace-nowrap"
          >
            {ch.label}
          </button>
        ))}
      </div>
    </div>
  )
}
