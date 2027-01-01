import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, BookOpen, Moon, Search, Sun } from 'lucide-react'
import { api } from './api'
import { BrandLogo } from './components/BrandLogo'
import { ChapterDock } from './components/ChapterDock'
import { CommandPalette } from './components/CommandPalette'
import { ErrorBoundary } from './components/ErrorBoundary'
import { HomeView } from './components/HomeView'
import { SavedMixesDrawer } from './components/SavedMixesDrawer'

const MethodologyView = lazy(() =>
  import('./components/MethodologyView').then((m) => ({ default: m.MethodologyView }))
)
import type {
  CurrencyCode,
  MetaResponse,
  PageView,
  SavedMix,
  SyntheticResponse,
  ThemeMode,
  WeatherSummaryResponse,
  AnalyzeResponse,
} from './types'
import { CURRENCY_PRESETS } from './utils/format'

const SAVED_KEY = 'taillens_saved_mixes_v4'
const CURRENCY_KEY = 'taillens_currency_v5'

function loadCurrency(): CurrencyCode {
  try {
    const c = window.localStorage.getItem(CURRENCY_KEY)
    if (c === 'USD' || c === 'INR' || c === 'EUR' || c === 'GBP') return c
  } catch {
    // ignore
  }
  return 'USD'
}

const DEFAULT_COMPARE_EXAMPLES: SavedMix[] = [
  {
    id: 'ex_balanced',
    name: 'Example: Balanced Mix',
    savedAt: '2027-01-01T00:00:00Z',
    currency: 'USD',
    amounts: { SPY: 3000, TLT: 2000, IEF: 1500, TIP: 1000, GLD: 1000, DBC: 500, SHY: 1000 },
    priipsScale: 3,
    es975Pct: 1.64,
    annVolPct: 7.2,
    lwEnb: 3.06,
  },
  {
    id: 'ex_ai',
    name: 'Example: AI & Tech',
    savedAt: '2027-01-01T00:00:00Z',
    currency: 'USD',
    amounts: { SMH: 3500, XLK: 3500, QQQ: 2000, SHY: 1000 },
    priipsScale: 7,
    es975Pct: 5.24,
    annVolPct: 23.9,
    lwEnb: 1.01,
  },
]

function loadSavedMixes(): SavedMix[] {
  try {
    const raw = window.localStorage.getItem(SAVED_KEY)
    if (!raw) return DEFAULT_COMPARE_EXAMPLES
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_COMPARE_EXAMPLES
    if (parsed.length === 1) {
      const existingIds = new Set(parsed.map((x: SavedMix) => x.id))
      const filler = DEFAULT_COMPARE_EXAMPLES.filter((ex) => !existingIds.has(ex.id))
      return [...parsed, ...filler.slice(0, 1)]
    }
    return parsed
  } catch {
    return DEFAULT_COMPARE_EXAMPLES
  }
}

function weightsToAmounts(weights: Record<string, number>, total: number): Record<string, number> {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0) || 1
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(weights)) {
    if (v > 0) out[k] = Math.round((v / sum) * total)
  }
  return out
}

function amountsToWeights(amounts: Record<string, number>): Record<string, number> {
  const entries = Object.entries(amounts).filter(([, v]) => v > 0)
  const sum = entries.reduce((a, [, v]) => a + v, 0)
  if (sum <= 0) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of entries) out[k] = v / sum
  return out
}

export default function App() {
  const [page, setPage] = useState<PageView>('home')
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('taillens_theme_v5')
      return saved === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [currency, setCurrency] = useState<CurrencyCode>(() => loadCurrency())
  const [portfolioId, setPortfolioId] = useState<string>('all_weather')
  const [isCustom, setIsCustom] = useState<boolean>(false)
  const [amounts, setAmounts] = useState<Record<string, number>>({
    SPY: 3000,
    TLT: 2000,
    IEF: 1500,
    TIP: 1000,
    GLD: 1000,
    DBC: 500,
    SHY: 1000,
  })
  const [extraLabels, setExtraLabels] = useState<Record<string, string>>({})
  const [appliedCustomWeights, setAppliedCustomWeights] = useState<Record<string, number> | null>(null)
  const [alpha, setAlpha] = useState<number>(0.025)

  const [selectedStormId, setSelectedStormId] = useState<string>('bank_stress_2023')
  const [editorOpen, setEditorOpen] = useState<boolean>(false)
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false)

  const [meta, setMeta] = useState<MetaResponse | null>(null)
  const [weatherSummary, setWeatherSummary] = useState<WeatherSummaryResponse | null>(null)
  const [synthetic, setSynthetic] = useState<SyntheticResponse | null>(null)
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const [savedOpen, setSavedOpen] = useState<boolean>(false)
  const [savedMixes, setSavedMixes] = useState<SavedMix[]>(() => loadSavedMixes())
  const [toast, setToast] = useState<string | null>(null)
  const hiddenCsvRef = useRef<HTMLInputElement>(null)
  const skipNextAnalyzeRef = useRef<boolean>(false)
  const toastTimerRef = useRef<number | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800)
  }

  // Global Ctrl+K / Cmd+K shortcut + Escape close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setPaletteOpen(false)
        setSavedOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#05070b' : '#f5f5f7')
    try {
      window.localStorage.setItem('taillens_theme_v5', theme)
    } catch {
      // ignore
    }
  }, [theme])

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENCY_KEY, currency)
    } catch {
      // ignore
    }
  }, [currency])

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_KEY, JSON.stringify(savedMixes))
    } catch {
      // ignore
    }
  }, [savedMixes])

  useEffect(() => {
    Promise.all([api.getMeta(), api.getWeatherSummary()])
      .then(([m, ws]) => {
        setMeta(m)
        setWeatherSummary(ws)
        const starter = m.presets.find((p) => p.id === 'all_weather')
        if (starter) {
          setAmounts(weightsToAmounts(starter.weights, CURRENCY_PRESETS[currency].defaultAmt))
        }
        // Sync example card metrics to live backend calculations
        const bal = ws.cards.all_weather
        const ai = ws.cards.ai_tech_heavy
        if (bal && ai) {
          setSavedMixes((prev) =>
            prev.map((item) => {
              if (item.id === 'ex_balanced') {
                return {
                  ...item,
                  priipsScale: bal.weather.priips_scale,
                  es975Pct: bal.weather.es975_pct,
                  annVolPct: bal.weather.ann_vol_pct,
                  lwEnb: bal.diversification?.lw_enb,
                }
              }
              if (item.id === 'ex_ai') {
                return {
                  ...item,
                  priipsScale: ai.weather.priips_scale,
                  es975Pct: ai.weather.es975_pct,
                  annVolPct: ai.weather.ann_vol_pct,
                  lwEnb: ai.diversification?.lw_enb,
                }
              }
              return item
            })
          )
        }
      })
      .catch((e) => setError(e.message))
    api.getSynthetic().then(setSynthetic).catch(() => {})
  }, [])

  useEffect(() => {
    if (page === 'home' && !appliedCustomWeights) return
    if (skipNextAnalyzeRef.current && page === 'home') {
      skipNextAnalyzeRef.current = false
      return
    }
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    api
      .analyze(
        {
          portfolio_id: appliedCustomWeights ? undefined : portfolioId,
          weights: appliedCustomWeights ?? undefined,
          alpha: page === 'home' ? 0.025 : alpha,
          horizon_days: 1,
          allow_live: true,
        },
        ctrl.signal
      )
      .then((res) => setAnalysis(res))
      .catch((e) => {
        if (e?.name !== 'AbortError') setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false)
      })
    return () => ctrl.abort()
  }, [page, portfolioId, appliedCustomWeights, alpha])

  const tickerNames = useMemo(() => {
    const map: Record<string, string> = { ...extraLabels }
    for (const t of meta?.tickers ?? []) {
      map[t.ticker] = t.simple || t.name || t.ticker
    }
    return map
  }, [meta, extraLabels])

  const totalAmount = useMemo(
    () => Math.max(0, Object.values(amounts).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)),
    [amounts]
  )

  const activeCard =
    isCustom && appliedCustomWeights && analysis?.weather_card
      ? analysis.weather_card
      : weatherSummary?.cards[portfolioId] ?? weatherSummary?.cards.all_weather ?? null

  const handleSelectStarter = (id: string) => {
    setPortfolioId(id)
    setIsCustom(false)
    setAppliedCustomWeights(null)
    setError(null)
    setPage('home')
    const preset = meta?.presets.find((p) => p.id === id)
    if (preset) {
      const target = totalAmount > 0 ? totalAmount : CURRENCY_PRESETS[currency].defaultAmt
      setAmounts(weightsToAmounts(preset.weights, target))
    }
  }

  const handleSetTotalScale = (newTotal: number) => {
    if (totalAmount <= 0) return
    const target = Math.round(newTotal)
    const entries = Object.entries(amounts).filter(([, v]) => v > 0)
    if (entries.length === 0) return
    const ratio = target / totalAmount
    const next: Record<string, number> = {}
    let running = 0
    let largestKey = entries[0][0]
    let largestVal = -1
    for (const [k, v] of entries) {
      const scaled = Math.round(v * ratio)
      next[k] = scaled
      running += scaled
      if (scaled > largestVal) {
        largestVal = scaled
        largestKey = k
      }
    }
    const diff = target - running
    if (diff !== 0 && next[largestKey] + diff > 0) {
      next[largestKey] += diff
    }
    setAmounts(next)
  }

  const handleUpdateAmount = (ticker: string, value: number) => {
    setAmounts((prev) => ({ ...prev, [ticker]: value }))
  }

  const handleAddHolding = (ticker: string, label: string, defaultAmount: number) => {
    setExtraLabels((prev) => ({ ...prev, [ticker]: label }))
    setAmounts((prev) => ({ ...prev, [ticker]: prev[ticker] ?? defaultAmount }))
  }

  const handleLoadArchetype = (items: { ticker: string; name: string; share: number }[]) => {
    const base = totalAmount > 0 ? totalAmount : CURRENCY_PRESETS[currency].defaultAmt
    const nextAmounts: Record<string, number> = {}
    const nextLabels: Record<string, string> = {}
    for (const it of items) {
      nextAmounts[it.ticker] = Math.round(base * it.share)
      nextLabels[it.ticker] = it.name
    }
    setExtraLabels((prev) => ({ ...prev, ...nextLabels }))
    setAmounts(nextAmounts)
    showToast(`Loaded ${items.length} holdings — click "Update Risk Check" to calculate`)
  }

  const handleRemoveHolding = (ticker: string) => {
    setAmounts((prev) => {
      const next = { ...prev }
      delete next[ticker]
      return next
    })
  }

  const handleApplyCustom = () => {
    const w = amountsToWeights(amounts)
    if (Object.keys(w).length === 0) {
      setError('Add at least one holding with an amount above 0.')
      return
    }
    setIsCustom(true)
    setAppliedCustomWeights(w)
    showToast('Updating risk check for your custom mix…')
  }

  const handleUploadCsv = async (file: File) => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.analyzeCsv(file, 0.025, 1)
      setAnalysis(res)
      if (Object.keys(res.weights).length > 0) {
        const scaled = weightsToAmounts(res.weights, totalAmount > 0 ? totalAmount : CURRENCY_PRESETS[currency].defaultAmt)
        setAmounts(scaled)
        setIsCustom(true)
        if (res.weather_card) skipNextAnalyzeRef.current = true
        setAppliedCustomWeights(res.weights)
        setPage('home')
        showToast(`Loaded ${file.name} (${Object.keys(res.weights).length} holdings)`)
      } else {
        setPage('methodology')
        showToast(`Opened daily return series from ${file.name} in Methodology`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse CSV')
    } finally {
      setLoading(false)
    }
  }

  const handleSaveNewMix = (name: string) => {
    if (!activeCard) return
    const item: SavedMix = {
      id: `${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      currency,
      amounts: { ...amounts },
      priipsScale: activeCard.weather.priips_scale,
      es975Pct: activeCard.weather.es975_pct,
      annVolPct: activeCard.weather.ann_vol_pct,
      lwEnb: activeCard.diversification?.lw_enb,
    }
    setSavedMixes((prev) => [item, ...prev].slice(0, 20))
    showToast(`Saved “${name}” locally in your browser`)
  }

  const handleLoadSavedMix = (mix: SavedMix) => {
    setCurrency(mix.currency)
    setAmounts({ ...mix.amounts })
    setIsCustom(true)
    setAppliedCustomWeights(amountsToWeights(mix.amounts))
    setPage('home')
  }

  const jumpTo = (id: string) => {
    setPage('home')
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
    }, 60)
  }

  return (
    <div
      className="aurora-canvas min-h-screen flex flex-col"
      data-mood={page === 'home' ? activeCard?.weather.theme ?? 'calm' : 'breezy'}
    >
      <div className="sky-stage-bloom-a" aria-hidden="true" />
      <div className="sky-stage-bloom-b" aria-hidden="true" />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[var(--brand)] focus:text-[var(--on-brand)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <input
        ref={hiddenCsvRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleUploadCsv(f)
          e.target.value = ''
        }}
      />

      {/* Minimal Header with Ctrl+K Search Trigger */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md no-print"
        style={{ backgroundColor: 'var(--bg-header)', borderColor: 'var(--border-card)' }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setPage('home')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
            className="flex items-center gap-1.5 sm:gap-2.5 cursor-pointer shrink-0"
          >
            <BrandLogo size={28} />
            <span className="text-sm sm:text-base font-bold tracking-tight text-[var(--text-primary)]">TailLens</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Quick search command palette"
              className="hidden md:inline-flex items-center gap-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search or jump…</span>
              <kbd className="rounded bg-[var(--bg-surface)] border border-[var(--border-card)] px-1.5 py-0.2 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => {
                const c = e.target.value as CurrencyCode
                setCurrency(c)
                handleSetTotalScale(CURRENCY_PRESETS[c].defaultAmt)
              }}
              className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand)] cursor-pointer"
            >
              {Object.entries(CURRENCY_PRESETS).map(([code, m]) => (
                <option key={code} value={code}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSavedOpen(true)}
              aria-label="Saved mixes"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Saved Mixes</span>
              {savedMixes.length > 0 && (
                <span className="rounded-full bg-[var(--brand-soft)] text-[var(--brand)] px-1.5 text-[10px] font-semibold">
                  {savedMixes.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setPage((p) => (p === 'home' ? 'methodology' : 'home'))
                window.scrollTo({ top: 0, behavior: 'auto' })
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium transition cursor-pointer whitespace-nowrap border ${
                page === 'methodology'
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold'
                  : 'border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Methodology &amp; Benchmarks</span>
              <span className="sm:hidden">Proof</span>
            </button>

            <button
              type="button"
              aria-label="Toggle light or dark theme"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="p-1.5 sm:p-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-16">
        <ErrorBoundary>
        {page === 'home' ? (
          <HomeView
            card={activeCard}
            portfolioId={portfolioId}
            isCustom={isCustom}
            amounts={amounts}
            appliedCustomWeights={appliedCustomWeights}
            tickerNames={tickerNames}
            totalAmount={totalAmount > 0 ? totalAmount : CURRENCY_PRESETS[currency].defaultAmt}
            currency={currency}
            theme={theme}
            loading={loading}
            error={error}
            selectedStormId={selectedStormId}
            onSelectStormId={setSelectedStormId}
            editorOpen={editorOpen}
            onSetEditorOpen={setEditorOpen}
            onSelectStarter={handleSelectStarter}
            onSetTotalScale={handleSetTotalScale}
            onUpdateAmount={handleUpdateAmount}
            onRemoveHolding={handleRemoveHolding}
            onAddHolding={handleAddHolding}
            onLoadArchetype={handleLoadArchetype}
            onApplyCustom={handleApplyCustom}
            onUploadCsv={handleUploadCsv}
            onOpenSave={() => setSavedOpen(true)}
            onOpenMethodology={() => {
              setPage('methodology')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
            onNotify={showToast}
          />
        ) : (
          <Suspense
            fallback={
              <div className="card rounded-[30px] p-14 text-center text-sm text-[var(--text-muted)] animate-pulse">
                Loading Methodology &amp; Benchmarks…
              </div>
            }
          >
            <MethodologyView
              data={analysis}
              meta={meta}
              weatherSummary={weatherSummary}
              synthetic={synthetic}
              portfolioId={portfolioId}
              customWeights={appliedCustomWeights}
              alpha={alpha}
              amount={totalAmount > 0 ? totalAmount : CURRENCY_PRESETS[currency].defaultAmt}
              currency={currency}
              theme={theme}
              onChangeAlpha={setAlpha}
              onBack={() => {
                setPage('home')
                window.scrollTo({ top: 0, behavior: 'auto' })
              }}
            />
          </Suspense>
        )}
        </ErrorBoundary>
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-xl px-4 py-2 text-xs font-medium text-[var(--text-primary)] shadow-xl no-print animate-fade-up whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}

      <footer className="border-t border-[var(--border-card)] py-5 pb-20 md:pb-16 px-4 sm:px-6 no-print">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            Educational risk math only — never promises returns or gives personalized investment advice.
          </span>
          <button
            type="button"
            onClick={() => {
              setPage('methodology')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
            className="hover:text-[var(--text-primary)] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            22 ETFs · FRTB 97.5% ES · SHA-256 Verified
          </button>
        </div>
      </footer>

      <SavedMixesDrawer
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        savedMixes={savedMixes}
        currentLabel={activeCard?.label ?? 'My Mix'}
        currentAmounts={amounts}
        currentCurrency={currency}
        currentPriips={activeCard?.weather.priips_scale ?? 4}
        currentEs975={activeCard?.weather.es975_pct ?? 0}
        currentVol={activeCard?.weather.ann_vol_pct ?? 0}
        currentEnb={activeCard?.diversification?.lw_enb}
        onSaveNew={handleSaveNewMix}
        onLoadMix={handleLoadSavedMix}
        onRenameMix={(id, name) => setSavedMixes((p) => p.map((m) => (m.id === id ? { ...m, name } : m)))}
        onDeleteMix={(id) => setSavedMixes((p) => p.filter((m) => m.id !== id))}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectPreset={handleSelectStarter}
        onAddStock={(tk, lbl) => {
          handleAddHolding(tk, lbl, Math.max(1000, Math.round(totalAmount * 0.2)))
          setEditorOpen(true)
          setPage('home')
        }}
        onJumpCrash={(ep) => {
          setSelectedStormId(ep)
          jumpTo('section-crashes')
        }}
        onOpenBreakIt={() => jumpTo('section-break')}
        onOpenCushion={() => jumpTo('section-cushion')}
        onOpenSaved={() => setSavedOpen(true)}
        onOpenMethodology={() => {
          setPage('methodology')
          window.scrollTo({ top: 0, behavior: 'auto' })
        }}
        onTriggerCsv={() => hiddenCsvRef.current?.click()}
      />

      {page === 'home' && (
        <ChapterDock
          portfolioId={portfolioId}
          isCustom={isCustom}
          onSelectStarter={handleSelectStarter}
          onJump={(id) => {
            if (id === 'section-top') window.scrollTo({ top: 0, behavior: 'smooth' })
            else jumpTo(id)
          }}
        />
      )}
    </div>
  )
}
