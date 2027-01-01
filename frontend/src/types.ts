export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP'
export type PageView = 'home' | 'methodology'
export type ThemeMode = 'light' | 'dark'

export interface TickerMeta {
  ticker: string
  name: string
  simple?: string
  sector?: string
  kind?: string
  class?: string
  optional: boolean
  first_date: string | null
  live?: boolean
}

export interface AliasSearchResult {
  ticker: string
  label: string
  sector: string
  offline: boolean
  proxy?: string
}

export interface PresetPortfolio {
  id: string
  label: string
  short_label?: string
  description: string
  weights: Record<string, number>
}

export interface MetaResponse {
  version: string
  manifest: {
    fetched_at_utc: string
    source: string
    license_note: string
    date_range: { start: string; end: string; trading_days: number }
    files: Record<string, { sha256: string; rows: number; bytes: number }>
    optional_tickers?: Record<string, { first_valid_date: string | null; non_null_days: number }>
  }
  splits: {
    warmup_end: string
    validation_start: string
    validation_end: string
    holdout_start: string
  }
  tickers: TickerMeta[]
  presets: PresetPortfolio[]
}

export interface ModelForecast {
  model_id: string
  label: string
  family: string
  description: string
  var_pct: number
  es_pct: number
  daily_vol_pct: number | null
  annualized_vol_pct: number | null
  var_1d_pct: number
  es_1d_pct: number
}

export interface DmResult {
  dm_stat: number | null
  p_value: number | null
  mean_diff: number | null
  winner_05: 'a' | 'b' | 'tie' | 'insufficient'
}

export interface SliceRow {
  model_id: string
  label: string
  family: string
  n_days: number
  alpha: number
  breaches: number
  expected_breaches: number
  breach_rate_pct: number | null
  target_rate_pct: number
  kupiec_lr: number | null
  kupiec_p: number | null
  kupiec_pass: boolean | null
  christoffersen_ind_lr: number | null
  christoffersen_ind_p: number | null
  christoffersen_ind_pass: boolean | null
  christoffersen_cc_lr: number | null
  christoffersen_cc_p: number | null
  christoffersen_cc_pass: boolean | null
  max_repeat_cluster_prob: number | null
  mean_pinball_bps: number
  mean_fz0: number
  avg_var_pct: number
  avg_es_pct: number
  es_severity_ratio: number | null
  acerbi_z2: number | null
  basel: {
    green_pct: number
    yellow_pct: number
    red_pct: number
    latest_zone: 'green' | 'yellow' | 'red'
    latest_250d_breaches: number
    windows: number
  } | null
  dm_vs_ewma: DmResult | null
  dm_vs_garch_t: DmResult | null
  dm_vs_gjr_garch_t: DmResult | null
  dm_fz0_vs_garch_t: DmResult | null
  dm_fz0_vs_gjr_garch_t: DmResult | null
}

export interface BacktestPoint {
  date: string
  ret_pct: number
  normal_var_pct: number
  hs_var_pct: number
  ewma_var_pct: number
  garch_var_pct: number
  gjr_var_pct: number
  har_ml_var_pct: number
  har_ml_agaci_var_pct: number
  har_ml_agaci_es_pct: number
  breach_agaci: boolean
  breach_normal: boolean
  alpha_eff: number | null
  regime: string
}

export interface ShapDriver {
  feature: string
  label: string
  value: number
  baseline_value: number
  log_var_contrib: number
  approx_vol_pct_effect: number
}

export interface FailureEpisode {
  date: string
  realized_return_pct: number
  har_ml_agaci_var_pct: number
  har_ml_agaci_es_pct: number
  normal_var_pct: number
  miss_pp: number
  beat_es_warning: boolean
  severity: 'extreme' | 'moderate'
  why_failed: string
}

export interface HoldingExposure {
  ticker: string
  name: string
  simple: string
  sector: string
  kind: string
  money_pct: number
  risk_pct: number
  annualized_vol_pct: number
}

export interface SectorExposure {
  sector: string
  money_pct: number
  risk_pct: number
}

export interface ExposureResponse {
  holdings: HoldingExposure[]
  sectors: SectorExposure[]
  concentration: {
    effective_bets: number
    tier: 'high' | 'moderate' | 'diversified'
    headline: string
    top_sector: SectorExposure | null
    top_holding: HoldingExposure | null
  } | null
  beta_profile: {
    beta_to_spy: number
    market_driven_pct: number
    sector_unique_pct: number
    plain_summary: string
    idio_note: string
  } | null
  lookback_days?: number
}

export interface DiversificationInfo {
  available: boolean
  n_holdings?: number
  lw_enb?: number
  sample_enb?: number
  lw_shrinkage?: number
  lw_ann_vol_pct?: number
  priips_scale?: number
  overlap_headline?: string
  clusters?: { tickers: string[]; labels: string[]; money_pct: number; size: number }[]
  liquidity?: {
    weighted_days: number
    label: string
    note: string
    slowest_ticker: string
    slowest_days: number
  }
}

export interface SleepLineResult {
  available: boolean
  sleep_drop_pct?: number
  crossings?: number
  longest_months_below?: number
  pct_days_below?: number
  years_tested?: number
  start_year?: number
  headline?: string
}

export interface HorizonBarcodeTick {
  start: string
  end: string
  return_pct: number
  is_worst: boolean
  is_best: boolean
}

export interface HorizonBand {
  years: number
  label: string
  windows: number
  positive_out_of_10: number
  positive_pct: number
  worst_pct: number
  median_pct: number
  best_pct: number
  barcode?: HorizonBarcodeTick[]
}

export interface AiXRay {
  vol_forecast_daily_pct: number | null
  vol_baseline_daily_pct: number | null
  vol_vs_baseline_pct: number
  shap_up: ShapDriver[]
  shap_down: ShapDriver[]
  naive_normal_var975_pct: number | null
  naive_normal_es975_pct: number | null
  naive_breach_per_100: number
  agaci_breach_per_100: number
  vix_latest: number | null
  eq_bond_corr_latest: number | null
  absorption_percentile: number | null
  fragility_label: string | null
}

export interface CrashPathData {
  dates: string[]
  episode_end: string
  current: number[]
  peers: Record<string, { label: string; values: number[] }>
}

export interface CushionSimStats {
  weights: Record<string, number>
  es975_pct: number
  var975_pct: number
  ann_vol_pct: number | null
  priips_scale: number | null
  lw_enb: number | null
  n_holdings: number | null
  liquidity_days: number | null
  dd_2022_pct: number | null
  dd_2024_pct: number | null
  sectors: SectorExposure[]
}

export interface CushionSimResponse {
  cushion_ticker: string
  shift_pct: number
  before: CushionSimStats
  after: CushionSimStats
  note: string
}

export interface PeerComparisonRow {
  portfolio_id: string
  label: string
  description: string
  ann_vol_pct: number
  bad_day_var99_pct: number
  dd_2022_pct: number | null
  dd_2023_banks_pct: number | null
  is_current: boolean
}

export interface CrisisHighlight {
  id: string
  label: string
  sector_tag: string
  max_drawdown_pct: number
  total_return_pct: number
  worst_day_pct: number
  worst_day_date: string
  note: string
}

export interface AnalyzeResponse {
  portfolio_id: string
  portfolio_label: string
  weights: Record<string, number>
  alpha: number
  confidence_pct: number
  horizon_days: number
  as_of: string
  eval_window: {
    start: string
    end: string
    trading_days: number
    holdout_start: string
  }
  portfolio_summary: {
    annualized_vol_pct: number
    max_drawdown_pct: number
    worst_day_pct: number
    worst_day_date: string
  }
  latest_forecasts: Record<string, ModelForecast>
  har_ml_diagnostics: {
    latest_vol_forecast_pct: number | null
    latest_vol_baseline_pct: number | null
    latest_alpha_eff: number | null
    target_alpha: number
    shap_drivers: ShapDriver[]
  }
  aci_ablation?: {
    full_oos: SliceRow | null
    holdout_2024_2026: SliceRow | null
  }
  exposure?: ExposureResponse
  diversification?: DiversificationInfo
  sleep_line?: SleepLineResult
  horizons?: HorizonBand[]
  weather_card?: WeatherCard
  peer_comparison?: PeerComparisonRow[]
  crisis_highlights?: CrisisHighlight[]
  slices: Record<string, SliceRow[]>
  series: BacktestPoint[]
  explanation: {
    headline: string
    drivers: string[]
    disagreement_note: string
    fragility_note: string
    verify_checklist: string[]
  }
  failures: FailureEpisode[]
  warnings: string[]
  meta: Record<string, unknown>
  disclaimer: string
}

export interface RegimeResponse {
  as_of: string
  absorption_ratio: number
  absorption_percentile: number
  absorption_delta_1y: number
  fragility_tier: 'low' | 'moderate' | 'high'
  fragility_label: string
  vix_latest: number | null
  eq_bond_corr_latest: number | null
  eq_bond_corr_2013_2019_avg: number | null
  eq_bond_corr_2022_avg: number | null
  absorption_history: { date: string; value: number }[]
  eq_bond_history: { date: string; corr: number }[]
  correlation_matrices: {
    tickers: string[]
    recent_63d: number[][]
    long_run: number[][]
    covid_2020: number[][]
    inflation_2022: number[][]
  }
}

export interface CrisisReplay {
  id: string
  label: string
  sector_tag?: string
  start: string
  end: string
  note: string
  available: boolean
  excluded_tickers: string[]
  message?: string
  trading_days?: number
  total_return_pct?: number
  max_drawdown_pct?: number
  worst_day_pct?: number
  worst_day_date?: string
  pre_crisis_vol_ann_pct?: number | null
  crisis_vol_ann_pct?: number
  pre_crisis_normal_var99_pct?: number | null
  pre_crisis_normal_es99_pct?: number | null
  naive_var99_breaches?: number | null
  expected_var99_breaches?: number
  series?: { date: string; cum_pct: number; dd_pct: number; daily_pct: number }[]
}

export interface StressResponse {
  portfolio_id: string
  portfolio_label: string
  weights: Record<string, number>
  historical_replays: CrisisReplay[]
  custom_shock: {
    alpha: number
    horizon_days: number
    dist_note: string
    baseline_normal: { vol_pct: number; var_pct: number; es_pct: number }
    stressed: { vol_pct: number; var_pct: number; es_pct: number; var_multiplier: number }
    decomposition_pct_of_var: {
      baseline_normal_var_pct: number
      vol_shock_delta_pp: number
      corr_shock_delta_pp: number
      fat_tail_delta_pp: number
      interaction_delta_pp: number
    }
    assumptions_note: string
    warnings: string[]
  }
}

export interface SyntheticWorldResult {
  world_id: string
  label: string
  description: string
  hypothesis: string
  eval_days: number
  alpha: number
  models: (SliceRow & {
    mae_vs_true_var_bps: number
    mae_vs_true_es_bps?: number
    mean_bias_bps?: number
  })[]
  sample_series: {
    date: string
    ret_pct: number
    true_var_pct: number
    normal_var_pct: number
    gjr_var_pct: number
    har_ml_agaci_var_pct: number
  }[]
}

export interface WeatherStorm {
  id: string
  icon: 'sun' | 'rain' | 'bank' | 'storm' | 'wave' | 'zap'
  label: string
  subtitle: string
  pct_change: number
  max_drawdown_pct?: number
  total_return_pct?: number
  is_range: boolean
  recovery_label: string
  recovery_months: number | null
  still_recovering?: boolean
  story: string
  peer_callout: { banks_pct: number; ai_pct: number; text: string } | null
}

export interface WeatherCard {
  portfolio_id: string
  label: string
  weights?: Record<string, number>
  weather: {
    id: string
    label: string
    theme: 'calm' | 'breezy' | 'waves' | 'choppy' | 'stormy'
    one_liner: string
    arc_score: number
    priips_scale: number
    ann_vol_pct: number
    es975_pct: number
    var975_pct: number
    var99_pct?: number
    es99_pct?: number
  }
  comfort: {
    median_daily_abs_pct: number | null
    pct_days_within_5pct_of_high: number | null
    rolling_1y_p10_pct: number | null
    rolling_1y_median_pct: number | null
    rolling_1y_p90_pct: number | null
    positive_1y_windows_pct: number | null
    years_covered: number
  }
  diversification: DiversificationInfo
  horizons: HorizonBand[]
  sleep_line: SleepLineResult
  storms: WeatherStorm[]
  race_by_storm: Record<string, { id: string; label: string; pct: number; is_current: boolean }[]>
  crash_paths?: Record<string, CrashPathData>
  ai_xray?: AiXRay
  sectors: SectorExposure[]
  holdings?: HoldingExposure[]
  concentration: ExposureResponse['concentration']
  beta_profile: ExposureResponse['beta_profile']
  top_surprises?: FailureEpisode[]
}

export interface AlphaScorecard {
  alpha: number
  total: number
  har_ml_agaci_kupiec_pass: number
  har_ml_agaci_cc_pass: number
  har_ml_agaci_zero_red: number
  normal_kupiec_pass: number
  garch_kupiec_pass: number
  gjr_kupiec_pass: number
  period_label: string
}

export interface WeatherSummaryResponse {
  as_of: string
  total_portfolios: number
  trust_scorecard: {
    frtb_975: AlphaScorecard
    legacy_99: AlphaScorecard
  }
  markers: Record<string, { label: string; arc_score: number; priips_scale: number }>
  cards: Record<string, WeatherCard>
}

export interface MixDiffResponse {
  from_id: string
  to_id: string
  from_label: string
  to_label: string
  es975_from_pct: number
  es975_to_pct: number
  es975_delta_pp: number
  rough_day_from_pct: number
  rough_day_to_pct: number
  rough_day_delta_pp: number
  vol_from_pct: number
  vol_to_pct: number
  enb_from?: number
  enb_to?: number
  dd_2022_from_pct: number | null
  dd_2022_to_pct: number | null
  rec_2022_from: string | null
  rec_2022_to: string | null
  note: string
}

export interface SyntheticResponse {
  seed: number
  n_days_per_world: number
  alpha: number
  worlds: SyntheticWorldResult[]
  worlds_99?: SyntheticWorldResult[]
}

export interface SavedMix {
  id: string
  name: string
  savedAt: string
  currency: CurrencyCode
  amounts: Record<string, number>
  priipsScale: number
  es975Pct: number
  annVolPct: number
  lwEnb?: number
}
