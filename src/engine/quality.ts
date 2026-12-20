/**
 * Quality tiers. The first guess comes from cheap device hints; then the frame time is
 * watched and the tier steps down if frames stay slow, and the result is remembered for
 * the next visit. Tier 0 means "no WebGL": the page shows a static backdrop instead.
 */

export interface Tier {
  level: 0 | 1 | 2 | 3
  /** Cap on devicePixelRatio. */
  maxDpr: number
  /** Fraction of points built and drawn (0.35 .. 1). */
  density: number
}

export const TIERS: Record<1 | 2 | 3, Tier> = {
  1: { level: 1, maxDpr: 1, density: 0.4 },
  2: { level: 2, maxDpr: 1.5, density: 0.7 },
  3: { level: 3, maxDpr: 2, density: 1 },
}

const KEY = 'orbit-quality'

export function hasWebGL2(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch {
    return false
  }
}

export function initialTier(): Tier {
  try {
    const saved = Number(localStorage.getItem(KEY))
    if (saved === 1 || saved === 2 || saved === 3) return TIERS[saved]
  } catch {
    /* storage can be blocked; fall through to the guess */
  }
  const nav = navigator as Navigator & { deviceMemory?: number }
  const coarse = matchMedia('(pointer: coarse)').matches
  const cores = nav.hardwareConcurrency || 4
  const memory = nav.deviceMemory ?? 8
  if (coarse) return cores >= 8 && memory >= 6 ? TIERS[2] : TIERS[1]
  if (cores <= 4 || memory <= 4) return TIERS[2]
  return TIERS[3]
}

export function rememberTier(level: number) {
  try {
    localStorage.setItem(KEY, String(level))
  } catch {
    /* ignore */
  }
}

/**
 * Watches frame times. Calls onSlow() when the average over a two-second window stays
 * above 22 ms (under ~45 fps), at most once per window. Hidden tabs and the first
 * seconds after load (shader warm-up, data decoding) are ignored.
 */
export class FrameWatch {
  private sum = 0
  private n = 0
  private since = 0
  private grace = 2.5

  constructor(private onSlow: () => void) {}

  sample(dt: number) {
    if (this.grace > 0) {
      this.grace -= dt
      return
    }
    if (dt > 0.25) return // tab was hidden or a long task; not representative
    this.sum += dt
    this.n++
    this.since += dt
    if (this.since >= 2) {
      const avg = this.sum / this.n
      this.sum = 0
      this.n = 0
      this.since = 0
      if (avg > 0.022) this.onSlow()
    }
  }

  reset(grace = 1.5) {
    this.sum = 0
    this.n = 0
    this.since = 0
    this.grace = grace
  }
}
