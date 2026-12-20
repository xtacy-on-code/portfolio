import * as THREE from 'three'
import { PointBuffer } from '../geometry/point-buffer'
import { rng } from '../geometry/random'
import { createPointsMaterial, toGeometry } from '../points-material'
import { clamp, smoothstep, type Frame, type SceneContext, type ZoomScene } from '../types'

/** 3 x 5 dot glyphs for 0 and 1, rows top to bottom. */
const ZERO = ['111', '101', '101', '101', '111']
const ONE = ['010', '110', '010', '010', '111']

/** 5 x 7 lowercase letters for the word the bits gather into. */
const FONT: Record<string, string[]> = {
  h: ['1....', '1....', '1.11.', '11..1', '1...1', '1...1', '1...1'],
  e: ['.....', '.....', '.111.', '1...1', '11111', '1....', '.111.'],
  l: ['.11..', '..1..', '..1..', '..1..', '..1..', '..1..', '.111.'],
  o: ['.....', '.....', '.111.', '1...1', '1...1', '1...1', '.111.'],
}
const WORD = 'hello'
const DOTS_PER_PIXEL = 9

const CELL = { x: 22, y: 30 }
const REACH = 1150 // px from the focus that the grid covers

/**
 * The bottom of the zoom: the bits. A grid of 0s and 1s, each drawn as a 3 x 5 block of
 * dots, flickering as cells flip. The cursor parts them. At the contact stop some of the
 * dots leave the grid and gather into the word "hello".
 */
export class BitsScene implements ZoomScene {
  readonly name = 'bits'
  ready = true
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private material
  private points: THREE.Points
  private count: number

  constructor(ctx: SceneContext) {
    const rand = rng(8)
    const buf = new PointBuffer(23)
    buf.defineExtra('aCell', 2)
    buf.defineExtra('aDot', 2)
    buf.defineExtra('aMask', 2)
    buf.defineExtra('aTarget', 2)

    // Text targets in text pixels, centred on the word.
    const targets: [number, number][] = []
    const width = WORD.length * 6 - 1
    ;[...WORD].forEach((ch, li) => {
      FONT[ch].forEach((row, y) => {
        ;[...row].forEach((c, x) => {
          if (c !== '1') return
          for (let k = 0; k < DOTS_PER_PIXEL; k++) {
            targets.push([li * 6 + x - (width - 1) / 2 + (rand() - 0.5) * 0.7, y - 3 + (rand() - 0.5) * 0.7])
          }
        })
      })
    })

    // Grid cells inside an ellipse around the focus; fewer on low tiers.
    const cx = Math.ceil(REACH / CELL.x)
    const cy = Math.ceil((REACH * 0.62) / CELL.y)
    const keep = clamp(ctx.density * 1.1, 0.4, 1)
    const cells: { i: number; j: number; dots: number[] }[] = []
    const index = new Map<string, number>()
    for (let j = -cy; j <= cy; j++) {
      for (let i = -cx; i <= cx; i++) {
        const e = (i / cx) ** 2 + (j / cy) ** 2
        if (e > 1) continue
        if (Math.abs(i) > 3 && Math.abs(j) > 2 && rand() > keep) continue
        index.set(`${i},${j}`, cells.length)
        cells.push({ i, j, dots: [] })
      }
    }

    // Every dot that is lit in a 0 or in a 1.
    type Dot = { cell: number; x: number; y: number; m0: number; m1: number; target: [number, number] | null }
    const dots: Dot[] = []
    cells.forEach((c, ci) => {
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 3; x++) {
          const m0 = ZERO[y][x] === '1' ? 1 : 0
          const m1 = ONE[y][x] === '1' ? 1 : 0
          if (!m0 && !m1) continue
          c.dots.push(dots.length)
          dots.push({ cell: ci, x, y, m0, m1, target: null })
        }
    })

    // Send each text target the nearest free dot, so dots travel only a short way.
    const pitch = 10
    for (const t of targets) {
      const gi = Math.round((t[0] * pitch) / CELL.x)
      const gj = Math.round((t[1] * pitch) / CELL.y)
      let found = -1
      for (let r = 0; r < 4 && found < 0; r++) {
        for (let dj = -r; dj <= r && found < 0; dj++)
          for (let di = -r; di <= r && found < 0; di++) {
            const ci = index.get(`${gi + di},${gj + dj}`)
            if (ci === undefined) continue
            const free = cells[ci].dots.filter((d) => !dots[d].target)
            if (free.length) found = free[Math.floor(rand() * free.length)]
          }
      }
      if (found >= 0) dots[found].target = t
    }

    for (const d of dots) {
      const c = cells[d.cell]
      buf.push(0, 0, 0, d.target ? 2.0 : 1.9, 1, rand() < 0.035 ? 1 : 0, 0, {
        aCell: [c.i, c.j],
        aDot: [d.x, d.y],
        aMask: [d.m0, d.m1],
        aTarget: d.target ?? [-9999, -9999],
      })
    }
    const data = buf.finish()
    this.count = data.count
    this.material = createPointsMaterial('MODE_BITS', ctx.palette, {
      uCellSize: { value: new THREE.Vector2(CELL.x, CELL.y) },
      uScale: { value: 1 },
      uForm: { value: 0 },
      uTextPitch: { value: pitch },
      uTextCentre: { value: new THREE.Vector2() },
      uReach: { value: new THREE.Vector2(cx, cy) },
    })
    this.material.uniforms.uStir.value.set(0.13, 0.07)
    this.points = new THREE.Points(toGeometry(data), this.material)
    this.points.frustumCulled = false
    this.scene.add(this.points)
  }

  setDensity(fraction: number) {
    this.points.geometry.setDrawRange(0, Math.floor(this.count * fraction))
  }

  weight(z: number) {
    return smoothstep(-5.8, -6.9, z)
  }

  update(f: Frame, weight: number) {
    if (weight <= 0.001) return
    const u = this.material.uniforms
    // The grid approaches from far away: packed into a speck, then opening to full size.
    u.uScale.value = clamp(Math.pow(10, -(f.z + 8) * 0.5), 0.04, 1.3)
    u.uForm.value = smoothstep(-7.72, -8.0, f.z)
    // The word fits the narrower screens: 29 text pixels wide, at most 60% of the width.
    u.uTextPitch.value = Math.min(11, (f.width * 0.6) / 29)
    u.uTextCentre.value.set(f.focus.x, f.focus.y)

    // Once the visitor has moved the cursor, it always parts the bits a little.
    const s = f.reducedMotion ? 0 : f.pointer.seen ? Math.max(f.pointer.strength, 0.45) : f.pointer.strength
    u.uOpacity.value = weight
    u.uTime.value = f.reducedMotion ? 0 : f.time
    u.uPixelRatio.value = f.pixelRatio
    u.uViewport.value.set(f.width, f.height)
    u.uFocus.value.set(f.focus.x, f.focus.y)
    u.uPointer.value.set(f.pointer.x, f.pointer.y, s)
    u.uTwinkle.value = f.reducedMotion ? 0 : 0.1
    u.uSizeScale.value = 1.2
  }

  draw(renderer: THREE.WebGLRenderer) {
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.points.geometry.dispose()
    this.material.dispose()
  }
}
