/**
 * Maps scroll position to zoom level and back.
 *
 * z is log10 of the view height in metres: 7 is Earth from orbit, 0 is a desk, -8 is bits.
 * Each section in the page declares the z range it covers (data-z="start end"). Those
 * ranges become keyframes (scroll y, z), and we draw a smooth curve through them with
 * monotone cubic interpolation. "Monotone" matters: z only ever goes
 * down as you scroll down, so the curve can also be inverted, which is how dragging the
 * ruler turns a zoom level back into a scroll position.
 */

export interface Keyframe {
  y: number
  z: number
}

export class ZoomMap {
  private ys: number[]
  private zs: number[]
  private m: number[]

  constructor(keys: Keyframe[]) {
    const sorted = [...keys].sort((a, b) => a.y - b.y)
    // Drop keyframes at the same scroll position (shared section edges).
    const clean: Keyframe[] = []
    for (const k of sorted) {
      const last = clean[clean.length - 1]
      if (last && Math.abs(last.y - k.y) < 0.5) continue
      clean.push(k)
    }
    if (clean.length < 2) throw new Error('ZoomMap needs at least two keyframes')
    this.ys = clean.map((k) => k.y)
    this.zs = clean.map((k) => k.z)
    this.m = tangents(this.ys, this.zs)
  }

  get first(): Keyframe {
    return { y: this.ys[0], z: this.zs[0] }
  }

  get last(): Keyframe {
    const i = this.ys.length - 1
    return { y: this.ys[i], z: this.zs[i] }
  }

  /** Zoom level at a scroll position. Clamped to the first and last keyframe. */
  zAt(y: number): number {
    const { ys, zs, m } = this
    const n = ys.length
    if (y <= ys[0]) return zs[0]
    if (y >= ys[n - 1]) return zs[n - 1]
    let i = 0
    let hi = n - 1
    while (hi - i > 1) {
      const mid = (i + hi) >> 1
      if (ys[mid] <= y) i = mid
      else hi = mid
    }
    const h = ys[i + 1] - ys[i]
    const t = (y - ys[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * zs[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * zs[i + 1] +
      (t3 - t2) * h * m[i + 1]
    )
  }

  /** Scroll position for a zoom level, by bisection (the curve is monotone). */
  yAt(z: number): number {
    const first = this.first
    const last = this.last
    if (z >= first.z) return first.y
    if (z <= last.z) return last.y
    let lo = first.y
    let hi = last.y
    for (let k = 0; k < 48; k++) {
      const mid = (lo + hi) / 2
      if (this.zAt(mid) > z) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }
}

/**
 * Tangents for a monotone cubic Hermite curve. At each inner keyframe the slope is the
 * gentler of the two neighbouring segments. A stop (a slow segment between two fast
 * ones) then gets its own slope at both ends and stays a straight line, so its middle z
 * sits exactly in the middle of the section; the fast travel segments ease in and out of
 * it. A tangent never steeper than its segment also keeps the curve from overshooting.
 */
function tangents(xs: number[], ys: number[]): number[] {
  const n = xs.length
  const d: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = new Array<number>(n)
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : Math.sign(d[i]) * Math.min(Math.abs(d[i - 1]), Math.abs(d[i]))
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = m[i] / d[i]
    const b = m[i + 1] / d[i]
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      m[i] = t * a * d[i]
      m[i + 1] = t * b * d[i]
    }
  }
  return m
}

/**
 * Reads every element with data-z="start end" and turns it into keyframes. A section's
 * start z applies when its top edge reaches the middle of the viewport, and its end z
 * when its bottom edge does. The top of the page is clamped to scroll 0.
 */
export function measureKeyframes(root: ParentNode, viewportHeight: number, scrollTop = window.scrollY): Keyframe[] {
  const keys: Keyframe[] = []
  const half = viewportHeight / 2
  root.querySelectorAll<HTMLElement>('[data-z]').forEach((el) => {
    if (el.closest('[data-ruler]')) return
    const [start, end] = (el.dataset.z ?? '').split(/\s+/).map(Number)
    if (!Number.isFinite(start) || !Number.isFinite(end)) return
    const rect = el.getBoundingClientRect()
    const top = rect.top + scrollTop
    keys.push({ y: top - half, z: start }, { y: top + rect.height - half, z: end })
  })
  keys.sort((a, b) => a.y - b.y)
  if (keys.length && keys[0].y < 0) {
    // Start the page where the curve would be at scroll 0, so the first frame matches.
    const map = new ZoomMap(keys)
    const z0 = map.zAt(0)
    while (keys.length && keys[0].y <= 0) keys.shift()
    keys.unshift({ y: 0, z: z0 })
  }
  return keys
}
