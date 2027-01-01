import type { CurrencyCode, ThemeMode } from '../types'

const SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
}

export const CURRENCY_PRESETS: Record<CurrencyCode, { label: string; amounts: number[]; defaultAmt: number }> = {
  USD: { label: '$ USD', amounts: [1000, 10000, 50000], defaultAmt: 10000 },
  INR: { label: '₹ INR', amounts: [10000, 100000, 500000], defaultAmt: 100000 },
  EUR: { label: '€ EUR', amounts: [1000, 10000, 50000], defaultAmt: 10000 },
  GBP: { label: '£ GBP', amounts: [1000, 10000, 50000], defaultAmt: 10000 },
}

export function fmtAmount(value: number, currency: CurrencyCode, signed = false): string {
  const sym = SYMBOLS[currency]
  const abs = Math.abs(value)
  const locale = currency === 'INR' ? 'en-IN' : 'en-US'
  const rounded = abs >= 1000 ? Math.round(abs) : Number(abs.toFixed(0))
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(rounded)
  if (signed) {
    if (value < -0.49) return `-${sym}${num}`
    if (value > 0.49) return `+${sym}${num}`
    return `${sym}0`
  }
  return `${value < -0.49 ? '-' : ''}${sym}${num}`
}

export function fmtPctAsMoney(pct: number, amount: number, currency: CurrencyCode, signed = true): string {
  return fmtAmount((pct / 100) * amount, currency, signed)
}

export function chartPalette(theme: ThemeMode) {
  const dark = theme === 'dark'
  return {
    text: dark ? '#F1F5F9' : '#0F172A',
    sub: dark ? '#94A3B8' : '#64748B',
    grid: dark ? 'rgba(148,163,184,0.10)' : 'rgba(15,23,42,0.07)',
    axis: dark ? 'rgba(148,163,184,0.20)' : 'rgba(15,23,42,0.15)',
    tooltipBg: dark ? '#0D1522' : '#FFFFFF',
    tooltipBorder: dark ? 'rgba(148,163,184,0.25)' : '#CBD5E1',
    tooltipText: dark ? '#F1F5F9' : '#0F172A',
    brand: dark ? '#10B981' : '#00B386',
    blue: dark ? '#38BDF8' : '#0284C7',
    coral: dark ? '#F43F5E' : '#EB5B3C',
    amber: dark ? '#F59E0B' : '#D97706',
    violet: dark ? '#A78BFA' : '#7C3AED',
    slate: dark ? '#64748B' : '#94A3B8',
    heatMid: dark ? '#152236' : '#F1F5F9',
    heatBorder: dark ? '#0A1018' : '#FFFFFF',
    barBase: dark ? 'rgba(100,116,139,0.36)' : 'rgba(100,116,139,0.26)',
  }
}
