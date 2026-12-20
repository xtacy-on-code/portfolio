import { PointBuffer } from './point-buffer'
import { rng } from './random'
import type { PointData } from '../points-material'

/**
 * The picture on the laptop screen, and the four project illustrations it turns into.
 *
 * Every point has two homes: aUV, where it sits on the laptop screen (0..1, y down), and
 * aTile, where it sits inside one of the four project tiles on the page (0..1, y down,
 * plus the tile index). The shader slides each point from the first to the second.
 *
 * On the laptop the page is drawn small: a header, the wins strip, and the four tiles in
 * a row. On the page the tiles are big and staggered, so the same points rearrange.
 *
 * Groups: 0 tile art   1 tile background lattice   2 tile outline   3 laptop page chrome
 *         4 laptop backlight
 */
export const SCREEN_GROUP = { art: 0, lattice: 1, outline: 2, chrome: 3, backlight: 4 } as const

export type TileArt = 'pipeline' | 'document' | 'ledger' | 'triage'

/** Where each tile sits on the laptop screen (u, v, width, height in screen UV). */
const LAPTOP_TILES = [0.05, 0.285, 0.52, 0.755].map((u) => ({ u, v: 0.47, w: 0.2, h: 0.199 }))

/** Spacing is given in pixels of a reference 640 x 400 tile. */
const REF_W = 640
const REF_H = 400

class TilePen {
  constructor(
    private buf: PointBuffer,
    private rand: () => number,
    private tile: number,
    private density: number,
  ) {}

  dot(x: number, y: number, size: number, alpha: number, color = 0, group: number = SCREEN_GROUP.art) {
    const r = LAPTOP_TILES[this.tile]
    this.buf.push(0, 0, 0, size, alpha, color, group, {
      aUV: [r.u + x * r.w, r.v + y * r.h],
      aTile: [x, y, this.tile],
    })
  }

  line(x0: number, y0: number, x1: number, y1: number, px: number, size: number, alpha: number, color = 0, group?: number) {
    const lenPx = Math.hypot((x1 - x0) * REF_W, (y1 - y0) * REF_H)
    const n = Math.max(1, Math.round(lenPx / (px / Math.sqrt(this.density))))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      this.dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size * (0.85 + this.rand() * 0.3), alpha * (0.8 + this.rand() * 0.2), color, group)
    }
  }

  rect(x: number, y: number, w: number, h: number, px: number, size: number, alpha: number, color = 0, group?: number) {
    this.line(x, y, x + w, y, px, size, alpha, color, group)
    this.line(x + w, y, x + w, y + h, px, size, alpha, color, group)
    this.line(x + w, y + h, x, y + h, px, size, alpha, color, group)
    this.line(x, y + h, x, y, px, size, alpha, color, group)
  }

  /** Rounded rectangle outline; r is in reference pixels. */
  rrect(x: number, y: number, w: number, h: number, rPx: number, px: number, size: number, alpha: number, color = 0) {
    const rx = rPx / REF_W
    const ry = rPx / REF_H
    this.line(x + rx, y, x + w - rx, y, px, size, alpha, color)
    this.line(x + rx, y + h, x + w - rx, y + h, px, size, alpha, color)
    this.line(x, y + ry, x, y + h - ry, px, size, alpha, color)
    this.line(x + w, y + ry, x + w, y + h - ry, px, size, alpha, color)
    const arc = (cx: number, cy: number, a0: number) => {
      const n = Math.max(3, Math.round((rPx * 1.57) / px))
      for (let i = 0; i <= n; i++) {
        const a = a0 + (i / n) * (Math.PI / 2)
        this.dot(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, size, alpha, color)
      }
    }
    arc(x + w - rx, y + h - ry, 0)
    arc(x + rx, y + h - ry, Math.PI / 2)
    arc(x + rx, y + ry, Math.PI)
    arc(x + w - rx, y + ry, Math.PI * 1.5)
  }

  fill(x: number, y: number, w: number, h: number, px: number, size: number, alpha: number, color = 0, group?: number) {
    const k = px / Math.sqrt(this.density)
    const cols = Math.max(1, Math.round((w * REF_W) / k))
    const rows = Math.max(1, Math.round((h * REF_H) / k))
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++)
        this.dot(x + (w * c) / cols, y + (h * r) / rows, size * (0.85 + this.rand() * 0.3), alpha * (0.7 + this.rand() * 0.3), color, group)
  }

  circle(cx: number, cy: number, rPx: number, px: number, size: number, alpha: number, color = 0) {
    const n = Math.max(8, Math.round((2 * Math.PI * rPx) / px))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      this.dot(cx + (Math.cos(a) * rPx) / REF_W, cy + (Math.sin(a) * rPx) / REF_H, size, alpha, color)
    }
  }

  /** A line of fake text: words of random length separated by gaps. */
  text(x: number, y: number, w: number, px: number, size: number, alpha: number, color = 0) {
    let cx = x
    while (cx < x + w) {
      const word = (18 + this.rand() * 46) / REF_W
      const end = Math.min(x + w, cx + word)
      this.line(cx, y, end, y, px, size, alpha, color)
      cx = end + 9 / REF_W
    }
  }
}

function drawPipeline(p: TilePen) {
  // Hiring pipeline: four stages, fewer candidates in each, the last one hired.
  const counts = [4, 3, 2, 1]
  counts.forEach((n, c) => {
    const x = 0.07 + c * 0.225
    const w = 0.18
    p.line(x, 0.12, x + w * 0.55, 0.12, 3, 1.6, 0.75)
    p.line(x, 0.155, x + w, 0.155, 4, 1.1, 0.25)
    for (let i = 0; i < n; i++) {
      const y = 0.21 + i * 0.18
      const accent = c === 3 ? 1 : 0
      p.rrect(x, y, w, 0.145, 10, 3, 1.4, accent ? 0.95 : 0.6, accent)
      p.circle(x + 0.035, y + 0.045, 9, 3, 1.3, 0.75, accent)
      p.line(x + 0.068, y + 0.04, x + w - 0.03, y + 0.04, 3, 1.2, 0.55)
      p.line(x + 0.068, y + 0.075, x + w - 0.07, y + 0.075, 3, 1.1, 0.32)
      p.line(x + 0.02, y + 0.112, x + w * 0.45, y + 0.112, 3, 1.1, 0.25)
      if (accent) p.fill(x + 0.01, y + 0.012, w - 0.02, 0.12, 7, 1.2, 0.16, 1)
    }
    if (c < 3) {
      // A chevron between stages.
      const ax = x + w + 0.016
      p.line(ax, 0.265, ax + 0.012, 0.285, 2.5, 1.3, 0.7, 1)
      p.line(ax + 0.012, 0.285, ax, 0.305, 2.5, 1.3, 0.7, 1)
    }
  })
}

function drawDocument(p: TilePen, rand: () => number) {
  // A PDF page with highlighted passages and notes in the margin.
  const x0 = 0.2
  const w = 0.56
  p.rect(x0, 0.06, w, 0.9, 3, 1.4, 0.7)
  p.line(x0 + 0.06, 0.13, x0 + 0.32, 0.13, 2.5, 2, 0.9)
  p.line(x0 + 0.06, 0.145, x0 + 0.32, 0.145, 2.5, 2, 0.9)
  const highlights = new Map([
    [2, [0.0, 0.7]],
    [3, [0.0, 0.42]],
    [7, [0.25, 0.85]],
    [11, [0.0, 0.55]],
  ])
  for (let i = 0; i < 13; i++) {
    const y = 0.22 + i * 0.054
    const lw = i === 5 || i === 12 ? 0.22 + rand() * 0.1 : 0.4 + rand() * 0.04
    const lx = x0 + 0.06
    const hl = highlights.get(i)
    if (hl) {
      p.fill(lx + lw * hl[0], y - 0.016, lw * (hl[1] - hl[0]), 0.032, 4.5, 1.3, 0.32, 1)
      // A thin connector to a note in the margin.
      const ny = y
      p.line(x0 + w + 0.01, ny, x0 + w + 0.04, ny, 3, 1.1, 0.6, 1)
      p.line(x0 + w + 0.05, ny - 0.008, x0 + w + 0.05 + 0.09 + rand() * 0.06, ny - 0.008, 3, 1.1, 0.55)
      p.line(x0 + w + 0.05, ny + 0.012, x0 + w + 0.05 + 0.06, ny + 0.012, 3, 1.0, 0.35)
    }
    p.text(lx, y, lw, 2.6, 1.15, hl ? 0.9 : 0.55)
  }
}

function drawLedger(p: TilePen) {
  // Payments table: each row is a payer, an amount and a verdict.
  const rows = 6
  p.line(0.07, 0.12, 0.2, 0.12, 3, 1.3, 0.5)
  p.line(0.56, 0.12, 0.68, 0.12, 3, 1.3, 0.5)
  p.line(0.8, 0.12, 0.9, 0.12, 3, 1.3, 0.5)
  p.line(0.06, 0.17, 0.94, 0.17, 3.5, 1.1, 0.3)
  const names = [0.24, 0.19, 0.27, 0.16, 0.22, 0.2]
  const amounts = [0.1, 0.08, 0.11, 0.08, 0.1, 0.09]
  for (let i = 0; i < rows; i++) {
    const y = 0.25 + i * 0.12
    p.rrect(0.07, y - 0.03, 0.045, 0.06, 4, 2.5, 1.2, 0.6)
    p.line(0.15, y - 0.008, 0.15 + names[i], y - 0.008, 3, 1.3, 0.7)
    p.line(0.15, y + 0.018, 0.15 + names[i] * 0.6, y + 0.018, 3, 1.1, 0.3)
    p.line(0.7 - amounts[i], y, 0.7, y, 2.2, 1.5, 0.85)
    const cx = 0.86
    if (i === 3) {
      // Rejected: the same screenshot was sent twice.
      p.circle(cx, y, 11, 3, 1.3, 0.55)
      p.line(cx - 0.009, y - 0.014, cx + 0.009, y + 0.014, 2, 1.3, 0.7)
      p.line(cx + 0.009, y - 0.014, cx - 0.009, y + 0.014, 2, 1.3, 0.7)
    } else {
      p.circle(cx, y, 11, 2.6, 1.4, 0.9, 1)
      p.line(cx - 0.011, y + 0.001, cx - 0.003, y + 0.014, 2, 1.4, 0.95, 1)
      p.line(cx - 0.003, y + 0.014, cx + 0.012, y - 0.014, 2, 1.4, 0.95, 1)
    }
    if (i < rows - 1) p.line(0.06, y + 0.06, 0.94, y + 0.06, 5, 1.0, 0.14)
  }
}

function drawTriage(p: TilePen, rand: () => number) {
  // Complaints arrive as a cloud, duplicates merge, and they leave ranked.
  const cloud: [number, number][] = []
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand())
    cloud.push([0.2 + Math.cos(a) * r * 0.15, 0.5 + Math.sin(a) * r * 0.36])
  }
  for (const [x, y] of cloud) {
    for (let k = 0; k < 7; k++) p.dot(x + (rand() - 0.5) * 0.012, y + (rand() - 0.5) * 0.02, 1.2, 0.7)
  }
  // Duplicates joined by short links.
  for (let i = 0; i < 9; i++) {
    const [ax, ay] = cloud[i * 4]
    const [bx, by] = cloud[i * 4 + 1]
    if (Math.hypot(ax - bx, (ay - by) * 0.6) < 0.12) p.line(ax, ay, bx, by, 3, 1.0, 0.45, 1)
  }
  const bars = [0.36, 0.27, 0.18, 0.1]
  bars.forEach((len, i) => {
    const y = 0.24 + i * 0.17
    const x = 0.56
    // A flow line from the cloud to each bar.
    const n = 40
    for (let k = 0; k <= n; k++) {
      const t = k / n
      const fx = 0.36 + (x - 0.02 - 0.36) * t
      const fy = 0.5 + (y - 0.5) * (t * t * (3 - 2 * t))
      p.dot(fx, fy, 1.1, 0.35 + 0.3 * t, i === 0 ? 1 : 0)
    }
    p.fill(x, y - 0.035, len, 0.07, 4.5, 1.35, i === 0 ? 0.75 : 0.45, i === 0 ? 1 : 0)
    p.line(x - 0.035, y, x - 0.022, y, 2.5, 1.6, 0.8)
  })
}

export function sampleScreen(arts: TileArt[], density: number): PointData {
  const buf = new PointBuffer(11)
  buf.defineExtra('aUV', 2)
  buf.defineExtra('aTile', 3)
  const rand = rng(2026)

  arts.slice(0, 4).forEach((art, i) => {
    const p = new TilePen(buf, rand, i, density)
    // A faint lattice behind every illustration: the screen's pixels.
    p.fill(0.02, 0.03, 0.96, 0.94, 12, 1.0, 0.07, 0, SCREEN_GROUP.lattice)
    p.rect(0, 0, 1, 1, 4, 1.1, 0.5, 0, SCREEN_GROUP.outline)
    if (art === 'pipeline') drawPipeline(p)
    else if (art === 'document') drawDocument(p, rand)
    else if (art === 'ledger') drawLedger(p)
    else drawTriage(p, rand)
  })

  // The rest of the laptop page: header, title, wins strip, tile captions. These points
  // have nowhere to go on the page, so they fade out as the morph starts.
  const chrome = (u: number, v: number, size: number, alpha: number, color = 0, group: number = SCREEN_GROUP.chrome) =>
    buf.push(0, 0, 0, size, alpha, color, group, { aUV: [u, v], aTile: [rand(), rand(), Math.floor(rand() * 4)] })
  const bar = (u0: number, u1: number, v: number, alpha: number, step = 0.003, size = 1.2, color = 0) => {
    for (let u = u0; u <= u1; u += step / Math.sqrt(density)) chrome(u, v + (rand() - 0.5) * 0.002, size, alpha, color)
  }
  bar(0.05, 0.13, 0.055, 0.8, 0.0025, 1.4)
  bar(0.86, 0.95, 0.055, 0.5)
  for (let r = 0; r < 4; r++) bar(0.05, 0.26, 0.13 + r * 0.008, 0.85, 0.0022, 1.5)
  bar(0.05, 0.95, 0.26, 0.25, 0.004)
  bar(0.05, 0.95, 0.38, 0.25, 0.004)
  bar(0.07, 0.2, 0.32, 0.8, 0.003, 1.3, 1)
  bar(0.21, 0.4, 0.32, 0.55)
  bar(0.55, 0.68, 0.32, 0.8, 0.003, 1.3, 1)
  bar(0.69, 0.86, 0.32, 0.55)
  LAPTOP_TILES.forEach((t) => {
    bar(t.u, t.u + t.w * 0.55, t.v + t.h + 0.045, 0.8, 0.0025, 1.3)
    bar(t.u, t.u + t.w * 0.9, t.v + t.h + 0.075, 0.4)
    bar(t.u, t.u + t.w * 0.7, t.v + t.h + 0.095, 0.4)
  })
  // Backlight: the whole screen glows faintly.
  const k = 0.012 / Math.sqrt(density)
  for (let v = 0.01; v < 0.995; v += k)
    for (let u = 0.006; u < 0.995; u += k * 0.63)
      chrome(u + (rand() - 0.5) * k * 0.3, v, 1.0, 0.07, 0, SCREEN_GROUP.backlight)

  return buf.finish()
}
