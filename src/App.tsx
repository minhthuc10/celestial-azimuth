import {
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Crosshair,
  Download,
  Eye,
  HelpCircle,
  LocateFixed,
  Minus,
  Moon,
  Orbit,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassCard,
  GlassSurfaceProvider,
  GlassTabs,
  setGlassTempo,
  type GlassSurface,
} from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from '@/components/liquid-glass/glass-dialog'
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from '@/components/liquid-glass/glass-popover'
import { GlassSearch, type GlassSearchItem, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { GlassSelect, type GlassSelectOption } from '@/components/liquid-glass/glass-select'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { SkyCanvas, type SkyCanvasHandle, type SkyMode } from '@/components/SkyCanvas'
import {
  BELOW,
  bodyKeywords,
  bodyLabel,
  decNS,
  deg1,
  dm,
  ew,
  fmtHMS,
  pad,
  parseStrictNumber,
  parseTime,
  zn1,
} from '@/lib/format'
import { I18N, type AppTheme, type Lang } from '@/lib/i18n'
import type { BodyGroup } from '@/types/astro'

type TimeMode = 'utc' | 'zt'
type StarSort = 'name' | 'mag'

const GROUPS: BodyGroup[] = ['sun', 'moon', 'planet', 'star']
const RECENT_MAX = 5

function getInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark' || saved === 'night') return saved
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark'
  } catch {
    // ignore storage errors
  }
  return 'light'
}

function getInitialLang(): Lang {
  try {
    return localStorage.getItem('lang') === 'vi' ? 'vi' : 'en'
  } catch {
    return 'en'
  }
}

function getInitialRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem('recentStars') || '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function getInitialPos() {
  try {
    const a = JSON.parse(localStorage.getItem('lastPos') || 'null')
    if (Array.isArray(a) && a.length === 7) {
      return {
        latD: String(a[0]),
        latM: String(a[1]),
        latH: a[2] === 'S' ? ('S' as const) : ('N' as const),
        lonD: String(a[3]),
        lonM: String(a[4]),
        lonH: a[5] === 'W' ? ('W' as const) : ('E' as const),
        zd: String(a[6]),
        posNote: 'pos_last' as '' | 'pos_demo' | 'pos_last',
      }
    }
  } catch {
    // ignore
  }
  return {
    latD: '10',
    latM: '45.0',
    latH: 'N' as 'N' | 'S',
    lonD: '106',
    lonM: '42.0',
    lonH: 'E' as 'E' | 'W',
    zd: '-7',
    posNote: 'pos_demo' as '' | 'pos_demo' | 'pos_last',
  }
}

function formatDateTimePair(d: Date, zdVal: string) {
  const zd = parseFloat(zdVal) || 0
  const zt = new Date(d.getTime() - zd * 3600000)
  return {
    utcDate: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    utcTime: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
    ztDate: `${zt.getUTCFullYear()}-${pad(zt.getUTCMonth() + 1)}-${pad(zt.getUTCDate())}`,
    ztTime: `${pad(zt.getUTCHours())}:${pad(zt.getUTCMinutes())}:${pad(zt.getUTCSeconds())}`,
  }
}

export default function App() {
  const Astro = window.Astro
  const initPos = useMemo(() => getInitialPos(), [])
  const initDt = useMemo(() => {
    const now = new Date()
    now.setUTCMilliseconds(0)
    return formatDateTimePair(now, initPos.zd)
  }, [initPos.zd])

  const [theme, setTheme] = useState<AppTheme>(getInitialTheme)
  const [lang, setLang] = useState<Lang>(getInitialLang)
  const [clearLiquid, setClearLiquid] = useState<boolean>(() => {
    try {
      return localStorage.getItem('glassSurface') === 'liquid'
    } catch {
      return false
    }
  })
  const surface: GlassSurface = clearLiquid ? 'liquid' : 'hybrid'

  // Position state
  const [latD, setLatD] = useState(initPos.latD)
  const [latM, setLatM] = useState(initPos.latM)
  const [latH, setLatH] = useState<'N' | 'S'>(initPos.latH)
  const [lonD, setLonD] = useState(initPos.lonD)
  const [lonM, setLonM] = useState(initPos.lonM)
  const [lonH, setLonH] = useState<'E' | 'W'>(initPos.lonH)
  const [posNote, setPosNote] = useState<'' | 'pos_demo' | 'pos_last'>(initPos.posNote)

  // GPS state
  const [gpsRunning, setGpsRunning] = useState(false)
  const [gpsElapsed, setGpsElapsed] = useState(0)
  const [gpsCoarse, setGpsCoarse] = useState<GeolocationPosition | null>(null)
  const [gpsStatus, setGpsStatus] = useState<{ kind: 'info' | 'ok' | 'err'; text: string }>({ kind: 'info', text: '' })
  const gpsStopRef = useRef<(() => void) | null>(null)

  // Time state
  const [timeMode, setTimeMode] = useState<TimeMode>('utc')
  const [utcDate, setUtcDate] = useState(initDt.utcDate)
  const [utcTime, setUtcTime] = useState(initDt.utcTime)
  const [ztDate, setZtDate] = useState(initDt.ztDate)
  const [ztTime, setZtTime] = useState(initDt.ztTime)
  const [zd, setZd] = useState(initPos.zd)

  // Body state
  const [bodyId, setBodyId] = useState('sun')
  const [recentStars, setRecentStars] = useState<string[]>(getInitialRecent)
  const [starSort, setStarSort] = useState<StarSort>(() => {
    try {
      return localStorage.getItem('starSort') === 'mag' ? 'mag' : 'name'
    } catch {
      return 'name'
    }
  })

  // Bearing state
  const [brg, setBrg] = useState('')
  const [mbrg, setMbrg] = useState('')
  const [vari, setVari] = useState('')
  const [varH, setVarH] = useState<'E' | 'W'>('E')

  // Result details accordion
  const [detailsOpen, setDetailsOpen] = useState(false)

  // Sky view state
  const skyRef = useRef<SkyCanvasHandle | null>(null)
  const [skyMode, setSkyMode] = useState<SkyMode>(() => {
    try {
      return localStorage.getItem('skyMode') === 'disk' ? 'disk' : 'sphere'
    } catch {
      return 'sphere'
    }
  })
  const [skyOffsetMin, setSkyOffsetMin] = useState(0)
  const [compOffset, setCompOffset] = useState('0')
  const [skyStatus, setSkyStatus] = useState<{ kind: 'info' | 'err'; text: string }>({ kind: 'info', text: '' })
  const [facingState, setFacingState] = useState({ facing: 0, compass: false })

  // Pinned bar & SW update
  const headerRef = useRef<HTMLElement | null>(null)
  const resultRef = useRef<HTMLElement | null>(null)
  const [pinVisible, setPinVisible] = useState(false)
  const [updVisible, setUpdVisible] = useState(false)
  const [updating, setUpdating] = useState(false)

  const t = I18N[lang]

  // Apply theme classes & theme-color meta tag synchronously before paint/GlassLens measurement
  useLayoutEffect(() => {
    const el = document.documentElement
    el.classList.toggle('dark', theme === 'dark' || theme === 'night')
    el.classList.toggle('night', theme === 'night')
    const meta = document.querySelector('meta[name=theme-color]')
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F5F5F7' : '#000000')
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // ignore
    }
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem('lang', lang)
    } catch {
      // ignore
    }
  }, [lang])

  useEffect(() => {
    try {
      localStorage.setItem('glassSurface', clearLiquid ? 'liquid' : 'hybrid')
    } catch {
      // ignore
    }
  }, [clearLiquid])

  useEffect(() => {
    try {
      localStorage.setItem('starSort', starSort)
    } catch {
      // ignore
    }
  }, [starSort])

  useEffect(() => {
    try {
      localStorage.setItem('skyMode', skyMode)
    } catch {
      // ignore
    }
  }, [skyMode])

  // Use snappy 250ms Liquid Glass spring tempo across the app for responsive iOS/iPadOS touch feel
  useEffect(() => {
    setGlassTempo('quick')
  }, [])

  // Track pinned floating bar visibility without main-thread scroll layout thrashing
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        ([entry]) => setPinVisible(!entry.isIntersecting),
        { threshold: 0 },
      )
      io.observe(el)
      return () => io.disconnect()
    }
    const updatePin = () => setPinVisible(el.getBoundingClientRect().bottom < 0)
    window.addEventListener('scroll', updatePin, { passive: true })
    updatePin()
    return () => window.removeEventListener('scroll', updatePin)
  }, [])

  // Only re-render App when SkyCanvas cardinal button highlight or compass toggle actually changes
  const handleFacingStateChange = useCallback((next: { facing: number; compass: boolean }) => {
    setFacingState((prev) => {
      const prevCard = Math.round(prev.facing) % 360
      const nextCard = Math.round(next.facing) % 360
      const prevKey = !prev.compass && (prevCard === 0 || prevCard === 90 || prevCard === 180 || prevCard === 270) ? prevCard : -1
      const nextKey = !next.compass && (nextCard === 0 || nextCard === 90 || nextCard === 180 || nextCard === 270) ? nextCard : -1
      if (prev.compass === next.compass && prevKey === nextKey) return prev
      return next
    })
  }, [])

  // Service worker registration & update detection
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return
    navigator.serviceWorker.register('sw.js').catch(() => {})
    const appVer = window.__APP_VER__ || 'azimuth-v50'
    const checkUpdate = async () => {
      if (!navigator.onLine || document.hidden) return
      try {
        const txt = await (await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' })).text()
        const v = (txt.match(/VERSION = '([^']+)'/) || [])[1]
        if (v && v !== appVer) setUpdVisible(true)
      } catch {
        // ignore network errors
      }
    }
    if (/[?&]u=/.test(location.search)) history.replaceState(null, '', location.pathname)
    void checkUpdate()
    document.addEventListener('visibilitychange', checkUpdate)
    window.addEventListener('online', checkUpdate)
    return () => {
      document.removeEventListener('visibilitychange', checkUpdate)
      window.removeEventListener('online', checkUpdate)
    }
  }, [])

  // Save position to localStorage when user has modified from demo
  useEffect(() => {
    if (posNote === 'pos_demo') return
    try {
      localStorage.setItem('lastPos', JSON.stringify([latD, latM, latH, lonD, lonM, lonH, zd]))
    } catch {
      // ignore
    }
  }, [latD, latM, latH, lonD, lonM, lonH, zd, posNote])

  // Parse position
  const pos = useMemo(() => {
    const ld = parseStrictNumber(latD)
    const lm = latM.trim() === '' ? 0 : parseStrictNumber(latM)
    const nd = parseStrictNumber(lonD)
    const nm = lonM.trim() === '' ? 0 : parseStrictNumber(lonM)
    if ([ld, lm, nd, nm].some((x) => Number.isNaN(x) || x === -1)) return { err: t.e_pos as string }
    if (lm < 0 || lm >= 60 || nm < 0 || nm >= 60) return { err: t.e_min as string }
    if ((ld % 1 && lm) || (nd % 1 && nm)) return { err: t.e_dec as string }
    let lat = ld + lm / 60
    let lon = nd + nm / 60
    if (lat > 90 || lon > 180 || ld < 0 || nd < 0) return { err: t.e_range as string }
    if (latH === 'S') lat = -lat
    if (lonH === 'W') lon = -lon
    return { lat, lon, err: null as string | null }
  }, [latD, latM, latH, lonD, lonM, lonH, t])

  // Parse UTC date
  const tm = useMemo(() => {
    const dStr = timeMode === 'utc' ? utcDate : ztDate
    const tStr = (timeMode === 'utc' ? utcTime : ztTime).trim()
    if (!dStr || !tStr) return { date: null as Date | null, err: t.e_dt as string }
    const [y, mo, d] = dStr.split('-').map(Number)
    const hms = parseTime(tStr)
    if (!y || y < 1950 || y > 2100) return { date: null as Date | null, err: t.e_year as string }
    if (!hms) return { date: null as Date | null, err: t.e_time as string }
    let ms = Date.UTC(y, mo - 1, d, ...hms)
    if (timeMode === 'zt') {
      const z = parseFloat(zd)
      if (Number.isNaN(z) || z < -14 || z > 12) return { date: null as Date | null, err: t.e_zd as string }
      ms += z * 3600000
    }
    return { date: new Date(ms), err: null as string | null }
  }, [timeMode, utcDate, utcTime, ztDate, ztTime, zd, t])

  // Sunrise / Sunset calculation
  const sunInfo = useMemo(() => {
    if (!Astro || !Astro.sunRiseSet || pos.err || !tm.date || pos.lat == null || pos.lon == null) return null
    const zone = (timeMode === 'zt' ? -parseFloat(zd) : Math.round(pos.lon / 15)) * 3600000
    const t0 = Math.floor((tm.date.getTime() + zone) / 86400000) * 86400000 - zone
    const s = Astro.sunRiseSet(t0, pos.lat, pos.lon)
    if (!s.rise && !s.set) return { allDay: s.up ? t.sun_up : t.sun_down }
    const shift = timeMode === 'zt' ? zone : 0
    const today = fmtHMS(new Date(tm.date.getTime() + shift)).slice(0, 10)
    const hm = (ms: number | null) => {
      if (!ms) return '—'
      const x = fmtHMS(new Date(ms + shift + 30000))
      return x.slice(11, 16) + (x.slice(0, 10) === today ? '' : ` (${x.slice(8, 10)}/${x.slice(5, 7)})`)
    }
    return { rise: hm(s.rise), set: hm(s.set), unit: timeMode === 'zt' ? t.sun_zt : 'UTC' }
  }, [Astro, pos, tm.date, timeMode, zd, t])

  // Astronomical computation & compass errors
  const calc = useMemo(() => {
    if (!Astro || pos.err || tm.err || !tm.date || pos.lat == null || pos.lon == null) return null
    const b = Astro.BODIES.find((x) => x.id === bodyId) || Astro.BODIES[0]
    const r = Astro.compute(b.id, tm.date, pos.lat, pos.lon)

    const brgNum = parseStrictNumber(brg)
    const brgOk = !Number.isNaN(brgNum) && brgNum >= 0 && brgNum <= 360
    const mbNum = parseStrictNumber(mbrg)
    const mbOk = !Number.isNaN(mbNum) && mbNum >= 0 && mbNum <= 360
    const vaNum = parseStrictNumber(vari)
    const vaOk = !Number.isNaN(vaNum) && vaNum >= 0 && vaNum <= 180

    const calcFormula = (bearing: number) => {
      const e = Astro.compassError(r.zn, bearing)
      const wrap = r.zn - (bearing % 360)
      const znTxt = (r.zn + (wrap < -180 ? 360 : 0)).toFixed(2)
      const brgTxt = +((bearing % 360) + (wrap > 180 ? 360 : 0)).toFixed(2)
      return `Zn ${znTxt}° − ${brgTxt}° = ${e >= 0 ? '+' : ''}${e.toFixed(2)}°`
    }
    const side = (e: number) => (Math.abs(e) < 0.05 ? t.negl : e > 0 ? t.low : t.high)
    const limOf = (type: 'gyro' | 'mag', x: number) => (r.hc < BELOW || !Astro.compassLimit ? null : Astro.compassLimit(type, x, pos.lat))

    const limWarns: { severe: boolean; text: string }[] = []
    let big = false
    let pinLbl = 'Gyro Err'
    let pinVal: number | null = null
    let pinLim: { limit: number | null; over: boolean } | null = null

    let gyroBox: {
      title: string
      val: number | null
      formula: string
      limit: { limit: number | null; over: boolean } | null
      rangeErr?: string
    } | null = null

    if (brgOk) {
      const e = Astro.compassError(r.zn, brgNum)
      const l = limOf('gyro', e)
      gyroBox = { title: t.gyro_title, val: e, formula: `${calcFormula(brgNum)} · ${side(e)}`, limit: l }
      if (l && l.over && l.limit != null) limWarns.push({ severe: true, text: t.w_lim_gyro(Math.abs(e).toFixed(2), l.limit.toFixed(2)) })
      pinVal = e
      pinLim = l
      big = Math.abs(e) > 5
    } else if (!Number.isNaN(brgNum)) {
      gyroBox = { title: t.gyro_title, val: null, formula: '', limit: null, rangeErr: t.brg_range }
    }

    let magBox: {
      title: string
      val: number | null
      lines: string[]
      limit: { limit: number | null; over: boolean } | null
      needsVar?: boolean
      rangeErr?: string
    } | null = null

    if (mbOk) {
      const e = Astro.compassError(r.zn, mbNum)
      if (vaOk) {
        const v = varH === 'W' ? -vaNum : vaNum
        const d = Astro.compassError(e, v)
        const l = limOf('mag', d)
        magBox = {
          title: t.dev_title,
          val: d,
          lines: [`Error: ${calcFormula(mbNum)}`, `Dev = Error ${ew(e, 2)} − Var ${ew(v, 2)} = ${ew(d, 2)}`],
          limit: l,
        }
        if (l && l.over && l.limit != null) limWarns.push({ severe: true, text: t.w_lim_mag(Math.abs(d).toFixed(2), l.limit.toFixed(2)) })
        big = big || Math.abs(d) > 5
        if (Number.isNaN(brgNum)) {
          pinLbl = 'Mag Dev'
          pinVal = d
          pinLim = l
        }
      } else {
        magBox = {
          title: t.mag_title,
          val: e,
          lines: [`${calcFormula(mbNum)} · ${side(e)}`],
          limit: null,
          needsVar: true,
        }
        if (Math.abs(e) > 30) limWarns.push({ severe: true, text: t.w_mag_big })
        if (Number.isNaN(brgNum)) {
          pinLbl = 'Mag Err'
          pinVal = e
        }
      }
    } else if (!Number.isNaN(mbNum)) {
      magBox = { title: t.mag_title, val: null, lines: [], limit: null, rangeErr: t.brg_range }
    }

    const rows: [string, string][] = [
      [t.t_gha, dm(r.gha)],
      [t.t_dec, decNS(r.dec)],
      [t.t_lha, dm(r.lha)],
    ]
    if (b.group === 'star') {
      if (r.sha != null) rows.unshift([t.t_sha, dm(r.sha)])
      if (r.ghaAries != null) rows.unshift([t.t_aries, dm(r.ghaAries)])
    }
    if (b.id === 'moon') {
      if (r.hp != null) rows.push([t.t_hp, dm(r.hp)])
      if (r.hcGeo != null) rows.push([t.t_hcgeo, dm(r.hcGeo)])
    }
    if (r.sd) rows.push([t.t_sd, `${(r.sd * 60).toFixed(1)}′`])
    rows.push([t.t_pos, `${decNS(pos.lat)}  ${pos.lon >= 0 ? 'E' : 'W'} ${dm(Math.abs(pos.lon))}`])
    rows.push([t.t_utc, fmtHMS(tm.date)])
    if (r.deltaT != null) rows.push(['ΔT (TT − UT)', `${r.deltaT.toFixed(1)} s`])

    const warns: { severe: boolean; text: string }[] = []
    if (timeMode === 'zt') {
      const z = parseFloat(zd)
      const exp = -Math.round(pos.lon / 15) || 0
      if (Math.abs((((z - exp) % 24 + 36) % 24) - 12) > 3) {
        warns.push({ severe: true, text: t.w_zd(z > 0 ? `+${z}` : z, exp > 0 ? `+${exp}` : exp) })
      }
    }
    if (r.hc < BELOW) warns.push({ severe: true, text: t.w_below(dm(r.hc)) })
    else if (r.hc < 0) warns.push({ severe: false, text: t.w_near(dm(r.hc)) })
    else if (r.hc > 30) warns.push({ severe: false, text: t.w_high })
    warns.push(...limWarns)
    if (big) warns.push({ severe: true, text: t.w_big })
    if (b.id === 'moon' && r.hc >= 0) warns.push({ severe: false, text: t.w_moon })

    let pinErr = '—'
    let pinErrBad = false
    if (pinVal != null) {
      const w = Math.abs(pinVal) < 0.05 ? '' : pinVal > 0 ? 'E' : 'W'
      pinErr = `${Math.abs(pinVal).toFixed(1)}°${w}`
      pinErrBad = Boolean(pinLim && pinLim.over)
    } else if (!Number.isNaN(brgNum) || !Number.isNaN(mbNum)) {
      pinErr = '0–360'
      pinErrBad = true
      if (Number.isNaN(brgNum)) pinLbl = 'Mag Err'
    }

    return { body: b, r, gyroBox, magBox, rows, warns, pinLbl, pinErr, pinErrBad }
  }, [Astro, pos, tm, bodyId, brg, mbrg, vari, varH, timeMode, zd, t])

  // Record recent star selection
  const selectBody = useCallback(
    (id: string, announce = false) => {
      setBodyId(id)
      const b = Astro?.BODIES.find((x) => x.id === id)
      if (b && b.group === 'star') {
        setRecentStars((prev) => {
          const next = [id, ...prev.filter((x) => x !== id)].slice(0, RECENT_MAX)
          try {
            localStorage.setItem('recentStars', JSON.stringify(next))
          } catch {
            // ignore
          }
          return next
        })
      }
      if (announce && b) {
        toast.info(t.toast_body_selected(b.name))
      }
    },
    [Astro, t],
  )

  // Build grouped options for GlassSelect
  const selectOptions = useMemo<GlassSelectOption[]>(() => {
    if (!Astro) return []
    const opts: GlassSelectOption[] = []
    const recent = recentStars
      .map((id) => Astro.BODIES.find((b) => b.id === id))
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
    for (const b of recent) {
      opts.push({ value: `recent:${b.id}`, label: bodyLabel(b, lang), group: t.g_recent })
    }
    for (const g of GROUPS) {
      const items = Astro.BODIES.filter((b) => b.group === g)
      if (g === 'star') {
        items.sort((a, b) => (starSort === 'mag' ? (a.mag ?? 9) - (b.mag ?? 9) : 0) || a.name.localeCompare(b.name, 'en'))
      }
      const grpLabel = t[`g_${g}` as 'g_sun' | 'g_moon' | 'g_planet' | 'g_star']
      for (const b of items) {
        opts.push({ value: b.id, label: bodyLabel(b, lang), group: grpLabel })
      }
    }
    return opts
  }, [Astro, recentStars, starSort, lang, t])

  // Build layers for GlassSearch
  const searchLayers = useMemo<GlassSearchLayer[]>(() => {
    if (!Astro) return []
    const toItem = (b: (typeof Astro.BODIES)[number]): GlassSearchItem => ({
      value: b.id,
      label: b.name,
      description: b.group === 'star' ? `${b.vn} · mag ${b.mag}` : lang === 'vi' ? b.vn : b.group,
      keywords: bodyKeywords(b),
    })
    const stars = Astro.BODIES.filter((b) => b.group === 'star').sort(
      (a, b) => (starSort === 'mag' ? (a.mag ?? 9) - (b.mag ?? 9) : 0) || a.name.localeCompare(b.name, 'en'),
    )
    return [
      {
        value: 'sunmoon',
        label: t.g_sunmoon,
        icon: <Sun className="size-4" />,
        items: Astro.BODIES.filter((b) => b.group === 'sun' || b.group === 'moon').map(toItem),
      },
      {
        value: 'planet',
        label: t.g_planet,
        icon: <Orbit className="size-4" />,
        items: Astro.BODIES.filter((b) => b.group === 'planet').map(toItem),
      },
      {
        value: 'star',
        label: t.g_star,
        icon: <Sparkles className="size-4" />,
        items: stars.map(toItem),
      },
    ]
  }, [Astro, lang, starSort, t])

  // Time helpers
  const fillDateTime = useCallback(
    (d: Date) => {
      const next = formatDateTimePair(d, zd)
      setUtcDate(next.utcDate)
      setUtcTime(next.utcTime)
      setZtDate(next.ztDate)
      setZtTime(next.ztTime)
    },
    [zd],
  )

  const handleSetNow = useCallback(() => {
    const now = new Date()
    now.setUTCMilliseconds(0)
    fillDateTime(now)
  }, [fillDateTime])

  const handleTimeModeChange = useCallback(
    (nextMode: TimeMode) => {
      if (tm.date) fillDateTime(tm.date)
      setTimeMode(nextMode)
    },
    [tm.date, fillDateTime],
  )

  // GPS logic (3-minute continuous watch)
  const stopGps = useCallback(() => {
    if (gpsStopRef.current) {
      gpsStopRef.current()
      gpsStopRef.current = null
    }
  }, [])

  const applyGpsPosition = useCallback(
    (position: GeolocationPosition) => {
      const { latitude, longitude, accuracy } = position.coords
      const splitDegMin = (v: number) => {
        const a = Math.abs(v)
        let D = Math.floor(a)
        let M = +((a - D) * 60).toFixed(1)
        if (M >= 60) {
          D += 1
          M = 0
        }
        return { d: String(D), m: M.toFixed(1) }
      }
      const la = splitDegMin(latitude)
      const lo = splitDegMin(longitude)
      setLatD(la.d)
      setLatM(la.m)
      setLatH(latitude >= 0 ? 'N' : 'S')
      setLonD(lo.d)
      setLonM(lo.m)
      setLonH(longitude >= 0 ? 'E' : 'W')
      setPosNote('')
      const tt = new Date(position.timestamp)
      const ts = `${pad(tt.getUTCHours())}:${pad(tt.getUTCMinutes())}:${pad(tt.getUTCSeconds())}`
      const acc = Math.round(accuracy)
      const msg = accuracy > 1000 ? t.gps_low(acc, ts) : t.gps_ok(acc, ts)
      setGpsStatus({ kind: accuracy > 1000 ? 'err' : 'ok', text: msg })
      toast.success(msg)
    },
    [t],
  )

  const handleToggleGps = useCallback(() => {
    if (gpsStopRef.current) {
      stopGps()
      setGpsStatus({ kind: 'info', text: '' })
      return
    }
    if (!('geolocation' in navigator)) {
      setGpsStatus({ kind: 'err', text: t.gps_nosupport })
      return
    }
    if (!window.isSecureContext) {
      setGpsStatus({ kind: 'err', text: t.gps_insecure })
      return
    }
    const t0 = Date.now()
    let watchId: number | undefined
    let retryTimer: number | undefined
    let coarsePos: GeolocationPosition | null = null
    let active = true

    const cleanup = () => {
      active = false
      clearInterval(tickTimer)
      clearTimeout(retryTimer)
      if (watchId !== undefined) navigator.geolocation.clearWatch(watchId)
      setGpsRunning(false)
      setGpsCoarse(null)
    }

    const startWatch = () => {
      const old = watchId
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          if (!active) return
          if (p.coords.accuracy > 1000) {
            coarsePos = p
            setGpsCoarse(p)
            setGpsStatus({ kind: 'info', text: t.gps_rough((p.coords.accuracy / 1000).toFixed(1)) })
            return
          }
          cleanup()
          gpsStopRef.current = null
          applyGpsPosition(p)
        },
        (e) => {
          if (!active) return
          if (e.code === 1) {
            cleanup()
            gpsStopRef.current = null
            setGpsStatus({ kind: 'err', text: t.gps_e1 + t.gps_manual })
            return
          }
          clearTimeout(retryTimer)
          retryTimer = window.setTimeout(startWatch, 3000)
        },
        { enableHighAccuracy: true, maximumAge: 0 },
      )
      if (old !== undefined) navigator.geolocation.clearWatch(old)
    }

    const tickTimer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - t0) / 1000)
      setGpsElapsed(sec)
      if (sec >= 180) {
        cleanup()
        gpsStopRef.current = null
        if (coarsePos) applyGpsPosition(coarsePos)
        else setGpsStatus({ kind: 'err', text: t.gps_e3 + t.gps_manual })
      }
    }, 1000)

    gpsStopRef.current = cleanup
    setGpsRunning(true)
    setGpsElapsed(0)
    setGpsCoarse(null)
    setGpsStatus({ kind: 'info', text: t.gps_wait })
    startWatch()
  }, [stopGps, applyGpsPosition, t])

  useEffect(() => () => stopGps(), [stopGps])

  const handlePosEdit = () => {
    if (gpsStopRef.current) stopGps()
    setPosNote('')
    setGpsStatus({ kind: 'info', text: '' })
  }

  // Sky time label
  const skyTimeLabel = useMemo(() => {
    if (!tm.date || pos.err) return '—'
    const d = new Date(tm.date.getTime() + skyOffsetMin * 60000)
    const oh = Math.floor(Math.abs(skyOffsetMin) / 60)
    const om = Math.abs(skyOffsetMin) % 60
    return `UTC ${fmtHMS(d).slice(5, 16)} (${skyOffsetMin < 0 ? '−' : '+'}${oh}h${pad(om)})`
  }, [tm.date, pos.err, skyOffsetMin])

  const handleApplySkyTime = () => {
    if (!tm.date) return
    fillDateTime(new Date(tm.date.getTime() + skyOffsetMin * 60000))
    setSkyOffsetMin(0)
    toast.success(t.toast_time_applied)
  }

  const handleInstallUpdate = async () => {
    setUpdating(true)
    try {
      const r = await navigator.serviceWorker.getRegistration()
      if (r) await r.update()
      const w = r && (r.installing || r.waiting)
      if (w) {
        await Promise.race([
          new Promise<void>((ok) => {
            w.onstatechange = () => {
              if (w.state === 'activated' || w.state === 'redundant') ok()
            }
          }),
          new Promise<void>((ok) => setTimeout(ok, 20000)),
        ])
      }
    } catch {
      // ignore
    }
    location.replace(location.pathname + '?u=' + Date.now())
  }

  // Monochrome Apple inverse primary CTA classes (solid black on Light, solid white on Dark, red on Night)
  const primaryCtaClass =
    theme === 'night'
      ? 'night-cta bg-[#ff3030] text-black font-semibold'
      : theme === 'dark'
        ? 'bg-[#f5f5f7] text-[#111111] font-semibold'
        : 'bg-[#111111] text-[#ffffff] font-semibold'

  // Tinted monochrome WebGL2 glass for controls over solid panels (keeps real specular/rim/spring physics without heavy per-frame drawDom snapshots on iPadOS)
  const secondaryGlassClass =
    theme === 'night'
      ? 'bg-[#1b0000] text-[#ff5757]'
      : theme === 'dark'
        ? 'bg-[#202024] text-[#f5f5f7]'
        : 'bg-[#ededf0] text-[#111111]'

  const pinnedCardClass =
    theme === 'night'
      ? 'bg-[#120000]/95 text-[#ff5757]'
      : theme === 'dark'
        ? 'bg-[#141416]/94 text-[#f5f5f7]'
        : 'bg-[#ffffff]/94 text-[#111111]'

  // High-contrast monochrome active pill for all GlassTabs (Light >18:1, Dark >17:1, Night >5.8:1)
  const tabHighlightClass =
    theme === 'night'
      ? 'bg-[#ff3030]'
      : theme === 'dark'
        ? 'bg-[#f5f5f7] shadow-[0_1px_3px_rgba(0,0,0,0.45)]'
        : 'bg-[#111111] shadow-[0_1px_3px_rgba(0,0,0,0.22)]'

  const themeTabsClass =
    'mono-tabs flex flex-1 sm:flex-none [&>[role=radio]]:flex-1 [&>[role=radio]]:min-w-0 sm:[&>[role=radio]]:flex-none sm:[&>[role=radio]]:min-w-[82px]'
  const fullTabsClass = 'mono-tabs flex w-full [&>[role=radio]]:flex-1 [&>[role=radio]]:min-w-0'
  const hemiTabsClass =
    'mono-tabs flex h-[44px] min-w-[96px] [&>[role=radio]]:h-9 [&>[role=radio]]:flex-1 [&>[role=radio]]:px-3'
  const skyTabsClass =
    'mono-tabs flex w-full md:w-auto [&>[role=radio]]:flex-1 [&>[role=radio]]:min-w-0 md:[&>[role=radio]]:flex-none md:[&>[role=radio]]:px-4'

  const controlColor = theme === 'night' ? '#ff3030' : theme === 'dark' ? '#f5f5f7' : '#111111'
  const controlTheme = theme === 'light' ? 'light' : 'dark'

  const gpsDisplayStatus = gpsStatus.text || (posNote ? t[posNote] : '')

  return (
    <GlassSurfaceProvider surface={surface}>
      <div className="min-h-dvh overflow-x-clip pb-10">
        {/* FLOATING PINNED RESULT BAR (WebGL2 tinted GlassCard — smooth 60/120fps scroll on iPadOS, plain cells inside) */}
        {pinVisible && (
          <div className="no-print fixed inset-x-0 top-0 z-30 mx-auto max-w-[1160px] px-3 pt-[calc(env(safe-area-inset-top)+8px)] sm:px-4">
            <GlassCard material="tinted" className={`w-full rounded-[24px] p-2.5 ${pinnedCardClass}`}>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!resultRef.current) return
                    const top = resultRef.current.getBoundingClientRect().top + window.scrollY - 124
                    window.scrollTo({ top, behavior: 'smooth' })
                  }}
                  className="flex w-full items-center justify-between px-1 text-left text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  {calc ? (
                    <span className="truncate">
                      <strong className="font-semibold text-[var(--ink)]">{calc.body.name}</strong> · UTC{' '}
                      {tm.date ? fmtHMS(tm.date).slice(11, 19) : '—'}
                    </span>
                  ) : (
                    <span className="truncate font-medium text-[var(--ink)]">{pos.err || tm.err}</span>
                  )}
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[var(--ink)]">
                    {t.jump_result}
                    <ChevronRight className="size-3.5" />
                  </span>
                </button>

                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  <div className="rounded-xl border border-[var(--line)] bg-white/85 px-2.5 py-1.5 dark:bg-[#111113]/85 night:bg-[#110000]/90">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">Zn</div>
                    <div className="mono truncate text-base font-semibold leading-tight text-[var(--ink)]">
                      {calc ? `${zn1(calc.r.zn)}°` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--line)] bg-white/85 px-2.5 py-1.5 dark:bg-[#111113]/85 night:bg-[#110000]/90">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">Hc</div>
                    <div
                      className={`mono truncate text-base font-semibold leading-tight text-[var(--ink)] ${
                        calc && calc.r.hc < BELOW ? 'underline decoration-2 underline-offset-2' : ''
                      }`}
                    >
                      {calc ? `${deg1(calc.r.hc)}°` : '—'}
                    </div>
                  </div>
                  <label className="rounded-xl border border-[var(--input-border)] bg-white/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[var(--ink)] dark:bg-[#151518]/90 night:bg-[#160000]/95">
                    <span className="block text-[11px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">Gyro °</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={360}
                      step={0.1}
                      placeholder="—"
                      value={brg}
                      onChange={(e) => setBrg(e.target.value)}
                      className="mono w-full bg-transparent text-base font-semibold leading-tight text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                  </label>
                  <div className="rounded-xl border border-[var(--line)] bg-white/85 px-2.5 py-1.5 dark:bg-[#111113]/85 night:bg-[#110000]/90">
                    <div className="truncate text-[11px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                      {calc ? calc.pinLbl : 'Gyro Err'}
                    </div>
                    <div
                      className={`mono truncate text-base font-semibold leading-tight text-[var(--ink)] ${
                        calc?.pinErrBad ? 'underline decoration-2 underline-offset-2' : ''
                      }`}
                    >
                      {calc ? calc.pinErr : '—'}
                    </div>
                  </div>
                </div>
              </div>
            </GlassCard>
          </div>
        )}

        {/* HEADER — Floating Liquid Glass controls over plain monochrome canvas */}
        <header
          ref={headerRef}
          className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-x-3 gap-y-3 px-3 pb-2 pt-5 sm:flex-nowrap sm:px-4 sm:pt-4"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-[14px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"
            >
              <svg
                viewBox="0 0 58 48"
                className="h-[24px] w-[29px] fill-none stroke-current"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 5v37h30V5" />
                <circle cx="22.5" cy="28" r="6.5" />
                <path d="M29 21.5v13M37 25l12-20M40.5 19.5 53 42" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-semibold leading-tight tracking-tight text-[var(--ink)] sm:text-lg">
                Celestial Azimuth
              </h1>
              <p className="text-xs leading-snug text-[var(--ink-muted)]">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center gap-2.5 sm:w-auto sm:justify-end">
            <GlassTabs
              key={`theme-${theme}`}
              aria-label={t.theme_group}
              surface="liquid"
              size="md"
              value={theme}
              onValueChange={setTheme}
              highlightClassName={tabHighlightClass}
              className={themeTabsClass}
              options={[
                { value: 'light', label: t.theme_light, icon: <Sun className="size-4" />, 'aria-label': t.theme_light },
                { value: 'dark', label: t.theme_dark, icon: <Moon className="size-4" />, 'aria-label': t.theme_dark },
                { value: 'night', label: t.theme_night, icon: <Eye className="size-4" />, 'aria-label': t.theme_night },
              ]}
            />

            <GlassButton
              key={`lang-${theme}`}
              material="tinted"
              size="md"
              aria-label="Language"
              title={t.lang_title}
              onClick={() => setLang((prev) => (prev === 'vi' ? 'en' : 'vi'))}
              className={`mono min-w-12 shrink-0 px-3.5 font-semibold ${secondaryGlassClass}`}
            >
              {t.lang_next}
            </GlassButton>
          </div>
        </header>

        {/* MAIN GRID — Mobile: 1 col | Tablet (md): 2x2 inputs + full Result + full Sky | Desktop (lg): Left inputs + Right Result + full Sky */}
        <main className="mx-auto grid max-w-[1160px] grid-cols-1 gap-3.5 px-3 py-3 sm:px-4 md:grid-cols-2 md:gap-4 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:items-start lg:gap-5">
          {/* 1 · POSITION */}
          <section className="content-panel p-4 sm:p-5 lg:col-start-1" aria-labelledby="h-pos">
            <h2 id="h-pos" className="mb-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {t.h_pos}
            </h2>

            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] items-end gap-2.5">
              <div className="min-w-0">
                <label htmlFor="latD" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  Latitude °
                </label>
                <input
                  id="latD"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={90}
                  value={latD}
                  onChange={(e) => {
                    handlePosEdit()
                    setLatD(e.target.value)
                  }}
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="latM" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  {t.min}
                </label>
                <input
                  id="latM"
                  aria-label="Latitude ′"
                  className="field-input"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={59.99}
                  step={0.1}
                  value={latM}
                  onChange={(e) => {
                    handlePosEdit()
                    setLatM(e.target.value)
                  }}
                />
              </div>
              <div className="shrink-0">
                <span className="mb-1 block whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">N/S</span>
                <GlassTabs
                  key={`lath-${theme}`}
                  aria-label="Latitude hemisphere"
                  surface="liquid"
                  size="md"
                  value={latH}
                  onValueChange={(v) => {
                    handlePosEdit()
                    setLatH(v)
                  }}
                  highlightClassName={tabHighlightClass}
                  className={hemiTabsClass}
                  options={[
                    { value: 'N', label: 'N' },
                    { value: 'S', label: 'S' },
                  ]}
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] items-end gap-2.5">
              <div className="min-w-0">
                <label htmlFor="lonD" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  Longitude °
                </label>
                <input
                  id="lonD"
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={180}
                  value={lonD}
                  onChange={(e) => {
                    handlePosEdit()
                    setLonD(e.target.value)
                  }}
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="lonM" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  {t.min}
                </label>
                <input
                  id="lonM"
                  aria-label="Longitude ′"
                  className="field-input"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={59.99}
                  step={0.1}
                  value={lonM}
                  onChange={(e) => {
                    handlePosEdit()
                    setLonM(e.target.value)
                  }}
                />
              </div>
              <div className="shrink-0">
                <span className="mb-1 block whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">E/W</span>
                <GlassTabs
                  key={`lonh-${theme}`}
                  aria-label="Longitude hemisphere"
                  surface="liquid"
                  size="md"
                  value={lonH}
                  onValueChange={(v) => {
                    handlePosEdit()
                    setLonH(v)
                  }}
                  highlightClassName={tabHighlightClass}
                  className={hemiTabsClass}
                  options={[
                    { value: 'E', label: 'E' },
                    { value: 'W', label: 'W' },
                  ]}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <GlassButton
                material="tinted"
                size="md"
                icon={<LocateFixed className="size-4" />}
                iconPosition="start"
                onClick={handleToggleGps}
                className={`w-full sm:w-auto ${primaryCtaClass}`}
              >
                {gpsRunning ? `${t.gps_stop} · ${Math.floor(gpsElapsed / 60)}:${pad(gpsElapsed % 60)}` : t.gps}
              </GlassButton>
              {gpsCoarse && (
                <GlassButton
                  material="tinted"
                  size="md"
                  onClick={() => {
                    const c = gpsCoarse
                    stopGps()
                    applyGpsPosition(c)
                  }}
                  className={`w-full sm:w-auto ${secondaryGlassClass}`}
                >
                  {t.gps_use}
                </GlassButton>
              )}
            </div>

            {gpsDisplayStatus && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-2.5 text-xs leading-relaxed ${
                  gpsStatus.kind === 'err' ? 'font-semibold text-[var(--ink)] underline' : 'text-[var(--ink-muted)]'
                }`}
              >
                {gpsDisplayStatus}
              </p>
            )}
          </section>

          {/* 2 · TIME */}
          <section className="content-panel p-4 sm:p-5 lg:col-start-1" aria-labelledby="h-time">
            <h2 id="h-time" className="mb-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {t.h_time}
            </h2>

            <div className="mb-3.5">
              <GlassTabs
                key={`timemode-${theme}`}
                aria-label="Time mode"
                surface="liquid"
                size="md"
                value={timeMode}
                onValueChange={handleTimeModeChange}
                highlightClassName={tabHighlightClass}
                className={fullTabsClass}
                options={[
                  { value: 'utc', label: 'UTC' },
                  { value: 'zt', label: "Ship's time + ZD" },
                ]}
              />
            </div>

            {timeMode === 'utc' ? (
              <div className="grid grid-cols-1 items-end gap-2.5 min-[360px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
                <div className="min-w-0">
                  <label htmlFor="utcDate" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                    {t.utc_date}
                  </label>
                  <input
                    id="utcDate"
                    type="date"
                    min="1950-01-01"
                    max="2100-12-31"
                    className="field-input"
                    value={utcDate}
                    onChange={(e) => setUtcDate(e.target.value)}
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="utcTime" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                    {t.utc_time}
                  </label>
                  <input
                    id="utcTime"
                    type="text"
                    inputMode="numeric"
                    placeholder="hh:mm:ss"
                    autoComplete="off"
                    className="field-input"
                    value={utcTime}
                    onChange={(e) => setUtcTime(e.target.value)}
                    onBlur={() => {
                      const v = parseTime(utcTime.trim())
                      if (v) setUtcTime(v.map((x) => pad(x)).join(':'))
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 items-end gap-2.5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_88px]">
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <label htmlFor="ztDate" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                      {t.zt_date}
                    </label>
                    <input
                      id="ztDate"
                      type="date"
                      min="1950-01-01"
                      max="2100-12-31"
                      className="field-input"
                      value={ztDate}
                      onChange={(e) => setZtDate(e.target.value)}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="ztTime" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                      Zone Time
                    </label>
                    <input
                      id="ztTime"
                      type="text"
                      inputMode="numeric"
                      placeholder="hh:mm:ss"
                      autoComplete="off"
                      className="field-input"
                      value={ztTime}
                      onChange={(e) => setZtTime(e.target.value)}
                      onBlur={() => {
                        const v = parseTime(ztTime.trim())
                        if (v) setZtTime(v.map((x) => pad(x)).join(':'))
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="zd" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                      {t.zd}
                    </label>
                    <input
                      id="zd"
                      type="number"
                      inputMode="decimal"
                      min={-14}
                      max={12}
                      step={0.5}
                      className="field-input"
                      value={zd}
                      onChange={(e) => setZd(e.target.value)}
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {t.zd_hint_pre}
                  <strong className="font-semibold text-[var(--ink)]">{t.zd_hint_eq}</strong>
                  {t.zd_hint_post}
                </p>
              </>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <GlassButton
                material="tinted"
                size="md"
                icon={<Clock className="size-4" />}
                iconPosition="start"
                onClick={handleSetNow}
                className={`w-full sm:w-auto ${secondaryGlassClass}`}
              >
                {t.now}
              </GlassButton>
              {tm.date && <div className="mono whitespace-nowrap text-sm font-medium text-[var(--ink)]">UTC: {fmtHMS(tm.date)}</div>}
            </div>

            {sunInfo && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
                {'allDay' in sunInfo ? (
                  <span>{sunInfo.allDay}</span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <Sunrise className="size-4 text-[var(--ink)]" />
                      {t.sun_rise} <strong className="mono text-[var(--ink)]">{sunInfo.rise}</strong> {sunInfo.unit}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sunset className="size-4 text-[var(--ink)]" />
                      {t.sun_set} <strong className="mono text-[var(--ink)]">{sunInfo.set}</strong> {sunInfo.unit}
                    </span>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 3 · CELESTIAL BODY */}
          <section className="content-panel p-4 sm:p-5 lg:col-start-1" aria-labelledby="h-body">
            <h2 id="h-body" className="mb-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {t.h_body}
            </h2>

            <div className="space-y-3.5">
              <div>
                <div className="mb-1.5 text-xs font-medium text-[var(--ink-muted)]">{t.star_filter}</div>
                <GlassSearch
                  label={t.star_filter}
                  placeholder={t.star_ph}
                  empty={t.star_empty}
                  layers={searchLayers}
                  onAction={(item) => selectBody(item.value, true)}
                  tempo="quick"
                  className="w-full"
                />
              </div>

              <div>
                <GlassTabs
                  key={`starsort-${theme}`}
                  aria-label="Star sort order"
                  surface="liquid"
                  size="md"
                  value={starSort}
                  onValueChange={setStarSort}
                  highlightClassName={tabHighlightClass}
                  className={fullTabsClass}
                  options={[
                    { value: 'name', label: t.sort_name },
                    { value: 'mag', label: t.sort_mag },
                  ]}
                />
              </div>

              <div>
                <GlassSelect
                  label={t.choose_body}
                  placeholder={t.choose_body}
                  search={t.select_search_ph}
                  empty={t.star_empty}
                  options={selectOptions}
                  value={bodyId}
                  onValueChange={(v) => {
                    if (!v) return
                    const cleanId = v.startsWith('recent:') ? v.slice(7) : v
                    selectBody(cleanId)
                  }}
                  tempo="quick"
                  className="w-full"
                />
              </div>
            </div>
          </section>

          {/* 4 · OBSERVED BEARING */}
          <section className="content-panel p-4 sm:p-5 lg:col-start-1" aria-labelledby="h-brg">
            <h2 id="h-brg" className="mb-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {t.h_brg}
            </h2>

            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="brg" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  Gyro bearing °
                </label>
                <input
                  id="brg"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={360}
                  step={0.1}
                  placeholder={t.brg_ph}
                  className="field-input"
                  value={brg}
                  onChange={(e) => setBrg(e.target.value)}
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2.5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto]">
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <label htmlFor="mbrg" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  Magnetic bearing °
                </label>
                <input
                  id="mbrg"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={360}
                  step={0.1}
                  placeholder={t.brg_ph}
                  className="field-input"
                  value={mbrg}
                  onChange={(e) => setMbrg(e.target.value)}
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="vari" className="mb-1 block truncate whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">
                  Variation °
                </label>
                <input
                  id="vari"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={180}
                  step={0.1}
                  placeholder={t.var_ph}
                  className="field-input"
                  value={vari}
                  onChange={(e) => setVari(e.target.value)}
                />
              </div>
              <div className="shrink-0">
                <span className="mb-1 block whitespace-nowrap text-xs font-medium text-[var(--ink-muted)]">E/W</span>
                <GlassTabs
                  key={`varh-${theme}`}
                  aria-label="Variation direction"
                  surface="liquid"
                  size="md"
                  value={varH}
                  onValueChange={setVarH}
                  highlightClassName={tabHighlightClass}
                  className={hemiTabsClass}
                  options={[
                    { value: 'E', label: 'E' },
                    { value: 'W', label: 'W' },
                  ]}
                />
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">{t.brg_hint}</p>
          </section>

          {/* RESULT (Mobile: full width below 4 | Tablet: full width spanning 2 cols | Desktop: right col rows 1–4) */}
          <section
            ref={resultRef}
            id="resultCard"
            className="content-panel p-4 sm:p-5 md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-span-4 lg:row-start-1"
            aria-labelledby="h-res"
          >
            <h2 id="h-res" className="mb-3.5 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              {t.h_res}
            </h2>

            {!calc ? (
              <div className="content-subpanel border-l-[3px] border-l-[var(--ink)] p-3.5 text-sm font-medium">
                {pos.err || tm.err}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="content-subpanel p-3.5">
                    <div className="text-xs font-medium text-[var(--ink-muted)]">Zn — True Azimuth</div>
                    <div className="mono mt-1 text-[28px] font-semibold leading-tight tracking-tight">
                      {zn1(calc.r.zn)}°
                    </div>
                    <div className="mono mt-0.5 text-xs text-[var(--ink-muted)]">{dm(calc.r.zn)}</div>
                  </div>
                  <div className="content-subpanel p-3.5">
                    <div className="text-xs font-medium text-[var(--ink-muted)]">Hc — Altitude</div>
                    <div className="mono mt-1 text-[28px] font-semibold leading-tight tracking-tight">
                      {deg1(calc.r.hc)}°
                    </div>
                    <div className="mono mt-0.5 text-xs text-[var(--ink-muted)]">{dm(calc.r.hc)}</div>
                  </div>

                  {calc.gyroBox && (
                    <div className="content-subpanel col-span-2 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--ink-muted)]">{calc.gyroBox.title}</span>
                        {calc.gyroBox.limit && calc.gyroBox.limit.limit != null && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                              calc.gyroBox.limit.over
                                ? theme === 'night'
                                  ? 'bg-[#ff3030] text-black'
                                  : 'bg-[#111111] text-white dark:bg-[#f5f5f7] dark:text-[#111111]'
                                : 'border border-[var(--input-border)] text-[var(--ink)]'
                            }`}
                          >
                            {calc.gyroBox.limit.over ? t.lim_over : t.lim_ok}
                          </span>
                        )}
                      </div>
                      <div className="mono mt-1 text-[28px] font-semibold leading-tight tracking-tight">
                        {calc.gyroBox.val == null ? '—' : ew(calc.gyroBox.val, 2)}
                      </div>
                      {calc.gyroBox.rangeErr ? (
                        <div className="mt-1 text-xs text-[var(--ink-muted)]">{calc.gyroBox.rangeErr}</div>
                      ) : (
                        <>
                          <div className="mono mt-1 text-xs text-[var(--ink-muted)]">{calc.gyroBox.formula}</div>
                          {calc.gyroBox.limit && (
                            <>
                              <div className="mono mt-1 text-xs text-[var(--ink-muted)]">
                                {t.lim_word} ±
                                {calc.gyroBox.limit.limit == null
                                  ? `0.75° × sec φ · ${t.lim_lat}`
                                  : `${calc.gyroBox.limit.limit.toFixed(2)}°`}
                              </div>
                              <div className="mt-2.5 rounded-[14px] border border-[var(--line)] border-l-[3px] border-l-[var(--ink)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-relaxed">
                                <strong className="block font-semibold">
                                  {t.lim_basis}: {t.lim_ref_gyro}
                                </strong>
                                <span className="text-[var(--ink-muted)]">{t.lim_req_gyro}</span>
                              </div>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {calc.magBox && (
                    <div className="content-subpanel col-span-2 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--ink-muted)]">{calc.magBox.title}</span>
                        {calc.magBox.limit && calc.magBox.limit.limit != null && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                              calc.magBox.limit.over
                                ? theme === 'night'
                                  ? 'bg-[#ff3030] text-black'
                                  : 'bg-[#111111] text-white dark:bg-[#f5f5f7] dark:text-[#111111]'
                                : 'border border-[var(--input-border)] text-[var(--ink)]'
                            }`}
                          >
                            {calc.magBox.limit.over ? t.lim_over : t.lim_ok}
                          </span>
                        )}
                      </div>
                      <div className="mono mt-1 text-[28px] font-semibold leading-tight tracking-tight">
                        {calc.magBox.val == null ? '—' : ew(calc.magBox.val, 2)}
                      </div>
                      {calc.magBox.rangeErr ? (
                        <div className="mt-1 text-xs text-[var(--ink-muted)]">{calc.magBox.rangeErr}</div>
                      ) : (
                        <>
                          {calc.magBox.lines.map((line, i) => (
                            <div key={i} className="mono mt-1 text-xs text-[var(--ink-muted)]">
                              {line}
                            </div>
                          ))}
                          {calc.magBox.needsVar && (
                            <div className="mt-1.5 text-xs text-[var(--ink-muted)]">{t.lim_var}</div>
                          )}
                          {calc.magBox.limit && (
                            <>
                              <div className="mono mt-1 text-xs text-[var(--ink-muted)]">
                                {t.lim_word} ±{calc.magBox.limit.limit?.toFixed(2)}°
                              </div>
                              <div className="mt-2.5 rounded-[14px] border border-[var(--line)] border-l-[3px] border-l-[var(--ink)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-relaxed">
                                <strong className="block font-semibold">
                                  {t.lim_basis}: {t.lim_ref_mag}
                                </strong>
                                <span className="text-[var(--ink-muted)]">{t.lim_req_mag}</span>
                              </div>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {calc.warns.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {calc.warns.map((w, i) => (
                      <div
                        key={i}
                        className={`rounded-[14px] border px-3 py-2.5 text-[13px] leading-relaxed ${
                          w.severe
                            ? 'border-[var(--ink)] border-l-[3px] bg-[var(--surface-sub)] font-medium text-[var(--ink)]'
                            : 'border-[var(--line)] border-l-[3px] border-l-[var(--ink-muted)] bg-[var(--surface-sub)] text-[var(--ink)]'
                        }`}
                      >
                        {w.text}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 border-t border-[var(--line)] pt-2">
                  <button
                    type="button"
                    aria-expanded={detailsOpen}
                    onClick={() => setDetailsOpen((o) => !o)}
                    className="flex min-h-11 w-full items-center justify-between text-left text-sm font-medium text-[var(--ink)] hover:opacity-80"
                  >
                    <span>{t.more_res}</span>
                    <ChevronDown
                      className={`size-4 transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {detailsOpen && (
                    <div className="mt-2 space-y-3" data-glass-skip="">
                      <div className="content-subpanel px-3.5 py-2.5">
                        <div className="mb-1.5 text-sm font-semibold">
                          {calc.body.name}{' '}
                          <span className="font-normal text-[var(--ink-muted)]">
                            {calc.body.group === 'star' || lang === 'vi' ? calc.body.vn : ''}
                          </span>
                        </div>
                        <table className="w-full border-collapse text-[13px]">
                          <tbody>
                            {calc.rows.map(([k, v]) => (
                              <tr key={k} className="border-b border-[var(--line)] last:border-b-0">
                                <td className="py-1.5 pr-2 text-[var(--ink-muted)]">{k}</td>
                                <td className="mono py-1.5 text-right text-[var(--ink)]">{v}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{t.note}</p>
                      <p className="text-xs leading-relaxed text-[var(--ink-muted)]">{t.lim_note}</p>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          {/* 5 · SKY VIEW */}
          <section className="content-panel p-4 sm:p-5 md:col-span-2 lg:col-span-2" aria-labelledby="h-sky">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <h2 id="h-sky" className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                {t.h_sky}
              </h2>
              <GlassPopover from="top" tempo="quick">
                <GlassPopoverTrigger className="h-9 px-3 text-xs">
                  <HelpCircle className="size-3.5" />
                  <span>{t.more_sky}</span>
                </GlassPopoverTrigger>
                <GlassPopoverContent over="edge" side="bottom" align="end" className="w-[min(340px,calc(100vw-2rem))]">
                  <GlassPopoverTitle>{t.more_sky}</GlassPopoverTitle>
                  <GlassPopoverDescription>
                    <label htmlFor="compOffset" className="mb-1.5 mt-2 block text-xs font-medium text-[var(--ink-muted)]">
                      {t.comp_offset}
                    </label>
                    <input
                      id="compOffset"
                      type="number"
                      inputMode="decimal"
                      step={0.5}
                      className="field-input mb-3"
                      value={compOffset}
                      onChange={(e) => setCompOffset(e.target.value)}
                    />
                    <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
                      {t.sky_hint_items.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </GlassPopoverDescription>
                  <div className="mt-3 flex justify-end">
                    <GlassPopoverClose variant="solid">{t.close}</GlassPopoverClose>
                  </div>
                </GlassPopoverContent>
              </GlassPopover>
            </div>

            <div className="flex flex-col items-center gap-3.5">
              {/* Responsive Sky View toolbar: stacked on mobile, horizontal bar on tablet & desktop */}
              <div className="flex w-full flex-col items-center gap-2.5 md:flex-row md:flex-wrap md:items-center md:justify-between">
                <GlassTabs
                  key={`skymode-${theme}`}
                  aria-label="Sky view mode"
                  surface="liquid"
                  size="md"
                  value={skyMode}
                  onValueChange={setSkyMode}
                  highlightClassName={tabHighlightClass}
                  className={skyTabsClass}
                  options={[
                    { value: 'disk', label: t.mode_disk },
                    { value: 'sphere', label: t.mode_sphere },
                  ]}
                />

                <GlassButtonGroup
                  key={`sky-grp-${theme}`}
                  aria-label="Sky direction and zoom controls"
                  className="flex-wrap justify-center gap-2.5"
                >
                  <GlassButtonGroup
                    aria-label={t.facing}
                    material="tinted"
                    size="md"
                    className={`mono-group ${secondaryGlassClass}`}
                  >
                    {(
                      [
                        [0, 'N'],
                        [90, 'E'],
                        [180, 'S'],
                        [270, 'W'],
                      ] as const
                    ).map(([deg, lbl]) => {
                      const active = !facingState.compass && Math.round(facingState.facing) % 360 === deg
                      return (
                        <GlassButtonGroupItem
                          key={deg}
                          aria-pressed={active}
                          onClick={() => skyRef.current?.setFacing(deg)}
                          className="mono min-w-10"
                        >
                          {lbl}
                        </GlassButtonGroupItem>
                      )
                    })}
                    <GlassButtonGroupSeparator />
                    <GlassButtonGroupItem
                      aria-pressed={facingState.compass}
                      aria-label={t.compass_btn}
                      onClick={() => skyRef.current?.toggleCompass()}
                    >
                      <Compass className="size-4" />
                    </GlassButtonGroupItem>
                  </GlassButtonGroup>

                  <GlassButtonGroup
                    aria-label="Chart zoom and reset"
                    material="tinted"
                    size="md"
                    className={`mono-group ${secondaryGlassClass}`}
                  >
                    <GlassButtonGroupItem aria-label="Zoom out" onClick={() => skyRef.current?.zoomOut()}>
                      <Minus className="size-4" />
                    </GlassButtonGroupItem>
                    <GlassButtonGroupItem aria-label="Zoom in" onClick={() => skyRef.current?.zoomIn()}>
                      <Plus className="size-4" />
                    </GlassButtonGroupItem>
                    <GlassButtonGroupSeparator />
                    <GlassButtonGroupItem aria-label={t.zenith_btn} onClick={() => skyRef.current?.resetView()}>
                      <Crosshair className="size-4" />
                    </GlassButtonGroupItem>
                  </GlassButtonGroup>
                </GlassButtonGroup>
              </div>

              <SkyCanvas
                ref={skyRef}
                date={tm.date}
                lat={pos.err ? null : pos.lat ?? null}
                lon={pos.err ? null : pos.lon ?? null}
                bodyId={bodyId}
                offsetMin={skyOffsetMin}
                mode={skyMode}
                compOffset={parseFloat(compOffset) || 0}
                theme={theme}
                lang={lang}
                t={t}
                onSelectBody={(id) => selectBody(id, true)}
                onStatusChange={setSkyStatus}
                onFacingStateChange={handleFacingStateChange}
              />

              {skyStatus.text && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-center text-xs ${
                    skyStatus.kind === 'err' ? 'font-semibold text-[var(--ink)] underline' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {skyStatus.text}
                </p>
              )}

              <div className="w-full max-w-[640px] space-y-2.5 pt-1">
                <div className="flex justify-end text-xs">
                  <span className={`mono ${skyOffsetMin ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-muted)]'}`}>
                    {skyTimeLabel}
                  </span>
                </div>

                <RangeSlider
                  label={t.slider}
                  min={-720}
                  max={720}
                  step={5}
                  value={skyOffsetMin}
                  onChange={setSkyOffsetMin}
                  showValue={false}
                  size="md"
                  theme={controlTheme}
                  color={controlColor}
                />

                <div className="grid grid-cols-2 gap-2.5 pt-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center">
                  <GlassButton
                    material="tinted"
                    size="md"
                    icon={<RotateCcw className="size-4" />}
                    iconPosition="start"
                    onClick={() => setSkyOffsetMin(0)}
                    className={`w-full sm:w-auto ${secondaryGlassClass}`}
                  >
                    {t.slider_reset}
                  </GlassButton>
                  <GlassButton
                    material="tinted"
                    size="md"
                    onClick={handleApplySkyTime}
                    className={`w-full sm:w-auto ${primaryCtaClass}`}
                  >
                    {t.slider_apply}
                  </GlassButton>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* FOOTER — Install Dialog + Liquid Glass surface toggle + Version */}
        <footer className="mx-auto mt-4 flex max-w-[1160px] flex-col items-center gap-4 px-4 pb-6 text-center">
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            <GlassDialog>
              <GlassDialogTrigger size="md" icon={<Download className="size-4" />} iconPosition="start">
                {t.h_inst}
              </GlassDialogTrigger>
              <GlassDialogContent>
                <GlassDialogTitle>{t.h_inst}</GlassDialogTitle>
                <GlassDialogDescription>{t.inst_desc}</GlassDialogDescription>
                <div className="mt-3 max-h-[50dvh] min-h-0 overflow-y-auto text-left">
                  <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                    {t.inst_steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
                <GlassDialogFooter>
                  <GlassDialogClose variant="solid">{t.close}</GlassDialogClose>
                </GlassDialogFooter>
              </GlassDialogContent>
            </GlassDialog>

            <Switch
              checked={clearLiquid}
              onChange={setClearLiquid}
              label={t.fx_surface}
              size="md"
              theme={controlTheme}
              color={controlColor}
            />
          </div>

          <p className="text-xs tracking-wide text-[var(--ink-muted)]">© 2026 Khang Dang · v2.0.4</p>
        </footer>

        {/* FLOATING PWA UPDATE BAR */}
        {updVisible && (
          <div className="no-print fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-40 flex justify-center px-4">
            <GlassButton
              material="tinted"
              size="lg"
              disabled={updating}
              onClick={handleInstallUpdate}
              className={primaryCtaClass}
            >
              {updating ? t.updating : t.upd}
            </GlassButton>
          </div>
        )}

        <GlassToaster side="bottom" align="center" gather={false} />
      </div>
    </GlassSurfaceProvider>
  )
}
