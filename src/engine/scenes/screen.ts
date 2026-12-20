import * as THREE from 'three'
import { sampleScreen, SCREEN_GROUP, type TileArt } from '../geometry/screen-sampler'
import { createPointsMaterial, toGeometry } from '../points-material'
import { clamp, lerp, smoothstep, type Frame, type SceneContext, type ZoomScene } from '../types'

type Corners = readonly THREE.Vector2[]

/**
 * The laptop screen, then the project tiles. While the camera lines up with the laptop,
 * these points are drawn on its screen through a homography (the flat screen seen in
 * perspective). As the zoom passes the screen they pour out and settle into the four
 * tile frames in the page, which they then follow as the page scrolls.
 */
export class ScreenScene implements ZoomScene {
  readonly name = 'screen'
  ready = false
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private material
  private points?: THREE.Points
  private count = 0
  private tiles: HTMLElement[] = []
  private hovered = -1
  private hover = [0, 0, 0, 0]

  constructor(
    private ctx: SceneContext,
    /** Laptop screen corners in NDC (TL, TR, BR, BL), updated by the desk scene. */
    private corners: Corners,
    private iris: THREE.Vector3,
  ) {
    this.material = createPointsMaterial('MODE_SCREEN', ctx.palette, {
      uH: { value: new THREE.Matrix3() },
      uTileRects: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uTileMorph: { value: [0, 0, 0, 0] },
      uTileFade: { value: [1, 1, 1, 1] },
      uTileBoost: { value: [0, 0, 0, 0] },
      uLaptopSize: { value: 0.4 },
      uPreFade: { value: 1 },
    })
    this.material.uniforms.uStir.value.set(0.12, 0.03)
  }

  load() {
    this.tiles = [...document.querySelectorAll<HTMLElement>('[data-tile-art]')]
    const arts = this.tiles.map((t) => (t.dataset.art ?? 'document') as TileArt)
    if (arts.length === 0) return
    const data = sampleScreen(arts, this.ctx.density)
    this.points = new THREE.Points(toGeometry(data), this.material)
    this.points.frustumCulled = false
    this.count = data.count
    this.scene.add(this.points)
    this.ready = true
  }

  setDensity(fraction: number) {
    this.points?.geometry.setDrawRange(0, Math.floor(this.count * fraction))
  }

  setHoveredTile(i: number) {
    this.hovered = i
  }

  weight(z: number) {
    return smoothstep(0.42, 0.18, z) * (1 - smoothstep(-1.09, -1.24, z))
  }

  update(f: Frame, weight: number) {
    if (!this.points || weight <= 0.001) return
    const u = this.material.uniforms
    squareToQuad(this.corners, u.uH.value as THREE.Matrix3)

    // Each tile's points leave the laptop picture as that tile rises into the window,
    // from the bottom edge to just below the middle.
    const rects = u.uTileRects.value as THREE.Vector4[]
    const tileMorph = u.uTileMorph.value as number[]
    const pageShown = smoothstep(-0.55, -0.75, f.z)
    let morph = 0
    this.tiles.forEach((el, i) => {
      if (pageShown <= 0) {
        tileMorph[i] = 0
        return
      }
      const r = el.getBoundingClientRect()
      rects[i].set((r.left / f.width) * 2 - 1, 1 - (r.top / f.height) * 2, (r.width / f.width) * 2, (r.height / f.height) * 2)
      tileMorph[i] = pageShown * smoothstep(f.height * 1.02, f.height * 0.45, r.top)
      morph = Math.max(morph, tileMorph[i])
    })

    // On the laptop the points are drawn smaller, roughly in proportion to the screen.
    const screenPx = Math.hypot(this.corners[1].x - this.corners[0].x, (this.corners[1].y - this.corners[0].y) / (f.width / f.height)) * f.width * 0.5
    u.uLaptopSize.value = clamp((screenPx * 0.2) / 520, 0.32, 1)

    const w = u.uGroupWeights.value as number[]
    // The rest of the laptop picture fades as the page's own heading arrives.
    const fadeOut = 1 - smoothstep(-0.8, -0.93, f.z)
    w[SCREEN_GROUP.art] = 1
    w[SCREEN_GROUP.lattice] = 1
    w[SCREEN_GROUP.outline] = lerp(1, 0.3, morph)
    w[SCREEN_GROUP.chrome] = fadeOut
    w[SCREEN_GROUP.backlight] = fadeOut
    u.uPreFade.value = lerp(0.4, 1, fadeOut)

    const k = 1 - Math.exp(-f.dt * 12)
    const fade = u.uTileFade.value as number[]
    const boost = u.uTileBoost.value as number[]
    for (let i = 0; i < 4; i++) {
      this.hover[i] += ((this.hovered === i ? 1 : 0) - this.hover[i]) * k
      const others = this.hovered >= 0 && this.hovered !== i ? 1 : 0
      fade[i] = 1 + this.hover[i] * 0.3 - others * 0.25
      boost[i] = this.hover[i] * 0.55
    }

    u.uOpacity.value = weight * 1.35
    u.uSizeScale.value = 1.75
    u.uTime.value = f.time
    u.uPixelRatio.value = f.pixelRatio
    u.uViewport.value.set(f.width, f.height)
    u.uFocus.value.set(f.focus.x, f.focus.y)
    u.uPointer.value.set(f.pointer.x, f.pointer.y, f.reducedMotion ? 0 : f.pointer.strength)
    u.uReveal.value.copy(this.iris)
    u.uTwinkle.value = f.reducedMotion ? 0 : 0.2
  }

  draw(renderer: THREE.WebGLRenderer) {
    if (this.points) renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.points?.geometry.dispose()
    this.material.dispose()
  }
}

/**
 * The projective map from the unit square (u right, v down) onto a quadrilateral, given
 * its corners top-left, top-right, bottom-right, bottom-left (Heckbert's square-to-quad).
 * Written into `out` so the shader can map any (u, v) with one matrix multiply.
 */
export function squareToQuad(c: Corners, out: THREE.Matrix3) {
  const [p0, p1, p2, p3] = c
  const dx1 = p1.x - p2.x
  const dx2 = p3.x - p2.x
  const dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y
  const dy2 = p3.y - p2.y
  const dy3 = p0.y - p1.y + p2.y - p3.y
  let g = 0
  let h = 0
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1
    g = (dx3 * dy2 - dx2 * dy3) / den
    h = (dx1 * dy3 - dx3 * dy1) / den
  }
  const a = p1.x - p0.x + g * p1.x
  const b = p3.x - p0.x + h * p3.x
  const d = p1.y - p0.y + g * p1.y
  const e = p3.y - p0.y + h * p3.y
  out.set(a, b, p0.x, d, e, p0.y, g, h, 1)
  return out
}
