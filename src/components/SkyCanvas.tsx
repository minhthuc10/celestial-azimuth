import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

import { angDiff, backVector, BELOW, CARD8, headingFrom, norm } from '@/lib/format'
import type { AppTheme, Lang, Translation } from '@/lib/i18n'
import type { SkyPoint } from '@/types/astro'

export type SkyMode = 'disk' | 'sphere'

export interface SkyCanvasHandle {
  zoomIn(): void
  zoomOut(): void
  resetView(): void
  setFacing(deg: number): void
  toggleCompass(): void
}

interface SkyCanvasProps {
  date: Date | null
  lat: number | null
  lon: number | null
  bodyId: string
  offsetMin: number
  mode: SkyMode
  compOffset: number
  theme: AppTheme
  lang: Lang
  t: Translation
  onSelectBody: (id: string) => void
  onStatusChange: (status: { kind: 'info' | 'err'; text: string }) => void
  onFacingStateChange: (state: { facing: number; compass: boolean }) => void
}

interface HitPoint {
  id: string
  x: number
  y: number
}

export const SkyCanvas = forwardRef<SkyCanvasHandle, SkyCanvasProps>(function SkyCanvas(
  { date, lat, lon, bodyId, offsetMin, mode, compOffset, theme, lang, t, onSelectBody, onStatusChange, onFacingStateChange },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const skyRef = useRef({
    facing: 0,
    compass: false,
    heading: null as number | null,
    hits: [] as HitPoint[],
    raf: 0,
    evt: null as string | null,
    timer: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragged: false,
    alt0: 15,
    fov: 100,
    altS: null as number | null,
    iosD: null as number | null,
  })
  const propsRef = useRef({ date, lat, lon, bodyId, offsetMin, mode, compOffset, theme, lang, t, onSelectBody, onStatusChange, onFacingStateChange })
  propsRef.current = { date, lat, lon, bodyId, offsetMin, mode, compOffset, theme, lang, t, onSelectBody, onStatusChange, onFacingStateChange }

  const bodyVnRef = useRef<Record<string, string>>({})
  if (typeof window !== 'undefined' && window.Astro && Object.keys(bodyVnRef.current).length === 0) {
    bodyVnRef.current = Object.fromEntries(window.Astro.BODIES.map((b) => [b.id, b.vn]))
  }

  const curF = () => {
    const s = skyRef.current
    return s.compass && s.heading != null ? s.heading : s.facing
  }

  const curZoom = () => (propsRef.current.mode === 'sphere' ? 100 / skyRef.current.fov : skyRef.current.zoom)

  const syncFacingUI = () => {
    propsRef.current.onFacingStateChange({ facing: skyRef.current.facing, compass: skyRef.current.compass })
  }

  const drawNow = () => {
    const cv = canvasRef.current
    const Astro = window.Astro
    if (!cv || !Astro) return
    const ctx = cv.getContext('2d')
    if (!ctx) return

    const { date: baseDate, lat: curLat, lon: curLon, bodyId: selId, offsetMin: offMin, mode: curMode, theme: curTheme, lang: curLang, t: tr } = propsRef.current
    const s = skyRef.current
    const size = cv.clientWidth || 320
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr)
      cv.height = Math.round(size * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)

    if (!baseDate || curLat == null || curLon == null) {
      s.hits = []
      return
    }

    const obsDate = new Date(baseDate.getTime() + offMin * 60000)
    const pts = Astro.skyPositions(obsDate, curLat, curLon)
    const night = curTheme === 'night'
    const light = curTheme === 'light'

    // Strictly monochrome sky chart palette in Light & Dark modes, red-on-black in Night mode
    const fg = night ? '#ff4d4d' : '#f5f5f7'
    const fg2 = night ? '#c84848' : 'rgba(235,235,245,0.68)'
    const border = night ? 'rgba(255,60,60,0.34)' : 'rgba(255,255,255,0.22)'
    const accent = night ? '#ff3030' : '#ffffff'
    const outerText = night ? '#ff4d4d' : light ? '#111111' : '#f5f5f7'
    const outerMuted = night ? '#c84848' : light ? '#555558' : 'rgba(235,235,245,0.64)'

    const skyLabel = (p: SkyPoint) =>
      curLang === 'vi' && (p.group === 'sun' || p.group === 'moon' || p.group === 'planet') ? bodyVnRef.current[p.id] || p.name : p.name

    const F = curF()

    const drawBodies = (
      proj: (az: number, alt: number) => [number, number] | null,
      zen: [number, number] | null,
    ) => {
      ctx.strokeStyle = night ? 'rgba(255,60,60,.34)' : 'rgba(255,255,255,.26)'
      ctx.lineWidth = 1
      const conLbl: [string, number, number][] = []
      for (const c of Astro.CONSTELLATIONS) {
        let sx = 0
        let sy = 0
        let n = 0
        for (const [a, b] of c.lines) {
          const A = pts[Astro.lineKey(a)]
          const B = pts[Astro.lineKey(b)]
          if (!A || !B || A.alt < -3 || B.alt < -3) continue
          const P = proj(A.az, A.alt)
          const Q = proj(B.az, B.alt)
          if (!P || !Q) continue
          ctx.beginPath()
          ctx.moveTo(P[0], P[1])
          ctx.lineTo(Q[0], Q[1])
          ctx.stroke()
          sx += P[0] + Q[0]
          sy += P[1] + Q[1]
          n += 2
        }
        if (n) conLbl.push([curLang === 'vi' ? c.vi : c.en, sx / n, sy / n])
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'italic 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
      ctx.fillStyle = night ? 'rgba(255,80,80,.55)' : 'rgba(235,235,245,.52)'
      for (const [name, x, y] of conLbl) ctx.fillText(name, x, y + 16)

      const starR = (m: number) => Math.max(1, 4.6 - 0.9 * m)
      ctx.fillStyle = night ? '#a33' : 'rgba(235,235,245,.58)'
      for (const p of Object.values(pts)) {
        if (p.group === 'extra' && p.alt > 0) {
          const P = proj(p.az, p.alt)
          if (!P) continue
          ctx.beginPath()
          ctx.arc(P[0], P[1], starR(p.mag) * 0.85, 0, 2 * Math.PI)
          ctx.fill()
        }
      }

      s.hits = []
      ctx.textAlign = 'left'
      for (const p of Object.values(pts)) {
        if (p.group === 'extra' || p.alt < BELOW) continue
        const P = proj(p.az, p.alt)
        if (!P) continue
        const [x, y] = P
        let r: number
        let col: string
        if (p.id === 'sun') {
          r = 8.5
          col = night ? '#ff5030' : '#ffffff'
        } else if (p.id === 'moon') {
          r = 7.5
          col = night ? '#ff7070' : '#d4d4d8'
        } else if (p.group === 'planet') {
          r = 4.6
          col = night ? '#ff6a3d' : '#e5e5ea'
        } else {
          r = starR(p.mag)
          col = night ? '#ff4d4d' : '#ffffff'
        }
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.arc(x, y, r, 0, 2 * Math.PI)
        ctx.fill()
        if (p.id === 'sun' && !night) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(x, y, r + 3, 0, 2 * Math.PI)
          ctx.stroke()
        }
        ctx.fillStyle = p.group === 'star' ? fg2 : fg
        ctx.font = (p.group === 'star' ? '10.5px ' : '600 12px ') + '-apple-system, BlinkMacSystemFont, system-ui, sans-serif'
        ctx.fillText(skyLabel(p), x + r + 4, y)
        s.hits.push({ id: p.id, x, y })
      }

      const sp = pts[selId]
      const S = sp && sp.alt >= BELOW ? proj(sp.az, sp.alt) : null
      if (S) {
        ctx.strokeStyle = accent
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.arc(S[0], S[1], 13, 0, 2 * Math.PI)
        ctx.stroke()
        if (zen) {
          ctx.lineWidth = 1
          ctx.setLineDash([3, 4])
          ctx.beginPath()
          ctx.moveTo(zen[0], zen[1])
          ctx.lineTo(S[0], S[1])
          ctx.stroke()
          ctx.setLineDash([])
        }
      }
    }

    const sa = pts.sun.alt

    if (curMode === 'sphere') {
      const D = Math.PI / 180
      const cx = size / 2
      const cy = size / 2
      const a0 = F * D
      const h0 = s.alt0 * D
      const f = [Math.cos(h0) * Math.sin(a0), Math.cos(h0) * Math.cos(a0), Math.sin(h0)]
      const rVec = [Math.cos(a0), -Math.sin(a0), 0]
      const uVec = [
        rVec[1] * f[2] - rVec[2] * f[1],
        rVec[2] * f[0] - rVec[0] * f[2],
        rVec[0] * f[1] - rVec[1] * f[0],
      ]
      const k0 = size / 2 / (2 * Math.tan((s.fov * D) / 4))
      const proj = (az: number, alt: number, any = false): [number, number] | null => {
        const ca = Math.cos(alt * D)
        const v = [ca * Math.sin(az * D), ca * Math.cos(az * D), Math.sin(alt * D)]
        const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2]
        if (!any && z < -0.2) return null
        const k = (2 * k0) / Math.max(1 + z, 1e-4)
        return [
          cx + k * (v[0] * rVec[0] + v[1] * rVec[1] + v[2] * rVec[2]),
          cy - k * (v[0] * uVec[0] + v[1] * uVec[1] + v[2] * uVec[2]),
        ]
      }
      const inView = (p: [number, number] | null): p is [number, number] =>
        Boolean(p && p[0] > -40 && p[0] < size + 40 && p[1] > -40 && p[1] < size + 40)

      // Monochrome grayscale altitude sky gradient (day -> twilight -> night)
      const skyCol = night ? '#070000' : sa > 0 ? '#242428' : sa > -6 ? '#1b1b1f' : sa > -12 ? '#121215' : '#08080a'
      const seaCol = night ? '#1a0505' : '#000000'
      const hz: [number, number][] = []
      for (let az = 0; az <= 360; az += 2) {
        const p = proj(az, 0, true)!
        hz.push([Math.max(-1e5, Math.min(1e5, p[0])), Math.max(-1e5, Math.min(1e5, p[1]))])
      }
      const path = () => {
        ctx.beginPath()
        hz.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
      }
      ctx.fillStyle = skyCol
      ctx.fillRect(0, 0, size, size)
      const nad = proj(0, -90, true)!
      path()
      const nadIn = ctx.isPointInPath(nad[0] * dpr, nad[1] * dpr)
      if (nadIn) {
        ctx.fillStyle = seaCol
        ctx.fill()
      } else {
        ctx.fillStyle = seaCol
        ctx.fillRect(0, 0, size, size)
        path()
        ctx.fillStyle = skyCol
        ctx.fill()
      }

      const line = (gen: [number, number][], col: string, dash: number[], w: number) => {
        ctx.strokeStyle = col
        ctx.lineWidth = w
        ctx.setLineDash(dash)
        ctx.beginPath()
        let pen = false
        for (const [az, alt] of gen) {
          const p = proj(az, alt)
          if (!p) {
            pen = false
            continue
          }
          if (pen) ctx.lineTo(p[0], p[1])
          else ctx.moveTo(p[0], p[1])
          pen = true
        }
        ctx.stroke()
        ctx.setLineDash([])
      }
      const grid = night ? 'rgba(255,60,60,.25)' : 'rgba(255,255,255,.16)'
      for (const alt of [30, 60]) {
        line(
          Array.from({ length: 181 }, (_, i) => [i * 2, alt]),
          grid,
          [4, 4],
          1,
        )
      }
      for (let az = 0; az < 360; az += 30) {
        line(
          Array.from({ length: 46 }, (_, i) => [az, i * 2]),
          grid,
          [2, 5],
          1,
        )
      }
      line(
        Array.from({ length: 361 }, (_, i) => [i, 0]),
        night ? '#ff6a6a' : 'rgba(255,255,255,0.72)',
        [],
        1.75,
      )

      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      for (let az = 0; az < 360; az += 15) {
        const p = proj(az, 0)
        if (!inView(p)) continue
        ctx.strokeStyle = fg2
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(p[0], p[1])
        ctx.lineTo(p[0], p[1] + (az % 45 ? 4 : 8))
        ctx.stroke()
        if (az % 45 === 0) {
          const l = CARD8[az / 45]
          ctx.fillStyle = fg
          ctx.font = (az % 90 ? '600 12px ' : '700 15px ') + '-apple-system, BlinkMacSystemFont, system-ui, sans-serif'
          ctx.fillText(l, p[0], p[1] + 10)
        } else {
          ctx.fillStyle = fg2
          ctx.font = '10px -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
          ctx.fillText(`${az}°`, p[0], p[1] + 6)
        }
      }

      drawBodies((az, alt) => proj(az, alt), null)

      const zp = proj(0, 90)
      if (inView(zp)) {
        ctx.strokeStyle = fg2
        ctx.beginPath()
        ctx.moveTo(zp[0] - 5, zp[1])
        ctx.lineTo(zp[0] + 5, zp[1])
        ctx.moveTo(zp[0], zp[1] - 5)
        ctx.lineTo(zp[0], zp[1] + 5)
        ctx.stroke()
      }

      const sp = pts[selId]
      if (!s.compass && sp && sp.alt < BELOW) {
        propsRef.current.onStatusChange({ kind: 'err', text: tr.sky_selected_below(skyLabel(sp)) })
      } else if (!s.compass) {
        propsRef.current.onStatusChange({
          kind: 'info',
          text: `${tr.face_word}: ${CARD8[Math.round(F / 45) % 8]} (${Math.round(F) % 360}°) · ${tr.look_alt} ${Math.round(s.alt0)}° · ${tr.fov} ${Math.round(s.fov)}°`,
        })
      }
      return
    }

    // Disk mode
    const cx = size / 2 + s.panX
    const cy = size / 2 + s.panY
    const R = (size / 2 - 24) * s.zoom
    const proj = (az: number, alt: number): [number, number] => {
      const r = ((90 - alt) / 90) * R
      const a = ((az - F) * Math.PI) / 180
      return [cx + r * Math.sin(a), cy + r * Math.cos(a)]
    }

    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.fillStyle = night ? '#070000' : sa > 0 ? '#242428' : sa > -6 ? '#1b1b1f' : sa > -12 ? '#121215' : '#08080a'
    ctx.fill()

    ctx.strokeStyle = border
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    for (const a of [30, 60]) {
      ctx.beginPath()
      ctx.arc(cx, cy, ((90 - a) / 90) * R, 0, 2 * Math.PI)
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.strokeStyle = outerMuted
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.stroke()

    ctx.lineWidth = 1
    for (let az = 0; az < 360; az += 10) {
      const a = ((az - F) * Math.PI) / 180
      const sinA = Math.sin(a)
      const cosA = Math.cos(a)
      const len = az % 90 === 0 ? 9 : az % 30 === 0 ? 6 : 3
      ctx.strokeStyle = fg2
      ctx.beginPath()
      ctx.moveTo(cx + R * sinA, cy + R * cosA)
      ctx.lineTo(cx + (R - len) * sinA, cy + (R - len) * cosA)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    CARD8.forEach((l, i) => {
      const az = i * 45
      const a = ((az - F) * Math.PI) / 180
      const major = az % 90 === 0
      ctx.fillStyle = major ? outerText : outerMuted
      ctx.font = (major ? '700 14px ' : '500 11px ') + '-apple-system, BlinkMacSystemFont, system-ui, sans-serif'
      ctx.fillText(l, cx + (R + 13) * Math.sin(a), cy + (R + 13) * Math.cos(a))
    })

    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, 2 * Math.PI)
    ctx.clip()
    drawBodies(proj, [cx, cy])
    ctx.strokeStyle = fg2
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(cx - 5, cy)
    ctx.lineTo(cx + 5, cy)
    ctx.moveTo(cx, cy - 5)
    ctx.lineTo(cx, cy + 5)
    ctx.stroke()
    ctx.restore()

    const sp = pts[selId]
    if (!s.compass) {
      if (sp && sp.alt < BELOW) {
        propsRef.current.onStatusChange({ kind: 'err', text: tr.sky_selected_below(skyLabel(sp)) })
      } else {
        propsRef.current.onStatusChange({
          kind: 'info',
          text: `${tr.face_word}: ${CARD8[Math.round(F / 45) % 8]} (${Math.round(F) % 360}°)`,
        })
      }
    }
  }

  const scheduleDraw = () => {
    const s = skyRef.current
    if (!s.raf) {
      s.raf = window.setTimeout(() => {
        s.raf = 0
        drawNow()
      }, 16)
    }
  }

  const onOrientRef = useRef<(e: DeviceOrientationEvent) => void>(() => {})
  onOrientRef.current = (e: DeviceOrientationEvent) => {
    const s = skyRef.current
    const { mode: curMode, compOffset: off, t: tr } = propsRef.current
    if (e.alpha == null) return
    let a = e.alpha
    const webkitHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading
    if (typeof webkitHeading === 'number') {
      const d = norm(360 - webkitHeading - e.alpha)
      s.iosD = s.iosD == null ? d : norm(s.iosD + angDiff(d, s.iosD) * 0.05)
      a = norm(e.alpha + s.iosD)
    } else if (!(e.absolute || s.evt === 'deviceorientationabsolute')) {
      return
    }
    let h: number | null = null
    if (curMode === 'sphere') {
      const v = backVector(a, e.beta || 0, e.gamma || 0)
      const hz = Math.hypot(v.E, v.N)
      const alt = (Math.atan2(v.U, hz) * 180) / Math.PI
      s.alt0 = s.altS == null ? alt : s.alt0 + (alt - s.alt0) * 0.25
      s.altS = 1
      s.alt0 = Math.max(-20, Math.min(90, s.alt0))
      if (hz > 0.1) h = norm((Math.atan2(v.E, v.N) * 180) / Math.PI + off)
      else if (s.heading == null) h = norm(360 - a + off)
    } else {
      h = norm(headingFrom(a, e.beta || 0, e.gamma || 0) + off)
    }
    if (h != null) s.heading = s.heading == null ? h : norm(s.heading + angDiff(h, s.heading) * 0.25)
    if (s.heading == null) return
    propsRef.current.onStatusChange({
      kind: 'info',
      text:
        curMode === 'sphere'
          ? tr.comp_sphere(Math.round(s.heading) % 360, Math.round(s.alt0))
          : tr.comp_heading(Math.round(s.heading) % 360),
    })
    scheduleDraw()
  }

  const orientListener = useRef((e: Event) => onOrientRef.current(e as DeviceOrientationEvent))

  const stopCompass = () => {
    const s = skyRef.current
    if (s.evt) window.removeEventListener(s.evt, orientListener.current)
    clearTimeout(s.timer)
    s.evt = null
    s.compass = false
    s.heading = null
    s.altS = null
    s.iosD = null
    syncFacingUI()
  }

  const startCompass = async () => {
    const { t: tr } = propsRef.current
    if (!window.isSecureContext) {
      propsRef.current.onStatusChange({ kind: 'err', text: tr.comp_insecure })
      return
    }
    if (typeof DeviceOrientationEvent === 'undefined') {
      propsRef.current.onStatusChange({ kind: 'err', text: tr.comp_nosupport })
      return
    }
    const reqPerm = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
    if (typeof reqPerm === 'function') {
      try {
        if ((await reqPerm()) !== 'granted') {
          propsRef.current.onStatusChange({ kind: 'err', text: tr.comp_denied })
          return
        }
      } catch {
        propsRef.current.onStatusChange({ kind: 'err', text: tr.comp_denied })
        return
      }
    }
    const s = skyRef.current
    s.compass = true
    s.heading = null
    syncFacingUI()
    s.evt = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(s.evt, orientListener.current)
    s.timer = window.setTimeout(() => {
      if (s.compass && s.heading == null) {
        stopCompass()
        propsRef.current.onStatusChange({ kind: 'err', text: propsRef.current.t.comp_nodata })
      }
    }, 3000)
  }

  const setZoom = (z: number, mx: number, my: number) => {
    const s = skyRef.current
    const cv = canvasRef.current
    if (!cv) return
    if (propsRef.current.mode === 'sphere') {
      s.fov = Math.min(140, Math.max(15, 100 / z))
      scheduleDraw()
      return
    }
    const half = cv.clientWidth / 2
    const clamped = Math.min(6, Math.max(1, z))
    const lx = (mx - half - s.panX) / s.zoom
    const ly = (my - half - s.panY) / s.zoom
    s.zoom = clamped
    if (clamped === 1) {
      s.panX = 0
      s.panY = 0
    } else {
      s.panX = mx - half - lx * clamped
      s.panY = my - half - ly * clamped
    }
    cv.classList.toggle('touch-none', clamped > 1)
    scheduleDraw()
  }

  useImperativeHandle(ref, () => ({
    zoomIn() {
      const h = (canvasRef.current?.clientWidth || 320) / 2
      setZoom(curZoom() * 1.5, h, h)
    },
    zoomOut() {
      const h = (canvasRef.current?.clientWidth || 320) / 2
      setZoom(curZoom() / 1.5, h, h)
    },
    resetView() {
      const s = skyRef.current
      if (propsRef.current.mode === 'sphere') {
        s.alt0 = 15
        s.fov = 100
      } else {
        s.zoom = 1
        s.panX = 0
        s.panY = 0
        canvasRef.current?.classList.remove('touch-none')
      }
      scheduleDraw()
    },
    setFacing(deg: number) {
      stopCompass()
      skyRef.current.facing = deg
      syncFacingUI()
      scheduleDraw()
    },
    toggleCompass() {
      if (skyRef.current.compass) {
        const f = Math.round(curF()) % 360
        stopCompass()
        skyRef.current.facing = f
        syncFacingUI()
        scheduleDraw()
      } else {
        void startCompass()
      }
    },
  }))

  // Reset alt0/fov when switching to sphere
  useEffect(() => {
    if (mode === 'sphere') {
      skyRef.current.alt0 = 15
      skyRef.current.fov = 100
    }
    scheduleDraw()
  }, [mode])

  // Redraw when inputs change
  useEffect(() => {
    scheduleDraw()
  }, [date, lat, lon, bodyId, offsetMin, mode, compOffset, theme, lang])

  // Bind pointer, wheel, click, and resize listeners
  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    const ptrs = new Map<number, { x: number; y: number }>()
    let g0: { n: 1; x: number; y: number; F: number; alt0: number; px: number; py: number } | { n: 2; d: number; z: number } | null = null

    const skyPt = (e: PointerEvent | WheelEvent) => {
      const r = cv.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }

    const gestureStart = () => {
      const p = [...ptrs.values()]
      const s = skyRef.current
      if (p.length === 1) {
        g0 = { n: 1, x: p[0].x, y: p[0].y, F: curF(), alt0: s.alt0, px: s.panX, py: s.panY }
      } else if (p.length >= 2) {
        g0 = { n: 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, z: curZoom() }
      }
    }

    const onDown = (e: PointerEvent) => {
      ptrs.set(e.pointerId, skyPt(e))
      skyRef.current.dragged = false
      gestureStart()
    }
    const onMove = (e: PointerEvent) => {
      if (!ptrs.has(e.pointerId) || !g0) return
      ptrs.set(e.pointerId, skyPt(e))
      const p = [...ptrs.values()]
      const half = cv.clientWidth / 2
      const s = skyRef.current
      if (g0.n === 1 && p.length === 1) {
        const dx = p[0].x - g0.x
        const dy = p[0].y - g0.y
        if (!s.dragged && Math.hypot(dx, dy) < 6) return
        s.dragged = true
        if (propsRef.current.mode === 'sphere') {
          if (s.compass) stopCompass()
          const dpp = s.fov / (2 * half)
          s.facing = norm(g0.F - dx * dpp)
          syncFacingUI()
          s.alt0 = Math.max(-20, Math.min(90, g0.alt0 + dy * dpp))
        } else if (s.zoom > 1) {
          s.panX = g0.px + dx
          s.panY = g0.py + dy
        } else {
          if (s.compass) stopCompass()
          s.facing = norm(g0.F - (dx * 180) / (2 * half))
          syncFacingUI()
        }
        scheduleDraw()
      } else if (g0.n === 2 && p.length >= 2) {
        s.dragged = true
        setZoom(
          (g0.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / g0.d,
          (p[0].x + p[1].x) / 2,
          (p[0].y + p[1].y) / 2,
        )
      }
    }
    const onEnd = (e: PointerEvent) => {
      ptrs.delete(e.pointerId)
      if (ptrs.size) gestureStart()
      else g0 = null
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = skyPt(e)
      setZoom(curZoom() * (e.deltaY < 0 ? 1.25 : 0.8), p.x, p.y)
    }
    const onClick = (e: MouseEvent) => {
      const s = skyRef.current
      if (s.dragged) {
        s.dragged = false
        return
      }
      const rect = cv.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      let best: HitPoint | null = null
      let bd = 24
      for (const h of s.hits) {
        const d = Math.hypot(h.x - x, h.y - y)
        if (d < bd) {
          bd = d
          best = h
        }
      }
      if (best) propsRef.current.onSelectBody(best.id)
    }

    const onResize = () => scheduleDraw()
    cv.addEventListener('pointerdown', onDown)
    cv.addEventListener('pointermove', onMove)
    cv.addEventListener('pointerup', onEnd)
    cv.addEventListener('pointercancel', onEnd)
    cv.addEventListener('pointerleave', onEnd)
    cv.addEventListener('wheel', onWheel, { passive: false })
    cv.addEventListener('click', onClick)
    window.addEventListener('resize', onResize)

    return () => {
      stopCompass()
      clearTimeout(skyRef.current.raf)
      cv.removeEventListener('pointerdown', onDown)
      cv.removeEventListener('pointermove', onMove)
      cv.removeEventListener('pointerup', onEnd)
      cv.removeEventListener('pointercancel', onEnd)
      cv.removeEventListener('pointerleave', onEnd)
      cv.removeEventListener('wheel', onWheel)
      cv.removeEventListener('click', onClick)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      data-glass-skip=""
      role="img"
      aria-label="Sky chart"
      className={`w-full max-w-[600px] aspect-square cursor-grab select-none border border-black/10 dark:border-white/15 night:border-red-950 ${
        mode === 'sphere' ? 'rounded-[22px] touch-none' : 'rounded-full touch-pan-y'
      }`}
    />
  )
})
