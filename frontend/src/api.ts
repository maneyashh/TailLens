import type {
  AliasSearchResult,
  AnalyzeResponse,
  CushionSimResponse,
  HorizonBand,
  MetaResponse,
  MixDiffResponse,
  RegimeResponse,
  SleepLineResult,
  StressResponse,
  SyntheticResponse,
  TickerMeta,
  WeatherSummaryResponse,
} from './types'

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const err = await res.json()
      if (err?.detail) msg = String(err.detail)
    } catch {
      // keep default
    }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

export const api = {
  getMeta: () => jsonFetch<MetaResponse>('/api/meta'),
  getWeatherSummary: () => jsonFetch<WeatherSummaryResponse>('/api/weather-summary'),
  searchAssets: (q: string, limit = 8, signal?: AbortSignal) =>
    jsonFetch<{ query: string; results: AliasSearchResult[] }>(
      `/api/search-assets?q=${encodeURIComponent(q)}&limit=${limit}`,
      { signal }
    ),
  sleepCheck: (
    params: {
      portfolio_id?: string
      weights?: Record<string, number>
      sleep_drop_pct: number
      allow_live?: boolean
    },
    signal?: AbortSignal
  ) =>
    jsonFetch<{ portfolio_id: string; label: string; sleep_line: SleepLineResult; horizons: HorizonBand[] }>(
      '/api/sleep-check',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal,
      }
    ),
  getMixDiff: (from_id: string, to_id: string) =>
    jsonFetch<MixDiffResponse>('/api/mix-diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from_id, to_id }),
    }),
  cushionSim: (
    params: {
      portfolio_id?: string
      weights?: Record<string, number>
      cushion_ticker: 'SHY' | 'IEF' | 'GLD'
      shift_pct: number
      allow_live?: boolean
    },
    signal?: AbortSignal
  ) =>
    jsonFetch<CushionSimResponse>('/api/cushion-sim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    }),
  getRegimes: () => jsonFetch<RegimeResponse>('/api/regimes'),
  getSynthetic: () => jsonFetch<SyntheticResponse>('/api/synthetic'),
  lookupTicker: (symbol: string) =>
    jsonFetch<TickerMeta>('/api/lookup-ticker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol }),
    }),
  analyze: (
    params: {
      portfolio_id?: string
      label?: string
      weights?: Record<string, number>
      alpha: number
      horizon_days: number
      allow_live?: boolean
    },
    signal?: AbortSignal
  ) =>
    jsonFetch<AnalyzeResponse>('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    }),
  analyzeCsv: (file: File, alpha: number, horizon_days: number) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('alpha', String(alpha))
    fd.append('horizon_days', String(horizon_days))
    return jsonFetch<AnalyzeResponse>('/api/analyze-csv', {
      method: 'POST',
      body: fd,
    })
  },
  stress: (
    params: {
      portfolio_id?: string
      weights?: Record<string, number>
      vol_multiplier: number
      correlation_floor: number | null
      eq_bond_corr_override: number | null
      tail_df: number
      horizon_days: number
      alpha: number
    },
    signal?: AbortSignal
  ) =>
    jsonFetch<StressResponse>('/api/stress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    }),
}
