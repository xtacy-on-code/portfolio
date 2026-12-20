import type { PointData } from '../points-material'
import { rng } from './random'

/**
 * Collects points one at a time, then hands out typed arrays. finish() shuffles the
 * points, so drawing only the first N of them is still an even sample of the whole
 * shape. That is how quality tiers draw fewer points without rebuilding anything.
 */
export class PointBuffer {
  private pos: number[] = []
  private size: number[] = []
  private alpha: number[] = []
  private color: number[] = []
  private seed: number[] = []
  private group: number[] = []
  private extras = new Map<string, { itemSize: number; values: number[] }>()
  private rand: () => number

  constructor(seed = 1) {
    this.rand = rng(seed)
  }

  get count() {
    return this.size.length
  }

  defineExtra(name: string, itemSize: number) {
    this.extras.set(name, { itemSize, values: [] })
  }

  push(x: number, y: number, z: number, size: number, alpha: number, color = 0, group = 0, extra?: Record<string, number[]>) {
    this.pos.push(x, y, z)
    this.size.push(size)
    this.alpha.push(alpha)
    this.color.push(color)
    this.seed.push(this.rand())
    this.group.push(group)
    for (const [name, e] of this.extras) {
      const v = extra?.[name]
      for (let i = 0; i < e.itemSize; i++) e.values.push(v ? v[i] : 0)
    }
  }

  finish(shuffle = true): PointData {
    const n = this.count
    const order = Array.from({ length: n }, (_, i) => i)
    if (shuffle) {
      const r = rng(0x5eed + n)
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1))
        const t = order[i]
        order[i] = order[j]
        order[j] = t
      }
    }
    const out: PointData = {
      count: n,
      position: new Float32Array(n * 3),
      size: new Float32Array(n),
      alpha: new Float32Array(n),
      color: new Float32Array(n),
      seed: new Float32Array(n),
      group: new Float32Array(n),
      extra: {},
    }
    const extraArrays = [...this.extras].map(([name, e]) => {
      const array = new Float32Array(n * e.itemSize)
      out.extra![name] = { array, itemSize: e.itemSize }
      return { array, e }
    })
    for (let k = 0; k < n; k++) {
      const i = order[k]
      out.position[k * 3] = this.pos[i * 3]
      out.position[k * 3 + 1] = this.pos[i * 3 + 1]
      out.position[k * 3 + 2] = this.pos[i * 3 + 2]
      out.size[k] = this.size[i]
      out.alpha[k] = this.alpha[i]
      out.color[k] = this.color[i]
      out.seed[k] = this.seed[i]
      out.group[k] = this.group[i]
      for (const { array, e } of extraArrays) {
        for (let c = 0; c < e.itemSize; c++) array[k * e.itemSize + c] = e.values[i * e.itemSize + c]
      }
    }
    return out
  }
}
