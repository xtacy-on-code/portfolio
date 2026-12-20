import type * as THREE from 'three'
import type { Palette } from './points-material'

/** Everything a scene needs to draw one frame. Sizes are CSS pixels. */
export interface Frame {
  /** log10 of the view height in metres. */
  z: number
  /** dz per second, smoothed. Negative while zooming in. */
  zVel: number
  time: number
  dt: number
  width: number
  height: number
  pixelRatio: number
  /** Where the zoom is anchored on screen, in NDC (lens shift). */
  focus: { x: number; y: number }
  /** Cursor in NDC, plus a 0..1 strength that rises with cursor speed. */
  pointer: { x: number; y: number; strength: number; seen: boolean }
  scrollY: number
  reducedMotion: boolean
  /** 0 (loading) .. 1: the scan-line reveal on first load. */
  reveal: number
}

export interface SceneContext {
  palette: Palette
  /** 0.35 .. 1 */
  density: number
}

/**
 * A scale on the zoom. weight() says how visible it is at a zoom level (0 hides it and
 * skips its draw call); update() places the camera and sets uniforms; draw() renders.
 */
export interface ZoomScene {
  readonly name: string
  ready: boolean
  weight(z: number): number
  update(frame: Frame, weight: number): void
  draw(renderer: THREE.WebGLRenderer): void
  /** Fraction of points to draw, for quality tiers. */
  setDensity?(fraction: number): void
  dispose(): void
}

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export const smootherstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
