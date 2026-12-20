import * as THREE from 'three'
import type { Palette } from './points-material'
import { FrameWatch, rememberTier, TIERS, type Tier } from './quality'
import { BeaconScene } from './scenes/beacon'
import { BitsScene } from './scenes/bits'
import { DeskScene } from './scenes/desk'
import { DustScene } from './scenes/dust'
import { ScreenScene } from './scenes/screen'
import { EarthScene } from './scenes/earth'
import { LatticeScene } from './scenes/lattice'
import { clamp, lerp, smoothstep, type Frame, type SceneContext, type ZoomScene } from './types'

// Colours come from CSS as sRGB and go to the screen untouched.
THREE.ColorManagement.enabled = false

export interface FrameInput {
  z: number
  time: number
  dt: number
  scrollY: number
  pointer: { x: number; y: number; strength: number; seen: boolean }
}

export interface EngineOptions {
  tier: Tier
  reducedMotion: boolean
}

/**
 * Owns the WebGL renderer and the list of scenes. Each frame it works out which scenes
 * are visible at the current zoom level and draws them back to front into one canvas.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer
  readonly palette: Palette
  readonly earth: EarthScene
  readonly beacon: BeaconScene
  readonly desk: DeskScene
  readonly screen: ScreenScene
  private scenes: ZoomScene[] = []
  private ctx: SceneContext
  private tier: Tier
  private watch: FrameWatch
  private width = 1
  private height = 1
  private zPrev = NaN
  private zVel = 0
  private revealStart = -1
  private frameState!: Frame

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: EngineOptions,
  ) {
    this.tier = opts.tier
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
    this.renderer.autoClear = false
    this.palette = readPalette()
    this.renderer.setClearColor(readColor('--color-night', '#0b0b0c'), 1)
    this.ctx = { palette: this.palette, density: this.tier.density }

    this.earth = new EarthScene(this.ctx)
    this.beacon = new BeaconScene(this.palette, this.earth.dotNdc)
    this.desk = new DeskScene(this.ctx, this.beacon.iris)
    this.screen = new ScreenScene(this.ctx, this.desk.screenNdc, this.beacon.iris)
    this.scenes = [
      this.earth,
      this.beacon,
      this.desk,
      this.screen,
      new LatticeScene(this.ctx),
      new BitsScene(this.ctx),
      new DustScene(this.ctx),
    ]

    this.watch = new FrameWatch(() => this.stepDown())
    this.resize()
  }

  /** Loads the first scene; resolves when the Earth can be drawn. */
  async start() {
    await this.earth.load()
    // The desk is built on the main thread once the Earth is up; it takes a few ms.
    await new Promise((r) => setTimeout(r, 0))
    this.desk.load()
    this.screen.load()
    if (this.tier.density < this.ctx.density) {
      const fraction = this.tier.density / this.ctx.density
      this.desk.setDensity(fraction)
      this.screen.setDensity(fraction)
    }
  }

  /** Scenes further down the zoom are added as they are built. */
  add(scene: ZoomScene, before?: ZoomScene) {
    const i = before ? this.scenes.indexOf(before) : -1
    if (i >= 0) this.scenes.splice(i, 0, scene)
    else this.scenes.push(scene)
  }

  get sceneContext() {
    return this.ctx
  }

  get currentTier() {
    return this.tier
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, this.tier.maxDpr)
    this.width = w
    this.height = h
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
  }

  /** Where the zoom is anchored on screen: right of centre on wide screens, low on phones. */
  private focusFor(z: number) {
    const aspect = this.width / this.height
    const wide = smoothstep(0.9, 1.35, aspect)
    // x: text sits on the left of every stop except the project screen.
    const xStops = lerp(0.24, 0, smoothstep(-0.15, -0.85, z)) + lerp(0, 0.22, smoothstep(-6.5, -7.7, z))
    // On phones the bits sit above the contact text, which is centred in the window.
    const yPhone = z > -0.5 ? lerp(-0.3, -0.24, smoothstep(6.6, 5.8, z)) : lerp(0, 0.62, smoothstep(-5, -7, z))
    return { x: xStops * wide, y: lerp(yPhone, -0.02, wide) }
  }

  frame(input: FrameInput) {
    const { z, dt } = input
    if (Number.isNaN(this.zPrev)) this.zPrev = z
    const rawVel = dt > 0 ? (z - this.zPrev) / dt : 0
    this.zVel += (clamp(rawVel, -30, 30) - this.zVel) * (1 - Math.exp(-dt * 8))
    this.zPrev = z

    if (this.earth.ready && this.revealStart < 0) {
      this.revealStart = input.time
      this.canvas.classList.add('is-ready')
    }
    const reveal = this.revealStart < 0 ? 0 : this.opts.reducedMotion ? 1 : clamp((input.time - this.revealStart) / 1.8, 0, 1)

    const f: Frame = (this.frameState = {
      z,
      zVel: this.zVel,
      time: input.time,
      dt,
      width: this.width,
      height: this.height,
      pixelRatio: this.renderer.getPixelRatio(),
      focus: this.focusFor(z),
      pointer: input.pointer,
      scrollY: input.scrollY,
      reducedMotion: this.opts.reducedMotion,
      reveal: easeOutCubic(reveal),
    })

    this.renderer.clear()
    for (const s of this.scenes) {
      if (!s.ready) continue
      const w = s.weight(z)
      s.update(f, w)
      if (w > 0.001) s.draw(this.renderer)
    }
    this.watch.sample(dt)
  }

  get lastFrame() {
    return this.frameState
  }

  private stepDown() {
    const next = this.tier.level - 1
    if (next < 1) return
    this.tier = TIERS[next as 1 | 2]
    rememberTier(next)
    this.resize()
    for (const s of this.scenes) s.setDensity?.(this.tier.density / this.ctx.density)
    this.watch.reset()
  }

  dispose() {
    for (const s of this.scenes) s.dispose()
    this.renderer.dispose()
  }
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

function readColor(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return new THREE.Color(v || fallback)
}

function readPalette(): Palette {
  return { bone: readColor('--color-bone', '#ece9e2'), accent: readColor('--color-accent', '#e65d33') }
}
