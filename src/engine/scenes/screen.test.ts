import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { squareToQuad } from './screen'

const apply = (m: THREE.Matrix3, u: number, v: number) => {
  const p = new THREE.Vector3(u, v, 1).applyMatrix3(m)
  return [p.x / p.z, p.y / p.z]
}

describe('squareToQuad', () => {
  it('maps the unit square corners onto a perspective quad', () => {
    const quad = [new THREE.Vector2(-0.5, 0.6), new THREE.Vector2(0.7, 0.5), new THREE.Vector2(0.9, -0.4), new THREE.Vector2(-0.8, -0.3)]
    const m = squareToQuad(quad, new THREE.Matrix3())
    const corners: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
    corners.forEach(([u, v], i) => {
      const [x, y] = apply(m, u, v)
      expect(x).toBeCloseTo(quad[i].x, 6)
      expect(y).toBeCloseTo(quad[i].y, 6)
    })
  })

  it('is affine for a parallelogram', () => {
    const quad = [new THREE.Vector2(0, 1), new THREE.Vector2(2, 1), new THREE.Vector2(2, 0), new THREE.Vector2(0, 0)]
    const m = squareToQuad(quad, new THREE.Matrix3())
    const [x, y] = apply(m, 0.5, 0.5)
    expect(x).toBeCloseTo(1)
    expect(y).toBeCloseTo(0.5)
  })
})
