import { PointBuffer } from './point-buffer'
import { rng } from './random'
import type { PointData } from '../points-material'

/**
 * The desk at the bottom of the dive, built from points the way a LiDAR scan would see
 * it: surfaces are sampled along scan rows, edges are sampled densely and drawn brighter.
 *
 * Units are metres. The desk top is the plane y = 0, x points right and z points towards
 * the viewer. The laptop sits at the origin; everything else is placed around it.
 *
 * Groups (used to fade and highlight objects):
 *   0 desk   1 laptop base   2 notebook   3 phone   4 mug   5 robot   6 laptop lid   7 robot eyes
 */
export const DESK_GROUP = { desk: 0, laptop: 1, notebook: 2, phone: 3, mug: 4, robot: 5, lid: 6, eyes: 7 } as const

type V3 = [number, number, number]

/** Laptop lid: hinge line and the "up" direction of the lid, tilted 20 degrees back. */
const LID_TILT = (20 * Math.PI) / 180
const HINGE: V3 = [0, 0.016, -0.1075]
const LID_UP: V3 = [0, Math.cos(LID_TILT), -Math.sin(LID_TILT)]
const SCREEN = { halfW: 0.1435, t0: 0.016, t1: 0.196 }

const onLid = (x: number, t: number, lift = 0.0015): V3 => [
  HINGE[0] + x,
  HINGE[1] + LID_UP[1] * t + Math.sin(LID_TILT) * lift,
  HINGE[2] + LID_UP[2] * t + Math.cos(LID_TILT) * lift,
]

/** The laptop screen's corners in desk coordinates: top-left, top-right, bottom-right, bottom-left. */
export const SCREEN_CORNERS: V3[] = [
  onLid(-SCREEN.halfW, SCREEN.t1, 0.002),
  onLid(SCREEN.halfW, SCREEN.t1, 0.002),
  onLid(SCREEN.halfW, SCREEN.t0, 0.002),
  onLid(-SCREEN.halfW, SCREEN.t0, 0.002),
]
export const SCREEN_CENTRE: V3 = onLid(0, (SCREEN.t0 + SCREEN.t1) / 2, 0.002)
/** Direction the screen faces (its normal), as elevation above the desk in degrees. */
export const SCREEN_ELEVATION = 20

/** Placement of each object on the desk: centre (x, z) and rotation about the vertical axis. */
export const PLACE = {
  laptop: { x: 0, z: 0, rot: 0 },
  notebook: { x: 0.33, z: 0.08, rot: -0.14 },
  phone: { x: 0.5, z: -0.07, rot: 0.26 },
  mug: { x: 0.27, z: -0.23, rot: 0 },
  robot: { x: -0.2, z: -0.21, rot: 0.42 },
}

/** Hit boxes for the clickable objects, in each object's local frame (min and max corners). */
export const HIT_BOXES = {
  laptop: { place: PLACE.laptop, min: [-0.16, 0, -0.19] as V3, max: [0.16, 0.21, 0.11] as V3 },
  notebook: { place: PLACE.notebook, min: [-0.11, 0, -0.08] as V3, max: [0.14, 0.02, 0.08] as V3 },
  phone: { place: PLACE.phone, min: [-0.04, 0, -0.08] as V3, max: [0.04, 0.01, 0.08] as V3 },
}

/** Writes points through a placement transform (rotate about y, then move). */
class Pen {
  private c: number
  private s: number
  constructor(
    private buf: PointBuffer,
    private rand: () => number,
    private place: { x: number; z: number; rot: number },
    public group: number,
    private density: number,
  ) {
    this.c = Math.cos(place.rot)
    this.s = Math.sin(place.rot)
  }

  p(x: number, y: number, z: number, size: number, alpha: number, color = 0) {
    const wx = this.place.x + x * this.c + z * this.s
    const wz = this.place.z - x * this.s + z * this.c
    this.buf.push(wx, y, wz, size, alpha, color, this.group)
  }

  /** Points along a segment, `step` metres apart, with a little jitter. */
  line(a: V3, b: V3, step: number, size: number, alpha: number, color = 0, jitter = 0.0004) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const n = Math.max(2, Math.round(len / step))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      this.p(
        a[0] + (b[0] - a[0]) * t + (this.rand() - 0.5) * jitter,
        a[1] + (b[1] - a[1]) * t + (this.rand() - 0.5) * jitter,
        a[2] + (b[2] - a[2]) * t + (this.rand() - 0.5) * jitter,
        size * (0.85 + this.rand() * 0.3),
        alpha * (0.75 + this.rand() * 0.25),
        color,
      )
    }
  }

  /** Outline of a parallelogram o, o+u, o+u+v, o+v. */
  quadEdges(o: V3, u: V3, v: V3, step: number, size: number, alpha: number, color = 0) {
    const a = o
    const b = add(o, u)
    const c = add(b, v)
    const d = add(o, v)
    this.line(a, b, step, size, alpha, color)
    this.line(b, c, step, size, alpha, color)
    this.line(c, d, step, size, alpha, color)
    this.line(d, a, step, size, alpha, color)
  }

  /** Scan-row fill of a parallelogram. `shade(s, t)` can modulate alpha (0..1 coords). */
  quadFill(
    o: V3,
    u: V3,
    v: V3,
    rowStep: number,
    colStep: number,
    size: number,
    alpha: number,
    color = 0,
    shade?: (s: number, t: number) => number,
  ) {
    const k = 1 / Math.sqrt(this.density)
    const lu = len(u)
    const lv = len(v)
    const rows = Math.max(1, Math.round(lv / (rowStep * k)))
    const cols = Math.max(1, Math.round(lu / (colStep * k)))
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const s = Math.min(1, Math.max(0, (c + (this.rand() - 0.5) * 0.9) / cols))
        const t = r / rows
        const a = 1.5 * alpha * (shade ? shade(s, t) : 1) * (0.7 + this.rand() * 0.3)
        if (a < 0.01) continue
        this.p(
          o[0] + u[0] * s + v[0] * t,
          o[1] + u[1] * s + v[1] * t,
          o[2] + u[2] * s + v[2] * t,
          size * (0.8 + this.rand() * 0.4),
          a,
          color,
        )
      }
    }
  }

  /** A box resting at (cx, y0, cz): bright edges, faint faces (top, front, sides). */
  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, alpha = 1, fill = 0.14) {
    const x0 = cx - w / 2
    const x1 = cx + w / 2
    const z0 = cz - d / 2
    const z1 = cz + d / 2
    const y1 = y0 + h
    const corners: V3[] = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ]
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
    for (const [i, j] of edges) this.line(corners[i], corners[j], 0.0016, 1.5, 0.8 * alpha)
    if (fill > 0) {
      this.quadFill([x0, y1, z0], [w, 0, 0], [0, 0, d], 0.004, 0.004, 1.1, fill * alpha)
      this.quadFill([x0, y0, z1], [w, 0, 0], [0, h, 0], 0.004, 0.004, 1.1, fill * alpha)
      this.quadFill([x0, y0, z0], [0, 0, d], [0, h, 0], 0.005, 0.005, 1.1, fill * 0.7 * alpha)
      this.quadFill([x1, y0, z0], [0, 0, d], [0, h, 0], 0.005, 0.005, 1.1, fill * 0.7 * alpha)
    }
  }

  /** A horizontal circle (ring) at height y. */
  ring(cx: number, y: number, cz: number, r: number, step: number, size: number, alpha: number, color = 0) {
    const n = Math.max(12, Math.round((2 * Math.PI * r) / step))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      this.p(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, size * (0.85 + this.rand() * 0.3), alpha * (0.75 + this.rand() * 0.25), color)
    }
  }
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])

/** Footprints on the desk top, so the desk is not drawn through the objects on it. */
function occluded(x: number, z: number) {
  const inRect = (p: { x: number; z: number; rot: number }, hw: number, hd: number) => {
    const dx = x - p.x
    const dz = z - p.z
    const c = Math.cos(p.rot)
    const s = Math.sin(p.rot)
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    return Math.max(Math.abs(lx) / hw, Math.abs(lz) / hd)
  }
  const d = Math.min(
    inRect(PLACE.laptop, 0.158, 0.11),
    inRect(PLACE.notebook, 0.104, 0.078),
    inRect(PLACE.phone, 0.038, 0.078),
    Math.hypot(x - PLACE.mug.x, z - PLACE.mug.z) / 0.044,
    inRect(PLACE.robot, 0.036, 0.03),
  )
  // 0 inside a footprint, rising to 1 a little outside it (a soft contact shadow).
  return Math.min(1, Math.max(0, (d - 1) * 4))
}

export function sampleDesk(density: number): PointData {
  const buf = new PointBuffer(7)
  const rand = rng(42)
  const pen = (place: { x: number; z: number; rot: number }, group: number) => new Pen(buf, rand, place, group, density)

  // ---- Desk top: scan rows across a wooden top, with grain in the alpha.
  {
    const p = pen({ x: 0, z: 0, rot: 0 }, DESK_GROUP.desk)
    const X0 = -0.95
    const X1 = 1.0
    const Z0 = -0.42
    const Z1 = 0.4
    const k = 1 / Math.sqrt(density)
    const rowStep = 0.0065 * k
    const colStep = 0.0065 * k
    for (let zz = Z0; zz <= Z1; zz += rowStep) {
      for (let xx = X0; xx <= X1; xx += colStep) {
        const x = xx + (rand() - 0.5) * colStep * 0.9
        const z = zz + (rand() - 0.5) * 0.0012
        const shadow = occluded(x, z)
        if (shadow <= 0) continue
        const grain = 0.5 + 0.5 * Math.sin(x * 9 + Math.sin(z * 31 + x * 2.3) * 2.2 + Math.sin(z * 7.0) * 1.4)
        // Fade towards the far ends so the desk has no hard horizon.
        const edgeFade = Math.min(1, (X1 - x) / 0.35, (x - X0) / 0.35, (z - Z0) / 0.12 + 0.35, (Z1 - z) / 0.25)
        const a = (0.12 + 0.2 * grain * grain) * shadow * Math.max(0, edgeFade)
        if (a < 0.012) continue
        p.p(x, 0, z, 1.3 + rand() * 0.5, a)
      }
    }
  }

  // ---- Laptop: base, keyboard, trackpad.
  {
    const p = pen(PLACE.laptop, DESK_GROUP.laptop)
    const W = 0.31
    const D = 0.215
    const H = 0.016
    const x0 = -W / 2
    const z0 = -D / 2
    // Top surface and edges.
    p.quadFill([x0, H, z0], [W, 0, 0], [0, 0, D], 0.0045, 0.0045, 1.1, 0.13)
    p.quadEdges([x0, H, z0], [W, 0, 0], [0, 0, D], 0.0012, 1.6, 0.95)
    p.quadEdges([x0, 0.002, z0], [W, 0, 0], [0, 0, D], 0.0022, 1.3, 0.35)
    p.quadFill([x0, 0.002, D / 2], [W, 0, 0], [0, H - 0.002, 0], 0.004, 0.003, 1.1, 0.22)
    // Keys: six rows, the last one with a space bar.
    const kx0 = -0.128
    const kz0 = -0.096
    const pitch = 0.0193
    const key = 0.0162
    for (let r = 0; r < 6; r++) {
      const zc = kz0 + r * (r === 0 ? 0.012 : pitch) - (r > 0 ? 0.004 : 0)
      const depth = r === 0 ? 0.008 : key
      const cols = 13
      for (let c = 0; c < cols; c++) {
        let w = key
        let xc = kx0 + c * pitch + key / 2
        if (r === 5) {
          if (c === 4) {
            w = pitch * 5 - (pitch - key)
            xc = kx0 + 4 * pitch + w / 2
          } else if (c > 4 && c < 9) continue
        }
        const zz = zc + (r === 0 ? 0 : 0)
        p.quadEdges([xc - w / 2, H + 0.0012, zz], [w, 0, 0], [0, 0, depth], 0.0028, 1.1, 0.42)
        p.quadFill([xc - w / 2, H + 0.0012, zz], [w, 0, 0], [0, 0, depth], 0.004, 0.004, 1.0, 0.1)
      }
    }
    // Trackpad.
    p.quadEdges([-0.057, H + 0.0004, 0.022], [0.114, 0, 0], [0, 0, 0.07], 0.0016, 1.2, 0.6)
    // Hinge.
    p.line([x0 + 0.02, H + 0.002, z0 + 0.002], [-x0 - 0.02, H + 0.002, z0 + 0.002], 0.0015, 1.4, 0.55)
  }

  // ---- Laptop lid: outline, bezel, screen edge, camera. The screen scene draws the picture.
  {
    const p = pen(PLACE.laptop, DESK_GROUP.lid)
    const T = 0.206
    const hw = 0.155
    const o = onLid(-hw, 0, 0)
    const u: V3 = [2 * hw, 0, 0]
    const v = scale(LID_UP, T)
    p.quadEdges(o, u, v, 0.0012, 1.6, 0.95)
    // Bezel: fill the lid outside the screen.
    p.quadFill(o, u, v, 0.0035, 0.0035, 1.05, 0.13, 0, (s, t) => {
      const x = -hw + s * 2 * hw
      const tt = t * T
      const inside = Math.abs(x) < SCREEN.halfW && tt > SCREEN.t0 && tt < SCREEN.t1
      return inside ? 0 : 1
    })
    const so = onLid(-SCREEN.halfW, SCREEN.t0, 0.001)
    p.quadEdges(so, [2 * SCREEN.halfW, 0, 0], scale(LID_UP, SCREEN.t1 - SCREEN.t0), 0.0016, 1.2, 0.5)
    const cam = onLid(0, 0.2, 0.001)
    p.p(cam[0], cam[1], cam[2], 2.2, 0.8)
  }

  // ---- Notebook: an open pocket notebook with ruled pages, notes, and a small sketch.
  {
    const p = pen(PLACE.notebook, DESK_GROUP.notebook)
    const PW = 0.1
    const PD = 0.15
    const pageY = (x: number) => 0.003 + 0.0075 * Math.sin(Math.PI * Math.min(1, Math.abs(x) / PW) * 0.78)
    const k = 1 / Math.sqrt(density)
    // Pages (scan rows that follow the curl).
    for (let z = -PD / 2; z <= PD / 2; z += 0.0034 * k) {
      for (let x = -PW; x <= PW; x += 0.0034 * k) {
        const xx = x + (rand() - 0.5) * 0.002
        p.p(xx, pageY(xx), z, 1.05, 0.12 * (0.7 + rand() * 0.3))
      }
    }
    // Page outlines and spine.
    const edge = (x0: number, x1: number, z: number) => {
      const n = 60
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n
        p.p(x, pageY(x), z, 1.5, 0.85)
      }
    }
    edge(-PW, PW, -PD / 2)
    edge(-PW, PW, PD / 2)
    p.line([-PW, pageY(PW), -PD / 2], [-PW, pageY(PW), PD / 2], 0.0015, 1.5, 0.85)
    p.line([PW, pageY(PW), -PD / 2], [PW, pageY(PW), PD / 2], 0.0015, 1.5, 0.85)
    p.line([0, 0.003, -PD / 2], [0, 0.003, PD / 2], 0.0015, 1.3, 0.55)
    // Ruled lines.
    for (let z = -PD / 2 + 0.016; z < PD / 2 - 0.008; z += 0.0072) {
      for (const side of [-1, 1]) {
        const n = 34
        for (let i = 0; i <= n; i++) {
          const x = side * (0.008 + (0.084 * i) / n)
          p.p(x, pageY(x) + 0.0002, z, 0.9, 0.2)
        }
      }
    }
    // Handwriting on the left page: wavy strokes of different lengths.
    const lines = [0.07, 0.081, 0.055, 0.076, 0.04, 0.079, 0.066, 0.03, 0.072, 0.06, 0.05, 0.077, 0.045, 0.068, 0.058, 0.035, 0.07]
    lines.forEach((w, i) => {
      const z = -PD / 2 + 0.016 + i * 0.0072 - 0.002
      if (z > PD / 2 - 0.012) return
      const n = Math.round(w / 0.0011)
      for (let j = 0; j <= n; j++) {
        const x = -0.09 + (w * j) / n
        const wob = Math.sin(j * 1.9 + i) * 0.0008 + Math.sin(j * 0.37 + i * 3) * 0.0006
        p.p(x, pageY(x) + 0.0004, z + wob, 1.0, 0.5)
      }
    })
    // Sketch on the right page in accent ink: a planet, an arrow, a dot. The site, drawn by hand.
    {
      const cx = 0.035
      const cz = -0.03
      const r = 0.019
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2
        const x = cx + Math.cos(a) * r
        p.p(x, pageY(x) + 0.0005, cz + Math.sin(a) * r, 1.1, 0.75, 1)
      }
      for (let i = 0; i < 40; i++) {
        const x = cx - r * 0.9 + (i / 40) * r * 1.8
        p.p(x, pageY(x) + 0.0005, cz + Math.sin(i * 0.25) * 0.004, 1.0, 0.5, 1)
      }
      const ax0 = cx + 0.006
      const az0 = cz + 0.026
      const ax1 = 0.068
      const az1 = 0.05
      for (let i = 0; i <= 26; i++) {
        const t = i / 26
        const x = ax0 + (ax1 - ax0) * t
        p.p(x, pageY(x) + 0.0005, az0 + (az1 - az0) * t + Math.sin(t * Math.PI) * 0.004, 1.0, 0.7, 1)
      }
      p.p(ax1 + 0.006, pageY(ax1) + 0.0006, az1 + 0.004, 3.2, 0.95, 1)
    }
    // A pen beside it.
    p.line([0.124, 0.006, -0.06], [0.112, 0.006, 0.075], 0.001, 1.6, 0.7)
    p.line([0.112, 0.006, 0.075], [0.1105, 0.005, 0.083], 0.001, 1.3, 0.8, 1)
    p.line([0.1255, 0.007, -0.072], [0.124, 0.006, -0.06], 0.001, 1.8, 0.85, 1)
  }

  // ---- Phone: face up, lock screen with the time and one notification.
  {
    const p = pen(PLACE.phone, DESK_GROUP.phone)
    const W = 0.072
    const D = 0.152
    const H = 0.008
    const rr = 0.009
    // Rounded outline at the top face and the bottom.
    const outline = (y: number, step: number, size: number, alpha: number) => {
      const hw = W / 2 - rr
      const hd = D / 2 - rr
      p.line([-hw, y, -D / 2], [hw, y, -D / 2], step, size, alpha)
      p.line([-hw, y, D / 2], [hw, y, D / 2], step, size, alpha)
      p.line([-W / 2, y, -hd], [-W / 2, y, hd], step, size, alpha)
      p.line([W / 2, y, -hd], [W / 2, y, hd], step, size, alpha)
      const corners: [number, number, number][] = [
        [hw, hd, 0], [-hw, hd, Math.PI / 2], [-hw, -hd, Math.PI], [hw, -hd, Math.PI * 1.5],
      ]
      for (const [cx, cz, a0] of corners) {
        for (let i = 0; i <= 8; i++) {
          const a = a0 + (i / 8) * (Math.PI / 2)
          p.p(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr, size, alpha)
        }
      }
    }
    outline(H, 0.0012, 1.5, 0.95)
    outline(0.0015, 0.002, 1.2, 0.35)
    p.quadFill([-W / 2 + 0.004, H, -D / 2 + 0.004], [W - 0.008, 0, 0], [0, 0, D - 0.008], 0.003, 0.003, 1.0, 0.07)
    // Time: two short bold bars, centred near the top.
    p.quadFill([-0.017, H + 0.0003, -0.05], [0.034, 0, 0], [0, 0, 0.011], 0.0012, 0.0012, 1.0, 0.55)
    p.quadFill([-0.012, H + 0.0003, -0.034], [0.024, 0, 0], [0, 0, 0.0025], 0.0012, 0.0012, 0.9, 0.35)
    // Notification card with an accent dot.
    p.quadEdges([-0.03, H + 0.0003, -0.01], [0.06, 0, 0], [0, 0, 0.018], 0.0012, 1.0, 0.45)
    p.line([-0.016, H + 0.0004, -0.004], [0.022, H + 0.0004, -0.004], 0.0012, 1.0, 0.45)
    p.line([-0.016, H + 0.0004, 0.002], [0.01, H + 0.0004, 0.002], 0.0012, 1.0, 0.3)
    p.p(-0.023, H + 0.0006, -0.001, 3.4, 0.95, 1)
    // Speaker slot.
    p.line([-0.008, H + 0.0003, -D / 2 + 0.006], [0.008, H + 0.0003, -D / 2 + 0.006], 0.001, 1.0, 0.5)
  }

  // ---- Mug of coffee.
  {
    const p = pen(PLACE.mug, DESK_GROUP.mug)
    const R = 0.041
    const Hm = 0.095
    p.ring(0, Hm, 0, R, 0.0013, 1.5, 0.95)
    p.ring(0, Hm, 0, R - 0.004, 0.0016, 1.2, 0.5)
    p.ring(0, 0.001, 0, R, 0.0018, 1.3, 0.45)
    // Side: vertical scan lines, brighter towards the silhouette.
    const k = 1 / Math.sqrt(density)
    const cols = Math.round(80 / k)
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * Math.PI * 2
      const sil = Math.abs(Math.cos(a)) // facing the viewer -> dim, silhouette -> bright
      for (let y = 0.004; y < Hm; y += 0.0042 * k) {
        p.p(Math.cos(a) * R, y + (rand() - 0.5) * 0.002, Math.sin(a) * R, 1.05, (0.07 + 0.22 * sil * sil) * (0.7 + rand() * 0.3))
      }
    }
    // Coffee surface in accent.
    for (let i = 0; i < 260 * density; i++) {
      const r = Math.sqrt(rand()) * (R - 0.006)
      const a = rand() * Math.PI * 2
      p.p(Math.cos(a) * r, Hm - 0.012, Math.sin(a) * r, 1.0, 0.22, 1)
    }
    // Handle: a half ring on the right side, in the x-y plane.
    for (let i = 0; i <= 50; i++) {
      const a = -Math.PI / 2 + (i / 50) * Math.PI
      const hx = R + Math.cos(a) * 0.024
      const hy = Hm * 0.5 + Math.sin(a) * 0.028
      p.p(hx, hy, -0.004, 1.4, 0.8)
      p.p(hx, hy, 0.004, 1.4, 0.8)
    }
  }

  // ---- Blue, the desk robot: a small boxy body, a head with two accent eyes, an antenna.
  {
    const p = pen(PLACE.robot, DESK_GROUP.robot)
    // Treads.
    p.box(-0.026, 0, 0, 0.014, 0.016, 0.056, 0.8, 0.1)
    p.box(0.026, 0, 0, 0.014, 0.016, 0.056, 0.8, 0.1)
    // Body and neck.
    p.box(0, 0.012, 0, 0.044, 0.036, 0.042, 1, 0.13)
    p.line([0, 0.048, 0], [0, 0.056, 0], 0.001, 1.6, 0.8)
    // Head.
    p.box(0, 0.056, 0, 0.07, 0.046, 0.052, 1, 0.14)
    // Antenna with an accent tip.
    p.line([0.012, 0.102, -0.006], [0.018, 0.128, -0.008], 0.0012, 1.3, 0.75)
    p.p(0.018, 0.13, -0.008, 3.2, 0.95, 1)
    // Eyes: their own group, so they can blink.
    const eyes = pen(PLACE.robot, DESK_GROUP.eyes)
    for (const ex of [-0.016, 0.016]) {
      for (let i = 0; i < 40; i++) {
        const r = Math.sqrt(rand()) * 0.0068
        const a = rand() * Math.PI * 2
        eyes.p(ex + Math.cos(a) * r, 0.08 + Math.sin(a) * r, 0.0262, 1.4, 0.9, 1)
      }
      eyes.p(ex, 0.08, 0.0264, 4.2, 0.9, 1)
    }
  }

  return buf.finish()
}
