import type { AstroBody } from '@/types/astro'
import type { Lang } from './i18n'

export const BELOW = -1
export const CARD8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

export const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export const norm = (x: number) => ((x % 360) + 360) % 360
export const angDiff = (x: number, y: number) => ((x - y + 540) % 360) - 180

export function dm(x: number, digits = 1): string {
  const s = x < 0 ? '-' : ''
  const ax = Math.abs(x)
  let d = Math.floor(ax)
  let m = +((ax - d) * 60).toFixed(digits)
  if (m >= 60) {
    d += 1
    m = 0
  }
  if (d === 360) d = 0
  return `${d || m ? s : ''}${d}°${m.toFixed(digits).padStart(digits + 3, '0')}′`
}

export function deg1(x: number): string {
  const s = x.toFixed(1)
  return s === '-0.0' ? '0.0' : s
}

export function zn1(x: number): string {
  const s = x.toFixed(1)
  return (s === '360.0' ? '0.0' : s).padStart(5, '0')
}

export function decNS(x: number): string {
  return `${x >= 0 ? 'N' : 'S'} ${dm(Math.abs(x))}`
}

export function fmtHMS(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

export function parseTime(s: string): [number, number, number] | null {
  const m = /^(\d{1,2})\s*[:.h\s]\s*(\d{2})(?:\s*[:.m\s]\s*(\d{2})\s*s?)?$/i.exec(s) || /^(\d{2})(\d{2})(\d{2})?$/.exec(s)
  if (!m) return null
  const v: [number, number, number] = [+m[1], +m[2], +(m[3] || 0)]
  return v[0] > 23 || v[1] > 59 || v[2] > 59 ? null : v
}

export function ew(x: number, n: number): string {
  return `${Math.abs(x).toFixed(n)}°` + (Math.abs(x) < 0.5 * 10 ** -n ? '' : x > 0 ? ' E' : ' W')
}

const GREEK: Record<string, string> = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  ζ: 'zeta',
  η: 'eta',
  θ: 'theta',
  ι: 'iota',
  κ: 'kappa',
  λ: 'lambda',
  σ: 'sigma',
}

export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/[α-ω]/g, (c) => GREEK[c] || c)
    .normalize('NFD')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '')
}

export function bodyLabel(b: AstroBody, lang: Lang): string {
  if (b.group === 'star') return `${b.name} (${b.vn}) · mag ${b.mag}`
  return lang === 'vi' ? `${b.name} — ${b.vn}` : b.name
}

export function bodyKeywords(b: AstroBody): string[] {
  const raw = [b.name, b.vn, fold(b.name), fold(b.vn)]
  const expanded = b.vn.replace(/[α-ω]/g, (c) => GREEK[c] || c)
  if (expanded !== b.vn) raw.push(expanded)
  if (b.group === 'star' && b.mag != null) raw.push(`mag ${b.mag}`)
  return Array.from(new Set(raw.filter(Boolean)))
}

export function headingFrom(a: number, b: number, g: number): number {
  const r = Math.PI / 180
  const ca = Math.cos(a * r)
  const sa = Math.sin(a * r)
  const sb = Math.sin(b * r)
  const sg = Math.sin(g * r)
  const cg = Math.cos(g * r)
  const E = -ca * sg - sa * sb * cg
  const N = -sa * sg + ca * sb * cg
  if (Math.hypot(E, N) > 0.35) return norm(Math.atan2(E, N) / r)
  const ang = (screen.orientation && screen.orientation.angle) || 0
  return norm(360 - a + ang)
}

export function backVector(a: number, b: number, g: number): { E: number; N: number; U: number } {
  const r = Math.PI / 180
  const ca = Math.cos(a * r)
  const sa = Math.sin(a * r)
  const sb = Math.sin(b * r)
  const cb = Math.cos(b * r)
  const sg = Math.sin(g * r)
  const cg = Math.cos(g * r)
  return { E: -ca * sg - sa * sb * cg, N: -sa * sg + ca * sb * cg, U: -cb * cg }
}

export function parseStrictNumber(raw: string): number {
  const s = raw.trim()
  if (s === '') return NaN
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return -1
  return parseFloat(s)
}
