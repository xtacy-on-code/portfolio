import { stops } from '../content/site'
import type { ZoomMap } from '../scroll/zoom-map'

/**
 * The scale ruler on the right edge: progress bar and menu in one.
 *
 * - Its marks are spaced by log scale: every power of ten gets the same height.
 * - The labels are plain links, so it works with a keyboard and without JavaScript.
 * - Drag it to fly through scale. On release the flick's velocity is projected forward
 *   (Apple's deceleration formula) to pick the stop it is heading for, and a critically
 *   damped spring carries the page there, starting at the finger's speed. Past either end
 *   the thumb rubber-bands instead of stopping dead.
 * - Up and down arrows step between stops when the ruler has focus.
 */

const Z_MAX = 7.5
const Z_RANGE = 16
const STOP_ZS = stops.map((s) => s.z)

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
const sup = (n: number) => String(n).replace(/./g, (c) => SUP[c] ?? c)

export function formatScale(z: number) {
  const e = Math.floor(z + 1e-9)
  const m = Math.pow(10, z - e)
  const mant = m >= 9.95 ? '1.0' : m.toFixed(1)
  return `${mant} × 10${sup(m >= 9.95 ? e + 1 : e)} m`
}

interface RulerOptions {
  map: ZoomMap
  getScroll: () => number
  scrollTo: (y: number, opts?: { immediate?: boolean; duration?: number }) => void
  reducedMotion: boolean
}

export function setupRuler(opts: RulerOptions) {
  const root = document.querySelector<HTMLElement>('[data-ruler]')!
  const track = root.querySelector<HTMLElement>('[data-ruler-track]')!
  const ticks = root.querySelector<HTMLElement>('[data-ruler-ticks]')!
  const thumb = root.querySelector<HTMLElement>('[data-ruler-thumb]')!
  const value = root.querySelector<HTMLElement>('[data-ruler-value]')!
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-stop]')]
  let map = opts.map
  let trackH = track.clientHeight || 1

  // Decade ticks.
  const majors = new Set<number>(stops.map((s) => s.exponent))
  for (let e = 7; e >= -8; e--) {
    const i = document.createElement('i')
    if (majors.has(e)) i.className = 'major'
    i.style.top = `${((Z_MAX - e) / Z_RANGE) * 100}%`
    ticks.appendChild(i)
  }

  const zToY = (z: number) => ((Z_MAX - z) / Z_RANGE) * trackH
  const yToZ = (y: number) => Z_MAX - (y / trackH) * Z_RANGE

  let dragging = false
  let dragZ = 0
  let dragOffset = 0
  let history: { t: number; z: number; y: number }[] = []
  let spring: { y: number; v: number; target: number } | null = null
  let lastText = ''
  let current = ''

  const api = {
    onSnap: () => {},
    setMap(m: ZoomMap) {
      map = m
      trackH = track.clientHeight || 1
    },
    nearestStopZ(z: number) {
      let best = STOP_ZS[0]
      for (const s of STOP_ZS) if (Math.abs(s - z) < Math.abs(best - z)) best = s
      return best
    },
    update(z: number, zVel: number) {
      if (spring) stepSpring()
      const shownZ = dragging ? dragZ : z
      const firstZ = map.first.z
      const lastZ = map.last.z
      let y = zToY(Math.min(firstZ, Math.max(lastZ, shownZ)))
      if (dragging) {
        // Rubber band past the ends: the further past, the less the thumb follows.
        const over = shownZ > firstZ ? zToY(shownZ) - zToY(firstZ) : shownZ < lastZ ? zToY(shownZ) - zToY(lastZ) : 0
        y += rubber(over, trackH * 0.25)
      }
      thumb.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
      const text = formatScale(z)
      if (text !== lastText) {
        value.textContent = text
        lastText = text
      }
      root.classList.toggle('is-moving', Math.abs(zVel) > 0.25 || !!spring)
      root.classList.toggle('is-dragging', dragging)

      // The current stop is the nearest one, but only while close to it.
      let id = ''
      for (const s of stops) if (Math.abs(s.z - z) < (s.id === 'orbit' || s.id === 'india' ? 0.35 : 0.6)) id = s.id
      if (id !== current) {
        current = id
        for (const a of links) {
          if (a.dataset.stop === id) a.setAttribute('aria-current', 'true')
          else a.removeAttribute('aria-current')
        }
      }
    },
  }

  function rubber(over: number, dim: number) {
    const c = 0.55
    return (over * dim * c) / (dim + c * Math.abs(over)) - over
  }

  function stepSpring() {
    if (!spring) return
    // Critically damped spring (no overshoot), response about 0.45 s, fixed 4 ms sub-steps.
    const k = 190
    const c = 2 * Math.sqrt(k)
    const dt = 1 / 240
    for (let i = 0; i < 4; i++) {
      const a = -k * (spring.y - spring.target) - c * spring.v
      spring.v += a * dt
      spring.y += spring.v * dt
    }
    opts.scrollTo(spring.y, { immediate: true })
    if (Math.abs(spring.y - spring.target) < 0.5 && Math.abs(spring.v) < 8) {
      opts.scrollTo(spring.target, { immediate: true })
      spring = null
      api.onSnap()
      pulse()
    }
  }

  function pulse() {
    const dot = thumb.querySelector<HTMLElement>('.ruler-dot')
    dot?.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  }

  // Apple's momentum projection: where a flick would come to rest.
  const project = (v: number, decel = 0.998) => ((v / 1000) * decel) / (1 - decel)

  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    track.setPointerCapture(e.pointerId)
    dragging = true
    spring = null
    trackH = track.clientHeight || 1
    const rect = track.getBoundingClientRect()
    const thumbY = zToY(map.zAt(opts.getScroll()))
    const py = e.clientY - rect.top
    // Grabbing near the thumb keeps the grab offset; elsewhere the thumb jumps to the pointer.
    dragOffset = Math.abs(py - thumbY) < 22 ? py - thumbY : 0
    dragZ = yToZ(py - dragOffset)
    history = [{ t: e.timeStamp, z: dragZ, y: opts.getScroll() }]
    opts.scrollTo(map.yAt(dragZ), { immediate: true })
    e.preventDefault()
  })

  track.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const rect = track.getBoundingClientRect()
    dragZ = yToZ(e.clientY - rect.top - dragOffset)
    const y = map.yAt(dragZ)
    opts.scrollTo(y, { immediate: true })
    history.push({ t: e.timeStamp, z: dragZ, y })
    if (history.length > 6) history.shift()
  })

  const release = (e: PointerEvent) => {
    if (!dragging) return
    dragging = false
    const recent = history.filter((h) => e.timeStamp - h.t < 120)
    let vz = 0
    let vy = 0
    if (recent.length >= 2) {
      const a = recent[0]
      const b = recent[recent.length - 1]
      const dt = (b.t - a.t) / 1000
      if (dt > 0) {
        vz = (b.z - a.z) / dt
        vy = (b.y - a.y) / dt
      }
    }
    const projected = Math.min(map.first.z, Math.max(map.last.z, dragZ)) + project(vz)
    const target = api.nearestStopZ(projected)
    const from = opts.getScroll()
    if (opts.reducedMotion) {
      opts.scrollTo(map.yAt(target), { immediate: true })
      api.onSnap()
      return
    }
    spring = { y: from, v: Math.max(-20000, Math.min(20000, vy)), target: map.yAt(target) }
  }
  track.addEventListener('pointerup', release)
  track.addEventListener('pointercancel', release)

  // Arrow keys step between stops while focus is on a ruler link.
  root.addEventListener('keydown', (e) => {
    const i = links.indexOf(document.activeElement as HTMLAnchorElement)
    if (i < 0) return
    let next = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(links.length - 1, i + 1)
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(0, i - 1)
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = links.length - 1
    if (next < 0) return
    e.preventDefault()
    links[next].focus()
    const z = Number(links[next].dataset.z)
    opts.scrollTo(map.yAt(z), { duration: 1.2 })
  })

  // Ruler links go to the scroll position of their stop's zoom level, not just the
  // section's top, so the scene is framed the same way the drag would leave it.
  for (const a of links) {
    a.addEventListener('click', (e) => {
      e.preventDefault()
      const z = Number(a.dataset.z)
      opts.scrollTo(map.yAt(z), { duration: 1.6 })
      history = []
    })
  }

  return api
}
