import type * as THREE from 'three'
import { smootherstep } from './types'

/**
 * Shifts a perspective camera's image so the point it looks at lands at (fx, fy) in NDC
 * instead of the centre (a lens shift, like a tilt-shift lens). Every scene uses the same
 * shift, which is what keeps the nested zoom anchored on one spot as scenes hand over.
 */
export function applyLensShift(camera: THREE.PerspectiveCamera, fx: number, fy: number) {
  camera.updateProjectionMatrix()
  const e = camera.projectionMatrix.elements
  e[8] = -fx
  e[9] = -fy
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

/** Height of the view, in world units, at a distance d from a camera with vertical fov (degrees). */
export function viewHeightAt(fovDeg: number, d: number) {
  return 2 * d * Math.tan((fovDeg * Math.PI) / 360)
}

export function distanceForViewHeight(fovDeg: number, h: number) {
  return h / (2 * Math.tan((fovDeg * Math.PI) / 360))
}

/**
 * Keyframed values along z. Between two keyframes the blend uses smootherstep, so the
 * camera eases in and out of every stop instead of changing speed abruptly.
 */
export function keyframeBlend<K extends { z: number }>(keys: K[], z: number): { a: K; b: K; t: number } {
  // keys sorted by z descending (zoom goes from big z to small z)
  if (z >= keys[0].z) return { a: keys[0], b: keys[0], t: 0 }
  const last = keys[keys.length - 1]
  if (z <= last.z) return { a: last, b: last, t: 0 }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (z <= a.z && z >= b.z) return { a, b, t: smootherstep(a.z, b.z, z) }
  }
  return { a: last, b: last, t: 0 }
}
