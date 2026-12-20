import { describe, expect, it } from 'vitest'
import { ZoomMap } from './zoom-map'

const keys = [
  { y: 0, z: 7.2 },
  { y: 400, z: 7.1 },
  { y: 1000, z: 6.4 },
  { y: 1800, z: 6.3 },
  { y: 3600, z: 0.1 },
  { y: 5000, z: -0.1 },
]

describe('ZoomMap', () => {
  const map = new ZoomMap(keys)

  it('passes through every keyframe', () => {
    for (const k of keys) expect(map.zAt(k.y)).toBeCloseTo(k.z, 9)
  })

  it('never goes back up as you scroll down', () => {
    let prev = Infinity
    for (let y = -100; y <= 5200; y += 3) {
      const z = map.zAt(y)
      expect(z).toBeLessThanOrEqual(prev + 1e-12)
      prev = z
    }
  })

  it('inverts: yAt(zAt(y)) returns y', () => {
    for (const y of [10, 250, 777, 1500, 2600, 4321]) expect(map.yAt(map.zAt(y))).toBeCloseTo(y, 3)
  })

  it('clamps outside the keyframes', () => {
    expect(map.zAt(-500)).toBe(7.2)
    expect(map.zAt(99999)).toBe(-0.1)
    expect(map.yAt(9)).toBe(0)
    expect(map.yAt(-9)).toBe(5000)
  })
})

describe('ZoomMap stops', () => {
  it('keeps a slow stop between two fast segments linear', () => {
    const map = new ZoomMap([
      { y: 0, z: 7 },
      { y: 100, z: 1 },
      { y: 1100, z: 0 },
      { y: 1200, z: -6 },
    ])
    expect(map.zAt(600)).toBeCloseTo(0.5, 6)
  })
})
