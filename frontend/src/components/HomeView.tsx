import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Clock,
  Landmark,
  Moon,
  Plus,
  Printer,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Waves,
  Zap,
} from 'lucide-react'
import { api } from '../api'
import { useCountUp } from '../hooks/useCountUp'
import type {
  AliasSearchResult,
  CurrencyCode,
  CushionSimResponse,
  HorizonBand,
  SleepLineResult,
  StressResponse,
  ThemeMode,
  WeatherCard,
} from '../types'
import { CURRENCY_PRESETS, fmtAmount, fmtPctAsMoney } from '../utils/format'
import { AiXRayStrip } from './AiXRayStrip'
import { BubbleSplit } from './BubbleSplit'
import { CrashReplayChart } from './CrashReplayChart'
import { HeroArtwork } from './HeroArtwork'
import { HorizonBarcode } from './HorizonBarcode'
import { LiquidCard } from './LiquidCard'
import { WeatherGrid100 } from './WeatherGrid100'

const STARTERS = [
  { id: 'all_weather', label: 'Balanced Mix' },
  { id: 'classic_60_40', label: 'Classic 60/40' },
  { id: 'banking_bonds', label: 'Banks + Bonds' },
  { id: 'ai_tech_heavy', label: 'AI & Tech' },
]

const CRASH_META = [
  { id: 'covid_2020', short: '2020 Freeze', icon: Waves },
  { id: 'inflation_2022', short: '2022 Rate Flip', icon: Sparkles },
  { id: 'bank_stress_2023', short: '2023 Bank Panic', icon: Landmark },
  { id: 'yen_unwind_2024', short: 'Aug 2024 Yen Shock', icon: Zap },
]

const CUSHION_OPTIONS: { ticker: 'SHY' | 'IEF' | 'GLD'; label: string }[] = [
  { ticker: 'SHY', label: 'Cash-Like Bonds' },
  { ticker: 'IEF', label: 'Govt Bonds' },
  { ticker: 'GLD', label: 'Gold' },
]

const STRESS_PRESETS = [
  { id: 'rates', label: '2022 Both Fall', desc: '1.8× swings · stocks & bonds together', vol: 1.8, eqb: 0.6, floor: null as number | null, df: 4 },
  { id: 'double', label: 'Swings Double', desc: '2.0× bumps across everything', vol: 2.0, eqb: null as number | null, floor: null as number | null, df: 6 },
  { id: 'panic', label: 'Severe Panic', desc: '2.5× swings · everything sells together', vol: 2.5, eqb: 0.7, floor: 0.6, df: 3 },
]

const PRIIPS_LABELS = ['', 'Very Low', 'Low', 'Low–Med', 'Medium', 'Med–High', 'High', 'Very High']

const QUICK_ARCHETYPES: { label: string; items: { ticker: string; name: string; share: number }[] }[] = [
  {
    label: 'Big Tech Leaders',
    items: [
      { ticker: 'AAPL', name: 'Apple Inc.', share: 0.3 },
      { ticker: 'NVDA', name: 'NVIDIA Corp.', share: 0.3 },
      { ticker: 'MSFT', name: 'Microsoft Corp.', share: 0.25 },
      { ticker: 'SHY', name: 'Cash-Like Short Bonds', share: 0.15 },
    ],
  },
  {
    label: 'India Leaders',
    items: [
      { ticker: 'HDFCBANK.NS', name: 'HDFC Bank (NSE)', share: 0.35 },
      { ticker: 'TCS.NS', name: 'TCS (NSE)', share: 0.35 },
      { ticker: 'RELIANCE.NS', name: 'Reliance (NSE)', share: 0.3 },
    ],
  },
  {
    label: 'Gold & Treasury',
    items: [
      { ticker: 'GLD', name: 'Gold', share: 0.35 },
      { ticker: 'IEF', name: 'Mid Govt Bonds', share: 0.4 },
      { ticker: 'SPY', name: 'US Big Companies', share: 0.25 },
    ],
  },
]

export function HomeView({
  card,
  portfolioId,
  isCustom,
  amounts,
  appliedCustomWeights,
  tickerNames,
  totalAmount,
  currency,
  theme,
  loading,
  error,
  selectedStormId,
  onSelectStormId,
  editorOpen,
  onSetEditorOpen,
  onSelectStarter,
  onSetTotalScale,
  onUpdateAmount,
  onRemoveHolding,
  onAddHolding,
  onLoadArchetype,
  onApplyCustom,
  onUploadCsv,
  onOpenSave,
  onOpenMethodology,
  onNotify,
}: {
  card: WeatherCard | null
  portfolioId: string
  isCustom: boolean
  amounts: Record<string, number>
  appliedCustomWeights: Record<string, number> | null
  tickerNames: Record<string, string>
  totalAmount: number
  currency: CurrencyCode
  theme: ThemeMode
  loading: boolean
  error: string | null
  selectedStormId: string
  onSelectStormId: (id: string) => void
  editorOpen: boolean
  onSetEditorOpen: (open: boolean) => void
  onSelectStarter: (id: string) => void
  onSetTotalScale: (newTotal: number) => void
  onUpdateAmount: (ticker: string, value: number) => void
  onRemoveHolding: (ticker: string) => void
  onAddHolding: (ticker: string, label: string, defaultAmount: number) => void
  onLoadArchetype: (items: { ticker: string; name: string; share: number }[]) => void
  onApplyCustom: () => void
  onUploadCsv: (file: File) => void
  onOpenSave: () => void
  onOpenMethodology: () => void
  onNotify?: (msg: string) => void
}) {
  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<AliasSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [customAmtText, setCustomAmtText] = useState(String(Math.round(totalAmount)))
  const [horizonYears, setHorizonYears] = useState<number>(5)
  const [sleepDropPct, setSleepDropPct] = useState<number>(15)
  const [liveSleep, setLiveSleep] = useState<SleepLineResult | null>(null)
  const [sleepLoading, setSleepLoading] = useState(false)

  // Explorable "Add a Cushion" state
  const [cushionTicker, setCushionTicker] = useState<'SHY' | 'IEF' | 'GLD'>('SHY')
  const [cushionPct, setCushionPct] = useState<number>(0)
  const [cushionRes, setCushionRes] = useState<CushionSimResponse | null>(null)
  const [cushionLoading, setCushionLoading] = useState(false)
  const [cushionError, setCushionError] = useState<string | null>(null)

  // Inline "Break This Mix" what-if stress state
  const [activeStressId, setActiveStressId] = useState<string | null>(null)
  const [stressRes, setStressRes] = useState<StressResponse | null>(null)
  const [stressLoading, setStressLoading] = useState(false)
  const [stressError, setStressError] = useState<string | null>(null)

  const searchTimer = useRef<number | null>(null)
  const sleepTimer = useRef<number | null>(null)
  const cushionTimer = useRef<number | null>(null)
  const stressAbortRef = useRef<AbortController | null>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setCustomAmtText(String(Math.round(totalAmount)))
  }, [totalAmount])

  useEffect(() => {
    setLiveSleep(card?.sleep_line ?? null)
  }, [card?.portfolio_id, card?.sleep_line])

  useEffect(() => {
    setCushionPct(0)
    setCushionRes(null)
    setCushionError(null)
    setStressRes(null)
    setStressError(null)
    setActiveStressId(null)
    stressAbortRef.current?.abort()
  }, [portfolioId, isCustom, appliedCustomWeights])

  // Plain-English alias search (aborts stale requests)
  useEffect(() => {
    if (!editorOpen) return
    const ctrl = new AbortController()
    if (searchTimer.current) window.clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(async () => {
      setSearching(true)
      try {
        const res = await api.searchAssets(query, 7, ctrl.signal)
        setSearchResults(res.results)
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') setSearchResults([])
      } finally {
        if (!ctrl.signal.aborted) setSearching(false)
      }
    }, 110)
    return () => {
      ctrl.abort()
      if (searchTimer.current) window.clearTimeout(searchTimer.current)
    }
  }, [query, editorOpen])

  // Debounced Sleep-Line calculation using applied weights (never draft keystrokes)
  useEffect(() => {
    if (!card) return
    if (sleepDropPct === 15 && card.sleep_line?.available) {
      setLiveSleep(card.sleep_line)
      return
    }
    const ctrl = new AbortController()
    if (sleepTimer.current) window.clearTimeout(sleepTimer.current)
    sleepTimer.current = window.setTimeout(async () => {
      setSleepLoading(true)
      try {
        const res = await api.sleepCheck(
          {
            portfolio_id: appliedCustomWeights ? undefined : portfolioId,
            weights: appliedCustomWeights ?? undefined,
            sleep_drop_pct: sleepDropPct,
            allow_live: Boolean(appliedCustomWeights),
          },
          ctrl.signal
        )
        setLiveSleep(res.sleep_line)
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') {
          // retain prior reading gracefully
        }
      } finally {
        if (!ctrl.signal.aborted) setSleepLoading(false)
      }
    }, 200)
    return () => {
      ctrl.abort()
      if (sleepTimer.current) window.clearTimeout(sleepTimer.current)
    }
  }, [sleepDropPct, portfolioId, appliedCustomWeights, card])

  // Real Ledoit-Wolf "Add a Cushion" simulation using applied weights + cancellation
  useEffect(() => {
    if (!card || cushionPct <= 0) {
      setCushionRes(null)
      setCushionError(null)
      return
    }
    const ctrl = new AbortController()
    if (cushionTimer.current) window.clearTimeout(cushionTimer.current)
    cushionTimer.current = window.setTimeout(async () => {
      setCushionLoading(true)
      setCushionError(null)
      try {
        const res = await api.cushionSim(
          {
            portfolio_id: appliedCustomWeights ? undefined : portfolioId,
            weights: appliedCustomWeights ?? undefined,
            cushion_ticker: cushionTicker,
            shift_pct: cushionPct,
            allow_live: Boolean(appliedCustomWeights),
          },
          ctrl.signal
        )
        setCushionRes(res)
      } catch (e) {
        if ((e as Error)?.name !== 'AbortError') {
          setCushionError(e instanceof Error ? e.message : 'Unable to simulate cushion.')
        }
      } finally {
        if (!ctrl.signal.aborted) setCushionLoading(false)
      }
    }, 160)
    return () => {
      ctrl.abort()
      if (cushionTimer.current) window.clearTimeout(cushionTimer.current)
    }
  }, [cushionPct, cushionTicker, portfolioId, appliedCustomWeights, card])

  const runStressPreset = async (sc: (typeof STRESS_PRESETS)[number]) => {
    stressAbortRef.current?.abort()
    const ctrl = new AbortController()
    stressAbortRef.current = ctrl
    setActiveStressId(sc.id)
    setStressLoading(true)
    setStressError(null)
    try {
      const res = await api.stress(
        {
          portfolio_id: appliedCustomWeights ? undefined : portfolioId,
          weights: appliedCustomWeights ?? undefined,
          vol_multiplier: sc.vol,
          correlation_floor: sc.floor,
          eq_bond_corr_override: sc.eqb,
          tail_df: sc.df,
          horizon_days: 1,
          alpha: 0.025,
        },
        ctrl.signal
      )
      setStressRes(res)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        setStressRes(null)
        setStressError(e instanceof Error ? e.message : 'Stress test failed.')
      }
    } finally {
      if (!ctrl.signal.aborted) setStressLoading(false)
    }
  }

  const es975Pct = card?.weather.es975_pct ?? 0
  const var975Pct = card?.weather.var975_pct ?? 0
  const normalDayAbsPct = card?.comfort.median_daily_abs_pct ?? 0
  const animKept = useCountUp(totalAmount * (1 - es975Pct / 100), 250)
  const animLoss = useCountUp(totalAmount * (es975Pct / 100), 250)

  const horizons: HorizonBand[] = useMemo(() => card?.horizons ?? [], [card?.horizons])
  const activeHorizon = useMemo(
    () => horizons.find((h) => h.years === horizonYears) ?? horizons[horizons.length - 1] ?? null,
    [horizons, horizonYears]
  )

  const activeStorm = useMemo(() => {
    if (!card) return null
    return (
      card.storms.find((s) => s.id === selectedStormId) ??
      card.storms.find((s) => s.id === 'bank_stress_2023') ??
      card.storms[card.storms.length - 1] ??
      null
    )
  }, [card, selectedStormId])

  const activeCrashPath = activeStorm && card?.crash_paths ? card.crash_paths[activeStorm.id] : null
  const animStormPct = useCountUp(activeStorm?.pct_change ?? 0, 220)
  const animStormKept = useCountUp(totalAmount * (1 + (activeStorm?.pct_change ?? 0) / 100), 220)

  const activeEntries = Object.entries(amounts).filter(([, v]) => v > 0)
  const div = card?.diversification
  const priips = card?.weather.priips_scale ?? 4
  const sleepView = liveSleep ?? card?.sleep_line

  const shownSectors = cushionRes && cushionPct > 0 ? cushionRes.after.sectors : card?.sectors ?? []
  const shownEnb = cushionRes && cushionPct > 0 ? cushionRes.after.lw_enb : div?.lw_enb

  const presetChips = CURRENCY_PRESETS[currency].amounts
  const formatShortChip = (v: number) => {
    if (currency === 'INR') return v >= 100000 ? `₹${v / 100000}L` : `₹${v / 1000}k`
    return fmtAmount(v, currency).replace(',000', 'k')
  }

  if (!card) {
    return (
      <div className="space-y-4 py-8">
        <div className="card rounded-3xl h-72 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-7 card rounded-3xl h-48 animate-pulse" />
          <div className="md:col-span-5 card rounded-3xl h-48 animate-pulse" />
        </div>
      </div>
    )
  }

  return (
    <div id="section-top" className="space-y-12 sm:space-y-16">
      {/* SINGLE WHISPER-THIN APPLE SEGMENTED DOCK */}
      <div className="flex justify-center no-print animate-fade-up">
        <section
          className={`w-full max-w-5xl px-2.5 py-2 sm:px-3.5 sm:py-2 transition-[border-radius] duration-300 card liquid-card ${
            editorOpen ? 'rounded-[28px]' : 'rounded-2xl md:rounded-full'
          }`}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {STARTERS.map((s) => {
              const active = !isCustom && portfolioId === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStarter(s.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)] font-semibold shadow-[0_0_16px_var(--brand-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {s.label}
                </button>
              )
            })}
            <button
              type="button"
              aria-expanded={editorOpen}
              onClick={() => onSetEditorOpen(!editorOpen)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer whitespace-nowrap ml-0.5 ${
                editorOpen || isCustom
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                  : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {isCustom ? 'Edit Mix' : 'Build / CSV'}
              {editorOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-full bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-card)]">
              {presetChips.map((v) => {
                const active = Math.abs(totalAmount - v) < 1
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onSetTotalScale(v)}
                    className={`px-2 py-1 rounded-full text-[11px] font-medium tabular-nums transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {formatShortChip(v)}
                  </button>
                )
              })}
              <input
                type="number"
                min={100}
                step={currency === 'INR' ? 5000 : 1000}
                aria-label="Custom portfolio amount"
                value={customAmtText}
                onChange={(e) => setCustomAmtText(e.target.value)}
                onBlur={() => {
                  const n = Number(customAmtText)
                  if (customAmtText.trim() !== '' && Number.isFinite(n) && n >= 100) {
                    onSetTotalScale(n)
                  } else {
                    setCustomAmtText(String(Math.round(totalAmount)))
                    onNotify?.(`Enter at least ${fmtAmount(100, currency)} — kept ${fmtAmount(totalAmount, currency)}`)
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const n = Number(customAmtText)
                    if (customAmtText.trim() !== '' && Number.isFinite(n) && n >= 100) {
                      onSetTotalScale(n)
                    } else {
                      setCustomAmtText(String(Math.round(totalAmount)))
                      onNotify?.(`Enter at least ${fmtAmount(100, currency)} — kept ${fmtAmount(totalAmount, currency)}`)
                    }
                  }
                }}
                className="w-20 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)] border border-[var(--border-card)] focus:outline-none focus:border-[var(--brand)]"
              />
            </div>

            <button
              type="button"
              onClick={onOpenSave}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5" />
              Save
            </button>
          </div>
        </div>

        {/* Inline Mix Studio with 1-Click Archetypes + Live % Bars + CSV Drop */}
        {editorOpen && (
          <div className="mt-4 pt-4 border-t border-[var(--border-card)] grid grid-cols-1 lg:grid-cols-12 gap-5 px-2 pb-2">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1">
                  Quick load:
                </span>
                {QUICK_ARCHETYPES.map((arch) => (
                  <button
                    key={arch.label}
                    type="button"
                    onClick={() => onLoadArchetype(arch.items)}
                    className="px-2.5 py-1 rounded-full text-[10.5px] font-medium border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--brand)] hover:border-[var(--brand)]/40 cursor-pointer transition"
                  >
                    {arch.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Search any name or ticker
                </label>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) {
                      onUploadCsv(f)
                      onSetEditorOpen(false)
                    }
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3 h-3" />
                  Upload CSV
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Try "Banks", "AI Chips", "Apple", "HDFC"...'
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)]"
                />
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                {searching ? (
                  <div className="text-xs text-[var(--text-muted)] py-2">Searching…</div>
                ) : searchResults.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)] py-2">
                    No preset match.{' '}
                    {query.trim().length >= 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const sym = query.trim().toUpperCase()
                          onAddHolding(sym, sym, Math.max(1000, Math.round(totalAmount * 0.2)))
                          setQuery('')
                        }}
                        className="text-[var(--brand)] font-semibold underline cursor-pointer"
                      >
                        Try live ticker “{query.trim().toUpperCase()}”
                      </button>
                    )}
                  </div>
                ) : (
                  searchResults.map((it) => {
                    const already = (amounts[it.ticker] ?? 0) > 0
                    return (
                      <button
                        key={it.ticker}
                        type="button"
                        onClick={() => {
                          if (!already) {
                            onAddHolding(it.ticker, it.label, Math.max(1000, Math.round(totalAmount * 0.2)))
                          }
                          setQuery('')
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-medium text-[var(--text-primary)]">{it.label}</div>
                          <div className="text-[10.5px] text-[var(--text-muted)]">
                            {it.sector} · <span className="font-mono">{it.ticker}</span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            already
                              ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                              : it.offline
                                ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                                : 'bg-[var(--accent-blue-soft)] text-[var(--accent-blue)]'
                          }`}
                        >
                          {already ? 'Added' : it.offline ? 'Instant' : 'Live'}
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Your amounts (auto-calculated share)
                </span>
                <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                  Total: {fmtAmount(totalAmount, currency)}
                </span>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {activeEntries.map(([ticker, amt]) => {
                  const pctShare = totalAmount > 0 ? (amt / totalAmount) * 100 : 0
                  return (
                    <div
                      key={ticker}
                      className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {tickerNames[ticker] ?? ticker}{' '}
                            <span className="text-[10.5px] font-mono text-[var(--text-muted)]">· {pctShare.toFixed(0)}%</span>
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step={currency === 'INR' ? 1000 : 100}
                          value={Math.round(amt)}
                          aria-label={`Amount for ${ticker}`}
                          onChange={(e) => onUpdateAmount(ticker, Math.max(0, Number(e.target.value) || 0))}
                          className="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-right text-xs font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand)]"
                        />
                        <button
                          type="button"
                          disabled={activeEntries.length <= 1}
                          onClick={() => onRemoveHolding(ticker)}
                          aria-label={`Remove ${ticker}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--accent-coral)] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--brand)] transition-[width] duration-200"
                          style={{ width: `${Math.min(100, pctShare)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between pt-1">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Accepts <code className="font-mono text-[10.5px]">ticker,weight</code> or <code className="font-mono text-[10.5px]">date,return</code> CSV files locally.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    onApplyCustom()
                    onSetEditorOpen(false)
                  }}
                  className="px-4 py-1.5 rounded-xl bg-[var(--brand)] text-[var(--on-brand)] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {loading ? 'Updating…' : 'Update Risk Check'}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] px-3.5 py-2 text-xs">
            {error}
          </div>
        )}
        </section>
      </div>

      {/* 01 · FULL-BLEED APPLE KEYNOTE STAGE (Zero boxed card around the hero!) */}
      <div className="relative space-y-10 animate-fade-up" style={{ animationDelay: '80ms' }}>
        <HeroArtwork theme={card.weather.theme} />

        <section className="relative z-10 pt-2 sm:pt-6 pb-2 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center weather-hero-print">
          <div className="lg:col-span-8 space-y-7">
            {/* Whisper single-line metadata eyebrow (zero pill clutter!) */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] tracking-wide text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-primary)]">{card.label}</span>
              <span aria-hidden="true">·</span>
              <span>{card.weather.label}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{fmtAmount(totalAmount, currency)}</span>
              {loading && <span className="text-[var(--brand)] animate-pulse ml-1">Updating…</span>}
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-[50px] sm:text-[78px] lg:text-[86px] font-normal leading-[0.98] tracking-[-0.025em] text-[var(--text-primary)]">
                On a rough day,
                <br />
                you keep{' '}
                <span className="italic hero-numeral-sheen whitespace-nowrap">
                  {fmtAmount(animKept, currency)}
                </span>
              </h1>
              <p className="text-[15.5px] sm:text-[17px] text-[var(--text-secondary)] leading-relaxed max-w-xl font-normal">
                About{' '}
                <span className="text-[var(--text-primary)] font-medium tabular-nums whitespace-nowrap">
                  {fmtAmount(-animLoss, currency, true)}
                </span>{' '}
                on the worst ~2–3 days in a hundred. {card.weather.one_liner.replace(' — ', ' —\u00A0')}
              </p>
            </div>

            {/* Serene borderless 3-column hairline metric strip (razor-aligned numeral baseline) */}
            <div className="grid grid-cols-3 max-w-xl pt-2 divide-x divide-[var(--border-card)] items-stretch">
              <div className="pr-3 sm:pr-7 flex flex-col justify-between">
                <div className="text-[9.5px] sm:text-[10px] uppercase tracking-[0.11em] sm:tracking-[0.14em] text-[var(--text-muted)]">Normal Day</div>
                <div className="font-display text-3xl sm:text-[36px] leading-tight mt-1 text-[var(--text-primary)] whitespace-nowrap">
                  ±{fmtPctAsMoney(normalDayAbsPct, totalAmount, currency, false)}
                </div>
              </div>
              <div className="px-3 sm:px-7 flex flex-col justify-between">
                <div className="text-[9.5px] sm:text-[10px] uppercase tracking-[0.11em] sm:tracking-[0.14em] text-[var(--text-muted)]">Warning Line</div>
                <div className="font-display text-3xl sm:text-[36px] leading-tight mt-1 text-[var(--text-primary)] whitespace-nowrap">
                  {fmtPctAsMoney(-var975Pct, totalAmount, currency)}
                </div>
              </div>
              <div className="pl-3 sm:pl-7 flex flex-col justify-between">
                <div className="text-[9.5px] sm:text-[10px] uppercase tracking-[0.11em] sm:tracking-[0.14em] text-[var(--text-muted)]">Rough-Day Avg</div>
                <div className="font-display text-3xl sm:text-[36px] leading-tight mt-1 text-[var(--accent-coral)] whitespace-nowrap">
                  {fmtPctAsMoney(-es975Pct, totalAmount, currency)}
                </div>
              </div>
            </div>

            {/* Single quiet technical footnote */}
            <p className="text-[11.5px] text-[var(--text-muted)] tabular-nums">
              Swing Level {priips}/7 ({PRIIPS_LABELS[priips]}) ·{' '}
              <span className="font-mono text-[11px]">97.5% ES −{es975Pct.toFixed(2)}%</span> ·{' '}
              {card.weather.ann_vol_pct.toFixed(1)}% yearly swings · Data since {sleepView?.start_year ?? 2007}
            </p>
          </div>

          <div className="lg:col-span-4 flex justify-center lg:justify-end">
            <WeatherGrid100
              normalDayAbsPct={normalDayAbsPct}
              var975Pct={var975Pct}
              es975Pct={es975Pct}
              naiveBreachPer100={card.ai_xray?.naive_breach_per_100}
              agaciBreachPer100={card.ai_xray?.agaci_breach_per_100}
              totalAmount={totalAmount}
              currency={currency}
            />
          </div>
        </section>

        {/* Open Gallery AI X-Ray (floats directly on twilight sky!) */}
        {card.ai_xray && (
          <AiXRayStrip
            xray={card.ai_xray}
            betaProfile={card.beta_profile}
            onOpenMethodology={onOpenMethodology}
          />
        )}
      </div>

      {/* 02 · PATIENCE & SLEEP — Asymmetric 7/5 Bento */}
      <div id="section-sleep" className="space-y-3 scroll-mt-20">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] px-1">
          02 · Patience &amp; Sleep
        </div>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 7 cols: Rolling Horizon Barcode */}
          <LiquidCard className="lg:col-span-7 rounded-[30px] p-6 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--brand)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Time Horizon Reality</h2>
                </div>
                <div className="flex gap-1 bg-[var(--bg-subtle)] p-0.5 rounded-full border border-[var(--border-card)]">
                  {horizons.map((h) => (
                    <button
                      key={h.years}
                      type="button"
                      onClick={() => setHorizonYears(h.years)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition ${
                        activeHorizon?.years === h.years
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {h.years}Y
                    </button>
                  ))}
                </div>
              </div>

              {activeHorizon ? (
                <>
                  <div>
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] leading-none tabular-nums">
                        {activeHorizon.positive_pct.toFixed(activeHorizon.positive_pct % 1 === 0 ? 0 : 1)}%
                      </span>
                      <span className="text-sm font-medium text-[var(--text-secondary)]">
                        of rolling {activeHorizon.years}-year windows ended positive
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Across {activeHorizon.windows.toLocaleString()} past windows (~{activeHorizon.positive_out_of_10}/10) — history only, never a guarantee.
                    </p>
                  </div>

                  {activeHorizon.barcode && (
                    <HorizonBarcode
                      ticks={activeHorizon.barcode}
                      years={activeHorizon.years}
                      totalAmount={totalAmount}
                      currency={currency}
                    />
                  )}

                  <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                    <div className="card-subtle rounded-2xl p-3">
                      <div className="text-[10.5px] text-[var(--text-muted)]">Worst {activeHorizon.years}Y</div>
                      <div
                        className={`text-sm font-semibold mt-0.5 whitespace-nowrap ${
                          activeHorizon.worst_pct >= 0 ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'
                        }`}
                      >
                        {fmtPctAsMoney(activeHorizon.worst_pct, totalAmount, currency)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {activeHorizon.worst_pct >= 0 ? '+' : ''}
                        {activeHorizon.worst_pct.toFixed(0)}%
                      </div>
                    </div>
                    <div className="card-subtle rounded-2xl p-3">
                      <div className="text-[10.5px] text-[var(--text-muted)]">Typical {activeHorizon.years}Y</div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] mt-0.5 whitespace-nowrap">
                        {fmtPctAsMoney(activeHorizon.median_pct, totalAmount, currency)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {activeHorizon.median_pct >= 0 ? '+' : ''}
                        {activeHorizon.median_pct.toFixed(0)}%
                      </div>
                    </div>
                    <div className="card-subtle rounded-2xl p-3">
                      <div className="text-[10.5px] text-[var(--text-muted)]">Best {activeHorizon.years}Y</div>
                      <div className="text-sm font-semibold text-[var(--brand)] mt-0.5 whitespace-nowrap">
                        {fmtPctAsMoney(activeHorizon.best_pct, totalAmount, currency)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {activeHorizon.best_pct >= 0 ? '+' : ''}
                        {activeHorizon.best_pct.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-[var(--text-muted)]">Not enough history for multi-year windows yet.</div>
              )}
            </div>
          </LiquidCard>

          {/* 5 cols: Interactive Sleep-Line */}
          <LiquidCard className="lg:col-span-5 rounded-[30px] p-6 sm:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4 text-[var(--accent-blue)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Your Sleep-Line Check</h2>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--accent-coral)] whitespace-nowrap">
                  {fmtPctAsMoney(-sleepDropPct, totalAmount, currency)} (−{sleepDropPct}%)
                </span>
              </div>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Slide to the drop that would make you lose sleep and want to sell.
              </p>

              <div className="space-y-1.5 pt-1">
                <input
                  type="range"
                  min={5}
                  max={40}
                  step={1}
                  value={sleepDropPct}
                  aria-label="Sleep line percentage drop"
                  onChange={(e) => {
                    setSleepDropPct(Number(e.target.value))
                  }}
                  className="w-full"
                />
                <div className="flex justify-between text-[10.5px] text-[var(--text-muted)] tabular-nums">
                  <span>−5% Gentle</span>
                  <span>−20%</span>
                  <span>−40% Steep</span>
                </div>
              </div>

              {sleepView?.available && (
                <div className="card-subtle rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-3xl text-[var(--text-primary)] leading-tight">
                      {sleepView.crossings === 0
                        ? 'Never crossed'
                        : `Crossed ${sleepView.crossings} ${sleepView.crossings === 1 ? 'time' : 'times'}`}
                    </div>
                    {sleepLoading && (
                      <span className="text-[10.5px] text-[var(--text-muted)] animate-pulse">Checking…</span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {sleepView.crossings === 0
                      ? 'Future crashes can still exceed every past drop.'
                      : `Since ${sleepView.start_year ?? 2007} · longest stretch underwater: ~${sleepView.longest_months_below?.toFixed(1)} months (${sleepView.pct_days_below?.toFixed(1)}% of all days).`}
                  </div>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Knowing your <b>ability to wait</b> (left) separately from your <b>comfort with drops</b> (above) helps prevent panic selling.
            </div>
          </LiquidCard>
        </section>
      </div>

      {/* 03 · REAL CRASHES — Living Racing Mountain Replay */}
      <div id="section-crashes" className="space-y-3 scroll-mt-20">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] px-1">
          03 · Real Crashes &amp; Recovery
        </div>

        <LiquidCard className="rounded-[30px] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {CRASH_META.map((cm) => {
                if (!card.storms.some((s) => s.id === cm.id)) return null
                const Icon = cm.icon
                const active = activeStorm?.id === cm.id
                return (
                  <button
                    key={cm.id}
                    type="button"
                    onClick={() => onSelectStormId(cm.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                        : 'border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {cm.short}
                  </button>
                )
              })}
            </div>

            {div?.available && div.liquidity && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border whitespace-nowrap ${
                  div.liquidity.weighted_days <= 14
                    ? 'border-[var(--brand)]/35 bg-[var(--brand-soft)] text-[var(--brand)]'
                    : div.liquidity.weighted_days <= 30
                      ? 'border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                      : 'border-[var(--accent-coral)]/35 bg-[var(--accent-coral-soft)] text-[var(--accent-coral)]'
                }`}
                title={div.liquidity.note}
              >
                Exit Speed: {div.liquidity.label} (~{Math.round(div.liquidity.weighted_days)}d)
              </span>
            )}
          </div>

          {activeStorm && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-4 card-subtle rounded-2xl p-5 space-y-2.5">
                <div className="text-xs font-medium text-[var(--text-muted)]">{activeStorm.subtitle}</div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span
                    className={`font-display text-5xl leading-none tabular-nums ${
                      animStormPct >= 0 ? 'text-[var(--brand)]' : 'text-[var(--accent-coral)]'
                    }`}
                  >
                    {animStormPct >= 0 ? '+' : ''}
                    {animStormPct.toFixed(1)}%
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                    ({fmtAmount(totalAmount, currency)} → <b>{fmtAmount(animStormKept, currency)}</b>)
                  </span>
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {activeStorm.id === 'bank_stress_2023' &&
                  activeStorm.pct_change >= 0 &&
                  (activeStorm.max_drawdown_pct ?? 0) < -0.5
                    ? `Mid-episode dip ${activeStorm.max_drawdown_pct?.toFixed(1)}% · ${activeStorm.recovery_label}`
                    : activeStorm.recovery_label}
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{activeStorm.story}</p>
                {activeStorm.peer_callout && (
                  <div className="pt-2 border-t border-[var(--border-card)] text-[11px] font-medium text-[var(--text-secondary)]">
                    {activeStorm.peer_callout.text}
                  </div>
                )}
              </div>

              <div className="lg:col-span-8">
                {activeCrashPath ? (
                  <CrashReplayChart
                    path={activeCrashPath}
                    label={card.label}
                    totalAmount={totalAmount}
                    currency={currency}
                    theme={theme}
                  />
                ) : (
                  <div className="text-xs text-[var(--text-muted)] py-8 text-center">No path data available for this window.</div>
                )}
              </div>
            </div>
          )}
        </LiquidCard>
      </div>

      {/* 04 · SPREAD & WHAT-IF — Bubbles + Interactive "Add a Cushion" Slider */}
      <div id="section-cushion" className="space-y-3 scroll-mt-20">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] px-1">
          04 · Spread Out &amp; What-If Cushion
        </div>

        <LiquidCard className="rounded-[30px] p-6 sm:p-7">
          <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-center transition-opacity duration-200 ${loading ? 'opacity-55' : 'opacity-100'}`}>
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Are You Truly Spread Out?
                  </h2>
                  {div?.available && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {loading
                        ? 'Recalculating independent bets and sector turbulence…'
                        : cushionRes && cushionPct > 0
                          ? `With ${cushionPct}% shifted into ${CUSHION_OPTIONS.find((o) => o.ticker === cushionTicker)?.label}, true independent bets move from ${div.lw_enb?.toFixed(1)} → ${cushionRes.after.lw_enb?.toFixed(1)}.`
                          : div.overlap_headline}
                    </p>
                  )}
                </div>
                {shownEnb != null && (
                  <div className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-card)] px-4 py-2 text-center shrink-0">
                    <div className="text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">True Bets (LW)</div>
                    <div className="font-display text-3xl leading-none tabular-nums text-[var(--brand)] mt-0.5">
                      {shownEnb.toFixed(1)}
                    </div>
                  </div>
                )}
              </div>
              <BubbleSplit sectors={shownSectors} />
            </div>

            {/* Interactive "Add a Cushion" Sandbox — 100% real Ledoit-Wolf math! */}
            <div className="lg:col-span-5 card-subtle rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[var(--brand)]" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Add a Cushion (What-If)</h3>
                </div>
                {cushionLoading && (
                  <span className="text-[10.5px] text-[var(--text-muted)] animate-pulse">Calculating…</span>
                )}
              </div>

              <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
                Educational experiment — <b>not advice</b>. Shift part of this mix into a shock absorber and watch risk &amp; crashes change live.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {CUSHION_OPTIONS.map((opt) => (
                  <button
                    key={opt.ticker}
                    type="button"
                    onClick={() => setCushionTicker(opt.ticker)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition ${
                      cushionTicker === opt.ticker
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold'
                        : 'border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">Shift into {cushionTicker}</span>
                  <div className="flex items-center gap-2">
                    {cushionPct > 0 && (
                      <button
                        type="button"
                        onClick={() => setCushionPct(0)}
                        className="text-[10.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <span className="font-bold text-[var(--text-primary)]">{cushionPct}%</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={5}
                  value={cushionPct}
                  aria-label="Percentage shifted into cushion asset"
                  onChange={(e) => setCushionPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              {cushionError && (
                <div className="rounded-xl bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] px-3 py-2 text-[11px]">
                  {cushionError}
                </div>
              )}

              {cushionRes && cushionPct > 0 ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Rough-Day Avg (500d ES)</div>
                      <div className="font-semibold text-[var(--text-primary)] mt-0.5 whitespace-nowrap">
                        {fmtPctAsMoney(-cushionRes.before.es975_pct, totalAmount, currency)} →{' '}
                        <span
                          className={
                            cushionRes.after.es975_pct < cushionRes.before.es975_pct
                              ? 'text-[var(--brand)]'
                              : cushionRes.after.es975_pct > cushionRes.before.es975_pct
                                ? 'text-[var(--accent-coral)]'
                                : 'text-[var(--text-primary)]'
                          }
                        >
                          {fmtPctAsMoney(-cushionRes.after.es975_pct, totalAmount, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Yearly Swings (250d LW)</div>
                      <div className="font-semibold text-[var(--text-primary)] mt-0.5 whitespace-nowrap">
                        {cushionRes.before.ann_vol_pct?.toFixed(1)}% →{' '}
                        <span
                          className={
                            (cushionRes.after.ann_vol_pct ?? 0) < (cushionRes.before.ann_vol_pct ?? 0)
                              ? 'text-[var(--brand)]'
                              : (cushionRes.after.ann_vol_pct ?? 0) > (cushionRes.before.ann_vol_pct ?? 0)
                                ? 'text-[var(--accent-coral)]'
                                : 'text-[var(--text-primary)]'
                          }
                        >
                          {cushionRes.after.ann_vol_pct?.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">2022 Rate Flip</div>
                      <div className="font-semibold text-[var(--text-primary)] mt-0.5 whitespace-nowrap">
                        {cushionRes.before.dd_2022_pct?.toFixed(1)}% →{' '}
                        <span
                          className={
                            (cushionRes.after.dd_2022_pct ?? -999) > (cushionRes.before.dd_2022_pct ?? -999)
                              ? 'text-[var(--brand)]'
                              : (cushionRes.after.dd_2022_pct ?? 0) < (cushionRes.before.dd_2022_pct ?? 0)
                                ? 'text-[var(--accent-coral)]'
                                : 'text-[var(--text-primary)]'
                          }
                        >
                          {cushionRes.after.dd_2022_pct?.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Aug 2024 Shock</div>
                      <div className="font-semibold text-[var(--text-primary)] mt-0.5 whitespace-nowrap">
                        {cushionRes.before.dd_2024_pct?.toFixed(1)}% →{' '}
                        <span
                          className={
                            (cushionRes.after.dd_2024_pct ?? -999) > (cushionRes.before.dd_2024_pct ?? -999)
                              ? 'text-[var(--brand)]'
                              : (cushionRes.after.dd_2024_pct ?? 0) < (cushionRes.before.dd_2024_pct ?? 0)
                                ? 'text-[var(--accent-coral)]'
                                : 'text-[var(--text-primary)]'
                          }
                        >
                          {cushionRes.after.dd_2024_pct?.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                  {(cushionRes.after.ann_vol_pct ?? 0) > (cushionRes.before.ann_vol_pct ?? 0) + 0.05 && (
                    <div className="rounded-xl bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] px-3 py-2 text-[11px] leading-snug">
                      Heads up: {cushionTicker} swung more than this mix over the last 250 days, raising yearly swings.
                    </div>
                  )}
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Baseline uses trailing 250d Ledoit–Wolf vol &amp; 500d empirical ES (vs. conditional AI forecast at top).
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-3 text-[11px] text-[var(--text-muted)] text-center">
                  Drag the slider right to see real history recalculate — calmer mixes usually trade off upside in rallies.
                </div>
              )}
            </div>
          </div>
        </LiquidCard>
      </div>

      {/* 05 · BREAK IT — Inline 1-Click Stress Scenarios + Print Risk Report Card */}
      <div id="section-break" className="space-y-3 scroll-mt-20">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)] px-1">
          05 · Break This Mix (What-If Stress Test)
        </div>

        <LiquidCard className="rounded-[30px] p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[var(--accent-coral)]" />
                What If Things Break Worse Than Usual?
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Tap a hypothetical storm to stress-test today&apos;s mix using fat tails and broken hedges.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap no-print"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save Report Card
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {STRESS_PRESETS.map((sc) => {
              const active = activeStressId === sc.id
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => runStressPreset(sc)}
                  className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent-coral)] bg-[var(--accent-coral-soft)]'
                      : 'border-[var(--border-card)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className={`text-xs font-semibold ${active ? 'text-[var(--accent-coral)]' : 'text-[var(--text-primary)]'}`}>
                    {sc.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{sc.desc}</div>
                </button>
              )
            })}
          </div>

          {stressLoading && (
            <div className="text-xs text-[var(--text-muted)] animate-pulse py-2">Running stress simulation…</div>
          )}

          {stressError && !stressLoading && (
            <div className="rounded-xl bg-[var(--accent-coral-soft)] text-[var(--accent-coral)] px-3.5 py-2 text-xs">
              {stressError}
            </div>
          )}

          {stressRes && !stressLoading && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                <div className="card-subtle rounded-2xl p-4">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Calm Baseline (250d Gaussian VaR)</div>
                  <div className="text-xl font-bold text-[var(--text-primary)] mt-1 whitespace-nowrap">
                    {fmtPctAsMoney(-stressRes.custom_shock.baseline_normal.var_pct, totalAmount, currency)}
                  </div>
                </div>
                <div className="card-subtle rounded-2xl p-4 border-[var(--accent-coral)]/40">
                  <div className="text-[10.5px] font-semibold text-[var(--accent-coral)]">Stressed 97.5% VaR</div>
                  <div className="text-xl font-bold text-[var(--accent-coral)] mt-1 whitespace-nowrap">
                    {fmtPctAsMoney(-stressRes.custom_shock.stressed.var_pct, totalAmount, currency)}{' '}
                    <span className="text-xs font-medium opacity-80">
                      ({stressRes.custom_shock.stressed.var_multiplier.toFixed(1)}× worse)
                    </span>
                  </div>
                </div>
                <div className="card-subtle rounded-2xl p-4">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Stressed 97.5% ES (Tail Avg)</div>
                  <div className="text-xl font-bold text-[var(--accent-coral)] mt-1 whitespace-nowrap">
                    {fmtPctAsMoney(-stressRes.custom_shock.stressed.es_pct, totalAmount, currency)}
                  </div>
                </div>
              </div>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                Illustrative variance-covariance stress test over trailing 250 days (differs from the conditional HAR-ML forecast at top).
              </p>
            </div>
          )}

          <div className="pt-2 flex justify-end no-print">
            <button
              type="button"
              onClick={onOpenMethodology}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
            >
              Inspect full 7-model benchmarks, blind spots &amp; custom sliders →
            </button>
          </div>
        </LiquidCard>
      </div>
    </div>
  )
}
