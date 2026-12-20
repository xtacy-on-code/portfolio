import * as THREE from 'three'
import { applyLensShift, keyframeBlend } from '../camera'
import { DESK_GROUP, HIT_BOXES, SCREEN_CENTRE, SCREEN_CORNERS, SCREEN_ELEVATION, sampleDesk } from '../geometry/desk-sampler'
import { createPointsMaterial, toGeometry } from '../points-material'
import { lerp, smoothstep, type Frame, type SceneContext, type ZoomScene } from '../types'

export type HubObject = keyof typeof HIT_BOXES

interface CamKey {
  z: number
  /** Camera direction from the target: elevation above the desk and azimuth, degrees. */
  elev: number
  azim: number
  look: [number, number, number]
  /** Pulls the camera back a little at a stop so the whole composition fits beside the text. */
  frame: number
}

// The dive arrives straight down, tilts to a three-quarter view of the desk, then swings
// round to face the laptop screen square on, ready for the screen stop.
const KEYS: CamKey[] = [
  { z: 1.0, elev: 90, azim: 0, look: [0.14, 0, 0.0], frame: 1 },
  { z: 0.35, elev: 72, azim: 4, look: [0.14, 0.02, 0.0], frame: 1.1 },
  { z: 0.0, elev: 40, azim: 12, look: [0.15, 0.05, -0.02], frame: 1.3 },
  { z: -0.42, elev: SCREEN_ELEVATION + 2, azim: 2, look: SCREEN_CENTRE, frame: 1 },
  { z: -1.2, elev: SCREEN_ELEVATION, azim: 0, look: SCREEN_CENTRE, frame: 1 },
]

/** Distance at which the shorter side of the view spans `size` metres (35 degree lens). */
const TAN = Math.tan((35 * Math.PI) / 360)

const HOVER_GROUPS: Record<HubObject, number[]> = {
  laptop: [DESK_GROUP.laptop, DESK_GROUP.lid],
  notebook: [DESK_GROUP.notebook],
  phone: [DESK_GROUP.phone],
}

export class DeskScene implements ZoomScene {
  readonly name = 'desk'
  ready = false
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50)
  private fitCamera = new THREE.PerspectiveCamera(35, 1, 0.01, 50)
  private scene = new THREE.Scene()
  private material
  private points?: THREE.Points
  private count = 0
  private parallax = new THREE.Vector2()
  private hover: Record<HubObject, number> = { laptop: 0, notebook: 0, phone: 0 }
  private hovered: HubObject | null = null
  private boxes: Record<HubObject, THREE.Vector3[]>
  private tmp = new THREE.Vector3()
  /** Laptop screen corners in NDC this frame (TL, TR, BR, BL), for the screen scene. */
  readonly screenNdc = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()]
  private screenWorld = SCREEN_CORNERS.map((c) => new THREE.Vector3(...c))
  private lastZ = 99

  constructor(
    private ctx: SceneContext,
    /** The beacon's opening: centre NDC and radius; the desk only shows inside it. */
    private iris: THREE.Vector3,
  ) {
    this.material = createPointsMaterial('MODE_3D', ctx.palette)
    this.material.uniforms.uAttenuate.value = 1
    this.material.uniforms.uStir.value.set(0.12, 0.018)
    this.boxes = Object.fromEntries(
      Object.entries(HIT_BOXES).map(([k, b]) => [k, boxCorners(b.place, b.min, b.max)]),
    ) as Record<HubObject, THREE.Vector3[]>
  }

  load() {
    const data = sampleDesk(this.ctx.density)
    this.points = new THREE.Points(toGeometry(data), this.material)
    this.points.frustumCulled = false
    this.count = data.count
    this.scene.add(this.points)
    this.ready = true
  }

  weight(z: number) {
    return smoothstep(1.05, 0.8, z) * (1 - smoothstep(-0.5, -0.78, z))
  }

  setDensity(fraction: number) {
    this.points?.geometry.setDrawRange(0, Math.floor(this.count * fraction))
  }

  /** Hover state from the page: which object the pointer is over, if any. */
  setHovered(name: HubObject | null) {
    this.hovered = name
  }

  /**
   * Which desk object is under a point in NDC, if the desk is the current stop. Uses the
   * screen-space bounds of each object's box, padded a little for easier aiming.
   */
  pick(x: number, y: number): HubObject | null {
    if (Math.abs(this.lastZ) > 0.2) return null
    let best: HubObject | null = null
    let bestArea = Infinity
    for (const name of Object.keys(this.boxes) as HubObject[]) {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (const c of this.boxes[name]) {
        this.tmp.copy(c).project(this.camera)
        x0 = Math.min(x0, this.tmp.x)
        x1 = Math.max(x1, this.tmp.x)
        y0 = Math.min(y0, this.tmp.y)
        y1 = Math.max(y1, this.tmp.y)
      }
      const pad = 0.015
      if (x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad) {
        const area = (x1 - x0) * (y1 - y0)
        if (area < bestArea) {
          best = name
          bestArea = area
        }
      }
    }
    return best
  }

  update(f: Frame, weight: number) {
    this.lastZ = f.z
    if (!this.points) return
    const u = this.material.uniforms
    const k = 1 - Math.exp(-f.dt * 3)
    this.parallax.x += (f.pointer.x - this.parallax.x) * k
    this.parallax.y += (f.pointer.y - this.parallax.y) * k
    // A little sway at the desk stop only, never while lining up with the screen.
    const sway = f.reducedMotion ? 0 : (1 - smoothstep(0.25, 0.6, f.z)) * smoothstep(-0.35, -0.1, f.z)

    const d = placeCamera(this.camera, f, f.z, this.parallax.x * sway, this.parallax.y * sway)

    // The screen scene stops following the camera once the laptop screen fills the view:
    // from there on the picture holds still, filling the window, until it pours into the page.
    const aspect = f.width / f.height
    const zFit = Math.log10(0.97 * (aspect >= 1 ? Math.max(0.18, 0.287 / aspect) : 0.287))
    const screenCam = f.z < zFit ? this.fitCamera : this.camera
    if (f.z < zFit) placeCamera(this.fitCamera, f, zFit, 0, 0)
    for (let i = 0; i < 4; i++) {
      this.tmp.copy(this.screenWorld[i]).project(screenCam)
      this.screenNdc[i].set(this.tmp.x, this.tmp.y)
    }

    // Hover: ease each object's highlight towards its target.
    const hk = 1 - Math.exp(-f.dt * 14)
    const boost = u.uGroupBoost.value as number[]
    const w = u.uGroupWeights.value as number[]
    for (let g = 0; g < w.length; g++) {
      w[g] = 1
      boost[g] = 0
    }
    for (const name of Object.keys(this.hover) as HubObject[]) {
      const target = this.hovered === name ? 1 : 0
      this.hover[name] += (target - this.hover[name]) * hk
      for (const g of HOVER_GROUPS[name]) {
        boost[g] = this.hover[name] * 0.85
        w[g] = 1 + this.hover[name] * 0.35
      }
    }
    // Blue blinks every few seconds.
    const blinkT = f.time % 4.7
    w[DESK_GROUP.eyes] = f.reducedMotion ? 1 : blinkT < 0.12 ? 0.05 : 1
    // The desk itself recedes as the camera lines up with the screen.
    w[DESK_GROUP.desk] *= 1 - 0.6 * smoothstep(-0.1, -0.45, f.z)

    u.uOpacity.value = weight
    u.uRefDepth.value = d
    u.uSizeScale.value = 1.3
    u.uTime.value = f.time
    u.uPixelRatio.value = f.pixelRatio
    u.uViewport.value.set(f.width, f.height)
    u.uFocus.value.set(f.focus.x, f.focus.y)
    u.uPointer.value.set(f.pointer.x, f.pointer.y, f.reducedMotion ? 0 : f.pointer.strength)
    u.uReveal.value.copy(this.iris)
    u.uTwinkle.value = f.reducedMotion ? 0 : 0.15
  }

  draw(renderer: THREE.WebGLRenderer) {
    if (this.points) renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.points?.geometry.dispose()
    this.material.dispose()
  }
}

/** Places a camera on the keyframed path at zoom level z; returns its distance to the target. */
function placeCamera(cam: THREE.PerspectiveCamera, f: Frame, z: number, swayX: number, swayY: number) {
  const { a, b, t } = keyframeBlend(KEYS, z)
  const elev = ((lerp(a.elev, b.elev, t) + swayY * 3) * Math.PI) / 180
  const azim = ((lerp(a.azim, b.azim, t) - swayX * 5) * Math.PI) / 180
  const look = new THREE.Vector3(lerp(a.look[0], b.look[0], t), lerp(a.look[1], b.look[1], t), lerp(a.look[2], b.look[2], t))
  const d = (Math.pow(10, z) * lerp(a.frame, b.frame, t)) / (2 * TAN)
  const dir = new THREE.Vector3(Math.cos(elev) * Math.sin(azim), Math.sin(elev), Math.cos(elev) * Math.cos(azim))
  // "Up" on screen is the back of the desk; this stays defined even looking straight down.
  const up = new THREE.Vector3(-Math.sin(elev) * Math.sin(azim), Math.cos(elev), -Math.sin(elev) * Math.cos(azim))
  cam.position.copy(look).addScaledVector(dir, d)
  cam.up.copy(up)
  cam.near = d * 0.02
  cam.far = d * 20 + 5
  cam.aspect = f.width / f.height
  cam.fov = fovFor(cam.aspect)
  cam.lookAt(look)
  applyLensShift(cam, f.focus.x, f.focus.y)
  cam.updateMatrixWorld()
  return d
}

function fovFor(aspect: number) {
  if (aspect >= 1) return 35
  return (2 * Math.atan(TAN / aspect) * 180) / Math.PI
}

function boxCorners(place: { x: number; z: number; rot: number }, min: number[], max: number[]) {
  const c = Math.cos(place.rot)
  const s = Math.sin(place.rot)
  const out: THREE.Vector3[] = []
  for (const x of [min[0], max[0]])
    for (const y of [min[1], max[1]])
      for (const z of [min[2], max[2]]) out.push(new THREE.Vector3(place.x + x * c + z * s, y, place.z - x * s + z * c))
  return out
}

