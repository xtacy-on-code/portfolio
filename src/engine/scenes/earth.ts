import * as THREE from 'three'
import { applyLensShift, keyframeBlend } from '../camera'
import { latLonToXYZ, sampleEarth, type EarthInput, type RasterChannel } from '../geometry/earth-sampler'
import { createPointsMaterial, toGeometry, type PointData } from '../points-material'
import { lerp, smoothstep, type Frame, type SceneContext, type ZoomScene } from '../types'
import earthUrl from '../../assets/data/earth.png?url'
import indiaUrl from '../../assets/data/india.png?url'

/** The dot the zoom dives into. A spot in central India; no town is named or drawn. */
export const DOT = { lat: 21.2, lon: 81.35 }

interface CamKey {
  z: number
  cam: { lat: number; lon: number; dist: number }
  look: { lat: number; lon: number; alt: number }
}

// Camera path. dist is measured from the Earth's centre in Earth radii; the altitude part
// (dist - 1) is blended in log space, so each decade of zoom moves the camera by the same
// ratio, which is what makes the dive feel steady.
const KEYS: CamKey[] = [
  { z: 7.32, cam: { lat: -12, lon: 80.4, dist: 3.5 }, look: { lat: 25, lon: 80.4, alt: 0.2 } },
  { z: 7.12, cam: { lat: -8, lon: 80.6, dist: 3.15 }, look: { lat: 24, lon: 80.6, alt: 0.14 } },
  { z: 6.4, cam: { lat: 16.5, lon: 80.8, dist: 1.95 }, look: { lat: 22, lon: 80.8, alt: 0 } },
  { z: 5.6, cam: { lat: DOT.lat - 0.18, lon: DOT.lon - 0.02, dist: 1.12 }, look: { lat: DOT.lat, lon: DOT.lon, alt: 0 } },
  { z: 4.6, cam: { lat: DOT.lat - 0.012, lon: DOT.lon, dist: 1.009 }, look: { lat: DOT.lat, lon: DOT.lon, alt: 0 } },
  { z: 3.6, cam: { lat: DOT.lat - 0.001, lon: DOT.lon, dist: 1.0009 }, look: { lat: DOT.lat, lon: DOT.lon, alt: 0 } },
]

export class EarthScene implements ZoomScene {
  readonly name = 'earth'
  ready = false
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.0001, 20)
  private scene = new THREE.Scene()
  private material
  private points?: THREE.Points
  private count = 0
  private parallax = new THREE.Vector2()
  private dotWorld = new THREE.Vector3(...latLonToXYZ(DOT.lat, DOT.lon, 1.0006))
  /** Where the dot is on screen this frame (NDC), for the beacon scene. */
  readonly dotNdc = new THREE.Vector2()

  constructor(private ctx: SceneContext) {
    this.material = createPointsMaterial('MODE_3D', ctx.palette)
    this.material.uniforms.uDepthFade.value = 1
    this.material.uniforms.uStir.value.set(0.16, 0.035)
  }

  async load() {
    const [earth, india] = await Promise.all([readImage(earthUrl), readImage(indiaUrl)])
    const input: EarthInput = { earth, india, density: this.ctx.density, dot: DOT }
    const data = await sampleInWorker(input)
    this.points = new THREE.Points(toGeometry(data), this.material)
    this.points.frustumCulled = false
    this.count = data.count
    this.scene.add(this.points)
    this.ready = true
  }

  weight(z: number) {
    return smoothstep(3.95, 4.55, z)
  }

  setDensity(fraction: number) {
    this.points?.geometry.setDrawRange(0, Math.floor(this.count * fraction))
  }

  update(f: Frame, weight: number) {
    const u = this.material.uniforms
    const { a, b, t } = keyframeBlend(KEYS, f.z)

    // Pointer parallax: a spring-free low-pass, a fraction of a degree.
    const k = 1 - Math.exp(-f.dt * 3)
    this.parallax.x += (f.pointer.x - this.parallax.x) * k
    this.parallax.y += (f.pointer.y - this.parallax.y) * k
    const sway = f.reducedMotion ? 0 : smoothstep(6.2, 7.0, f.z)

    const camLat = lerp(a.cam.lat, b.cam.lat, t) + this.parallax.y * 0.9 * sway
    const camLon = lerp(a.cam.lon, b.cam.lon, t) - this.parallax.x * 1.4 * sway
    const alt = Math.pow(10, lerp(Math.log10(a.cam.dist - 1), Math.log10(b.cam.dist - 1), t))
    const lookLat = lerp(a.look.lat, b.look.lat, t)
    const lookLon = lerp(a.look.lon, b.look.lon, t)
    const lookAlt = lerp(a.look.alt, b.look.alt, t)

    const cam = this.camera
    cam.position.set(...latLonToXYZ(camLat, camLon, 1 + alt))
    const target = new THREE.Vector3(...latLonToXYZ(lookLat, lookLon, 1 + lookAlt))
    // "Up" on screen is north.
    const north = new THREE.Vector3(...latLonToXYZ(lookLat + 1, lookLon, 1 + lookAlt)).sub(target).normalize()
    cam.up.copy(north)
    cam.near = Math.max(alt * 0.05, 1e-6)
    cam.far = 12
    cam.aspect = f.width / f.height
    cam.fov = fovFor(cam.aspect)
    cam.lookAt(target)
    applyLensShift(cam, f.focus.x, f.focus.y)
    cam.updateMatrixWorld()

    this.dotNdc.copy(projectToNdc(this.dotWorld, cam))

    // Detail levels: the global lattice hands over to the India detail, which hands over
    // to the made-up cluster around the dot.
    const z = f.z
    const w = u.uGroupWeights.value as number[]
    w[0] = lerp(0.35, 1, smoothstep(6.2, 6.9, z)) * smoothstep(5.2, 5.9, z)
    w[1] = lerp(0.35, 1, smoothstep(6.3, 6.9, z)) * smoothstep(5.3, 5.9, z)
    w[2] = (1 - smoothstep(6.6, 7.05, z)) * smoothstep(4.9, 5.5, z)
    w[3] = smoothstep(6.3, 6.85, z)
    w[4] = (1 - smoothstep(6.7, 7.1, z)) * smoothstep(4.7, 5.25, z)
    w[5] = (1 - smoothstep(5.55, 5.95, z)) * smoothstep(4.1, 4.65, z)

    u.uOpacity.value = weight
    u.uSizeScale.value = 1 + 0.7 * smoothstep(6.4, 4.6, z)
    u.uTime.value = f.time
    u.uPixelRatio.value = f.pixelRatio
    u.uViewport.value.set(f.width, f.height)
    u.uFocus.value.set(f.focus.x, f.focus.y)
    u.uPointer.value.set(f.pointer.x, f.pointer.y, f.reducedMotion ? 0 : f.pointer.strength)
    u.uScan.value = f.reveal * 3.2
  }

  draw(renderer: THREE.WebGLRenderer) {
    if (this.points) renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.points?.geometry.dispose()
    this.material.dispose()
  }
}

/** Vertical field of view: 35 degrees across the shorter side of the screen. */
export function fovFor(aspect: number) {
  if (aspect >= 1) return 35
  return (2 * Math.atan(Math.tan((35 * Math.PI) / 360) / aspect) * 180) / Math.PI
}

export function projectToNdc(p: THREE.Vector3, cam: THREE.Camera) {
  const v = p.clone().project(cam)
  return new THREE.Vector2(v.x, v.y)
}

async function readImage(url: string): Promise<RasterChannel> {
  const res = await fetch(url)
  const blob = await res.blob()
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.drawImage(bmp, 0, 0)
  const { data } = g.getImageData(0, 0, bmp.width, bmp.height)
  bmp.close()
  return { width: canvas.width, height: canvas.height, data }
}

function sampleInWorker(input: EarthInput): Promise<PointData> {
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('../workers/earth.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(sampleEarth(input))
      return
    }
    worker.onmessage = (e: MessageEvent<PointData>) => {
      resolve(e.data)
      worker.terminate()
    }
    worker.onerror = (err) => {
      worker.terminate()
      // Some sandboxes refuse module workers; sample on the main thread instead.
      try {
        resolve(sampleEarth(input))
      } catch {
        reject(err)
      }
    }
    // Copied, not transferred, so the main-thread fallback above still has the pixels.
    worker.postMessage(input)
  })
}
