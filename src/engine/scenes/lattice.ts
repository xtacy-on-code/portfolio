import * as THREE from 'three'
import { PointBuffer } from '../geometry/point-buffer'
import { createPointsMaterial, toGeometry } from '../points-material'
import { smoothstep, type Frame, type SceneContext, type ZoomScene } from '../types'

const RADIUS = 34
const LAYERS = 3
/** Spacing, in CSS px, of the middle layer at the start of each decade. */
const BASE = 5

/**
 * The plunge after the project tiles: a square lattice of dots around the focus, like the
 * pixels of the screen seen ever closer. It is drawn as three copies at spacings ten times
 * apart. As the zoom falls by one decade every copy grows ten times, so the finest copy
 * becomes the middle one and the middle one the coarsest: the picture repeats each decade,
 * which is what makes the zoom feel endless. Each copy fades by its spacing, so there is
 * no visible jump when they swap roles.
 */
export class LatticeScene implements ZoomScene {
  readonly name = 'lattice'
  ready = true
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private layers: { points: THREE.Points; material: THREE.ShaderMaterial }[] = []
  private geometry: THREE.BufferGeometry

  constructor(ctx: SceneContext) {
    const buf = new PointBuffer(19)
    buf.defineExtra('aCell', 2)
    const step = ctx.density < 0.6 ? 2 : 1
    for (let j = -RADIUS; j <= RADIUS; j += step) {
      for (let i = -RADIUS; i <= RADIUS; i += step) {
        if (i * i + j * j > RADIUS * RADIUS) continue
        const accent = (i * 7 + j * 13) % 29 === 0 ? 1 : 0
        buf.push(0, 0, 0, 1.6, 0.95, accent, 0, { aCell: [i, j] })
      }
    }
    this.geometry = toGeometry(buf.finish(false))
    for (let k = 0; k < LAYERS; k++) {
      const material = createPointsMaterial('MODE_GRID', ctx.palette, {
        uSpacing: { value: 10 },
        uGridRadius: { value: RADIUS },
      })
      material.uniforms.uStir.value.set(0.1, 0.03)
      const points = new THREE.Points(this.geometry, material)
      points.frustumCulled = false
      this.layers.push({ points, material })
      this.scene.add(points)
    }
  }

  weight(z: number) {
    return smoothstep(-0.98, -1.3, z) * (1 - smoothstep(-5.9, -6.9, z))
  }

  update(f: Frame, weight: number) {
    // Decades fallen since the tiles; the fractional part drives the repeat.
    const depth = -1.0 - f.z
    const phase = depth - Math.floor(depth)
    this.layers.forEach(({ material }, k) => {
      const u = material.uniforms
      const spacing = BASE * Math.pow(10, phase + k - 1)
      // Brightest around 15-40 px apart; fades towards very dense and very sparse.
      const x = Math.log10(spacing / 20)
      const fade = Math.exp(-(x * x) / 0.32)
      u.uSpacing.value = spacing
      u.uOpacity.value = weight * fade * 1.5
      u.uSizeScale.value = 1 + 0.8 * smoothstep(5, 80, spacing)
      u.uTime.value = f.time
      u.uPixelRatio.value = f.pixelRatio
      u.uViewport.value.set(f.width, f.height)
      u.uFocus.value.set(f.focus.x, f.focus.y)
      u.uPointer.value.set(f.pointer.x, f.pointer.y, f.reducedMotion ? 0 : f.pointer.strength)
      u.uTwinkle.value = f.reducedMotion ? 0 : 0.25
    })
  }

  draw(renderer: THREE.WebGLRenderer) {
    for (const { points, material } of this.layers) {
      points.visible = material.uniforms.uOpacity.value > 0.004
    }
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.geometry.dispose()
    for (const { material } of this.layers) material.dispose()
  }
}
