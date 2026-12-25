export type BodyGroup = 'sun' | 'moon' | 'planet' | 'star'

export interface AstroBody {
  id: string
  name: string
  vn: string
  group: BodyGroup
  mag?: number
}

export interface ComputeResult {
  zn: number
  hc: number
  hcGeo?: number
  gha: number
  dec: number
  lha: number
  sha?: number
  ghaAries?: number
  hp?: number
  sd?: number
  deltaT?: number
}

export interface SkyPoint {
  id: string
  name: string
  group: BodyGroup | 'extra'
  az: number
  alt: number
  mag: number
}

export interface Constellation {
  en: string
  vi: string
  lines: [string | number, string | number][]
}

export interface AstroApi {
  compute(id: string, date: Date, lat: number, lon: number): ComputeResult
  compassError(zn: number, bearing: number): number
  compassLimit(type: 'gyro' | 'mag', error: number, lat: number): { limit: number | null; over: boolean }
  sunRiseSet(t0: number, lat: number, lon: number): { rise: number | null; set: number | null; up?: boolean }
  skyPositions(date: Date, lat: number, lon: number): Record<string, SkyPoint>
  deltaT(dateOrYear: Date | number): number
  CONSTELLATIONS: Constellation[]
  EXTRA: unknown[]
  lineKey(k: string | number): string
  BODIES: AstroBody[]
  STARS: unknown[]
}

declare global {
  interface Window {
    Astro: AstroApi
    __APP_VER__?: string
  }
}
