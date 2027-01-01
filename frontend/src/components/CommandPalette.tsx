import { useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, BookOpen, Command, Landmark, Search, Upload, Waves, X, Zap } from 'lucide-react'
import { api } from '../api'
import type { AliasSearchResult } from '../types'

interface PaletteAction {
  id: string
  group: string
  label: string
  sublabel?: string
  icon: typeof Search
  run: () => void
}

/** Linear-style Ctrl+K / Cmd+K quick launcher to unlock every TailLens superpower in 1 keystroke. */
export function CommandPalette({
  open,
  onClose,
  onSelectPreset,
  onAddStock,
  onJumpCrash,
  onOpenBreakIt,
  onOpenCushion,
  onOpenSaved,
  onOpenMethodology,
  onTriggerCsv,
}: {
  open: boolean
  onClose: () => void
  onSelectPreset: (id: string) => void
  onAddStock: (ticker: string, label: string) => void
  onJumpCrash: (epId: string) => void
  onOpenBreakIt: () => void
  onOpenCushion: () => void
  onOpenSaved: () => void
  onOpenMethodology: () => void
  onTriggerCsv: () => void
}) {
  const [query, setQuery] = useState('')
  const [stockMatches, setStockMatches] = useState<AliasSearchResult[]>([])
  const [activeIndex, setActiveIndex] = useState<number>(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setStockMatches([])
    setActiveIndex(0)
    window.setTimeout(() => inputRef.current?.focus(), 20)
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (!q) {
      setStockMatches([])
      return
    }
    const ctrl = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.searchAssets(q, 5, ctrl.signal)
        setStockMatches(res.results)
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') setStockMatches([])
      }
    }, 100)
    return () => {
      ctrl.abort()
      window.clearTimeout(timer)
    }
  }, [query, open])

  const baseActions: PaletteAction[] = useMemo(
    () => [
      { id: 'p_bal', group: 'Switch Mix', label: 'Balanced Mix', sublabel: 'Stocks, bonds, inflation protection & gold', icon: Waves, run: () => onSelectPreset('all_weather') },
      { id: 'p_6040', group: 'Switch Mix', label: 'Classic 60/40', sublabel: 'US stocks + long govt bonds', icon: Waves, run: () => onSelectPreset('classic_60_40') },
      { id: 'p_bank', group: 'Switch Mix', label: 'Banks + Bonds', sublabel: 'Financials + corporate bonds', icon: Landmark, run: () => onSelectPreset('banking_bonds') },
      { id: 'p_ai', group: 'Switch Mix', label: 'AI & Tech', sublabel: 'Chips, software & Nasdaq growth', icon: Zap, run: () => onSelectPreset('ai_tech_heavy') },
      { id: 'a_cushion', group: 'Power Tools', label: 'Test Adding a Cushion', sublabel: 'Shift 0–40% into Cash-Like Bonds or Gold', icon: Waves, run: onOpenCushion },
      { id: 'a_break', group: 'Power Tools', label: 'Break This Mix (What-If Stress)', sublabel: '2022 Both Fall · Swings Double · Panic', icon: Zap, run: onOpenBreakIt },
      { id: 'a_csv', group: 'Power Tools', label: 'Upload Your CSV Spreadsheet', sublabel: 'Analyze your real holdings file locally', icon: Upload, run: onTriggerCsv },
      { id: 'a_saved', group: 'Power Tools', label: 'Open Saved Mixes & Compare', sublabel: 'Side-by-side comparison in browser', icon: Bookmark, run: onOpenSaved },
      { id: 'a_method', group: 'Power Tools', label: 'Methodology & Benchmarks', sublabel: '7 models, FZ0, blind spots, Synthetic Lab', icon: BookOpen, run: onOpenMethodology },
      { id: 'c_2023', group: 'Jump to Crash', label: '2023 Bank Panic', sublabel: 'Banks −4.2% vs. AI & Tech +18.3%', icon: Landmark, run: () => onJumpCrash('bank_stress_2023') },
      { id: 'c_2024', group: 'Jump to Crash', label: 'Aug 2024 Yen Shock', sublabel: 'Fastest volatility spike since 2020', icon: Zap, run: () => onJumpCrash('yen_unwind_2024') },
      { id: 'c_2022', group: 'Jump to Crash', label: '2022 Rate Flip', sublabel: 'Stocks & bonds fell together', icon: Waves, run: () => onJumpCrash('inflation_2022') },
      { id: 'c_2020', group: 'Jump to Crash', label: '2020 Pandemic Freeze', sublabel: 'Fastest drop & dash for cash', icon: Waves, run: () => onJumpCrash('covid_2020') },
    ],
    [onSelectPreset, onOpenCushion, onOpenBreakIt, onTriggerCsv, onOpenSaved, onOpenMethodology, onJumpCrash]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return baseActions
    return baseActions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        (a.sublabel ?? '').toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    )
  }, [baseActions, query])

  const totalItems = stockMatches.length + filtered.length

  useEffect(() => {
    setActiveIndex(0)
  }, [query, stockMatches.length, filtered.length])

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-pal-idx="${activeIndex}"]`) as HTMLElement | null
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const executeActive = (idx: number) => {
    if (idx < stockMatches.length) {
      const s = stockMatches[idx]
      onAddStock(s.ticker, s.label)
      onClose()
      return
    }
    const item = filtered[idx - stockMatches.length]
    if (item) {
      item.run()
      onClose()
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-card)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && totalItems > 0) {
                e.preventDefault()
                setActiveIndex((i) => (i + 1) % totalItems)
              } else if (e.key === 'ArrowUp' && totalItems > 0) {
                e.preventDefault()
                setActiveIndex((i) => (i - 1 + totalItems) % totalItems)
              } else if (e.key === 'Enter' && totalItems > 0) {
                e.preventDefault()
                executeActive(activeIndex)
              }
            }}
            placeholder='Jump anywhere, or add "Apple", "Nvidia", "HDFC", "Gold"...'
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {stockMatches.length > 0 && (
            <div className="pb-1.5 mb-1.5 border-b border-[var(--border-card)]">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Add to Your Mix
              </div>
              {stockMatches.map((s, si) => (
                <button
                  key={s.ticker}
                  data-pal-idx={si}
                  type="button"
                  onMouseEnter={() => setActiveIndex(si)}
                  onClick={() => executeActive(si)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left cursor-pointer ${
                    activeIndex === si ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium text-[var(--text-primary)]">{s.label}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {s.sector} · <span className="font-mono">{s.ticker}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                    {s.offline ? 'Add' : 'Add Live'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 && stockMatches.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">No matching command or stock.</div>
          ) : (
            filtered.map((item, fi) => {
              const idx = stockMatches.length + fi
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  data-pal-idx={idx}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeActive(idx)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left cursor-pointer transition ${
                    activeIndex === idx ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">{item.label}</div>
                      {item.sublabel && (
                        <div className="text-[10.5px] text-[var(--text-muted)] truncate">{item.sublabel}</div>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0 ml-2">{item.group}</span>
                </button>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--border-card)] bg-[var(--bg-subtle)] text-[10.5px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" /> ↑↓ navigate · Enter select · Esc close
          </span>
          <span>Zero API key required for presets</span>
        </div>
      </div>
    </div>
  )
}
