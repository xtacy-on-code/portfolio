import * as THREE from 'three'
import { PointBuffer } from '../geometry/point-buffer'
import { createPointsMaterial, toGeometry } from '../points-material'
import { clamp, type Frame, type SceneContext, type ZoomScene } from '../types'

/**
 * Specks that stream outward from the focus while the zoom is moving, so the long empty
 * stretches between stops still feel like travel. Each speck sits on a log-scale tunnel
 * and moves out one cycle per decade of zoom; it is invisible when the zoom is still.
 */
export class DustScene implements ZoomScene {
  readonly name = 'dust'
  ready = true
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private material
  private points: THREE.Points
  private speed = 0

  constructor(ctx: SceneContext) {
    const buf = new PointBuffer(3)
    buf.defineExtra('aDir', 2)
    const n = Math.round(2600 * ctx.density)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      buf.push(0, 0, 0, 1.1 + Math.random() * 0.8, 0.35 + Math.random() * 0.4, Math.random() < 0.08 ? 1 : 0, 0, {
        aDir: [Math.cos(a), Math.sin(a)],
      })
    }
    this.material = createPointsMaterial('MODE_DUST', ctx.palette, { uZ: { value: 0 } })
    this.points = new THREE.Points(toGeometry(buf.finish()), this.material)
    this.points.frustumCulled = false
    this.scene.add(this.points)
  }

  weight(z: number) {
    // Only between stops, where nothing else is happening on screen.
    const inTravel = (z < 6.3 && z > 0.2) || (z < -1.1 && z > -7.8)
    return inTravel ? 1 : 0.0001
  }

  update(f: Frame, weight: number) {
    const u = this.material.uniforms
    const target = clamp(Math.abs(f.zVel) / 2.5, 0, 1)
    this.speed += (target - this.speed) * (1 - Math.exp(-f.dt * 6))
    u.uOpacity.value = f.reducedMotion ? 0 : this.speed * weight
    u.uZ.value = f.z
    u.uTime.value = f.time
    u.uPixelRatio.value = f.pixelRatio
    u.uViewport.value.set(f.width, f.height)
    u.uFocus.value.set(f.focus.x, f.focus.y)
  }

  draw(renderer: THREE.WebGLRenderer) {
    if (this.material.uniforms.uOpacity.value > 0.003) renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.points.geometry.dispose()
    this.material.dispose()
  }
}
