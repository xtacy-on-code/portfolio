import type { PointData } from '../points-material'
import { PointBuffer } from './point-buffer'
import { gauss, rng } from './random'

/**
 * Builds the Earth as points from two small images (see scripts/build_earth_data.py):
 *   earth.png  whole globe, red = night lights, green = land
 *   india.png  the India window (lon 60-100 E, lat 0-40 N) in more detail
 *
 * Groups (the shader fades each one in or out with the zoom):
 *   0  land, an even Fibonacci lattice kept only where the land mask is set
 *   1  night lights, placed by importance sampling (brighter pixels get more points)
 *   2  India land, a finer lattice that appears as the camera gets close
 *   3  atmosphere, a thin shell only visible near the rim
 *   4  India lights, finer
 *   5  a made-up cluster of lights around the dot (no real town is drawn)
 */

export interface RasterChannel {
  width: number
  height: number
  /** RGBA bytes, as from getImageData. */
  data: Uint8ClampedArray
}

export interface EarthInput {
  earth: RasterChannel
  india: RasterChannel
  /** 0.35 .. 1, scales every point count. */
  density: number
  dot: { lat: number; lon: number }
}

export const INDIA_WINDOW = { lon0: 60, lon1: 100, lat0: 0, lat1: 40 }
export const INDIA_CENTRE = { lat: 22, lon: 80 }

const DEG = Math.PI / 180

export function latLonToXYZ(lat: number, lon: number, r = 1): [number, number, number] {
  const la = lat * DEG
  const lo = lon * DEG
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)]
}

function angularDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const a = latLonToXYZ(lat1, lon1)
  const b = latLonToXYZ(lat2, lon2)
  return Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / DEG
}

/** Bilinear sample of one channel (0 = red, 1 = green) at fractional pixel coords. */
function sample(img: RasterChannel, channel: number, x: number, y: number) {
  const { width: w, height: h, data } = img
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(y)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const fx = x - x0
  const fy = y - y0
  const v = (xx: number, yy: number) => data[(yy * w + xx) * 4 + channel]
  return (
    (v(x0, y0) * (1 - fx) + v(x1, y0) * fx) * (1 - fy) + (v(x0, y1) * (1 - fx) + v(x1, y1) * fx) * fy
  ) / 255
}

const globePx = (img: RasterChannel, lat: number, lon: number) => ({
  x: ((lon + 180) / 360) * img.width - 0.5,
  y: ((90 - lat) / 180) * img.height - 0.5,
})

const indiaPx = (img: RasterChannel, lat: number, lon: number) => ({
  x: ((lon - INDIA_WINDOW.lon0) / (INDIA_WINDOW.lon1 - INDIA_WINDOW.lon0)) * img.width - 0.5,
  y: ((INDIA_WINDOW.lat1 - lat) / (INDIA_WINDOW.lat1 - INDIA_WINDOW.lat0)) * img.height - 0.5,
})

/** Cumulative weights over an image channel, for picking pixels in proportion to brightness. */
function buildCdf(img: RasterChannel, weight: (x: number, y: number, v: number) => number) {
  const n = img.width * img.height
  const cdf = new Float64Array(n)
  let total = 0
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = y * img.width + x
      const v = img.data[i * 4] / 255
      total += v > 0 ? weight(x, y, v) : 0
      cdf[i] = total
    }
  }
  return { cdf, total }
}

function pick(cdf: Float64Array, target: number) {
  let lo = 0
  let hi = cdf.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cdf[mid] < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function sampleEarth(input: EarthInput): PointData {
  const { earth, india, density, dot } = input
  const rand = rng(7)
  const buf = new PointBuffer(11)

  // 0 - Land: a Fibonacci lattice gives an even spacing with no clumps or seams.
  const lattice = Math.round(150000 * density)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < lattice; i++) {
    const y = 1 - (2 * (i + 0.5)) / lattice
    const r = Math.sqrt(1 - y * y)
    const th = i * golden
    const lat = Math.asin(y) / DEG
    const lon = (((Math.atan2(Math.cos(th) * r, Math.sin(th) * r) / DEG + 540) % 360) - 180)
    const p = globePx(earth, lat, lon)
    if (sample(earth, 1, p.x, p.y) < 0.5) continue
    const [x, yy, z] = latLonToXYZ(lat + (rand() - 0.5) * 0.25, lon + (rand() - 0.5) * 0.25)
    buf.push(x, yy, z, 1.25 + rand() * 0.35, 0.26 + rand() * 0.16, 0, 0)
  }

  // 1 - Night lights, weighted by brightness and by cos(latitude) (pixels shrink toward the poles).
  {
    const { cdf, total } = buildCdf(earth, (_x, y, v) => v * Math.cos((90 - ((y + 0.5) / earth.height) * 180) * DEG))
    const n = Math.round(30000 * density)
    for (let i = 0; i < n; i++) {
      const idx = pick(cdf, rand() * total)
      const px = (idx % earth.width) + rand()
      const py = Math.floor(idx / earth.width) + rand()
      const lat = 90 - (py / earth.height) * 180
      const lon = (px / earth.width) * 360 - 180
      const v = earth.data[idx * 4] / 255
      const nearIndia = 1 - smooth(16, 30, angularDistance(lat, lon, INDIA_CENTRE.lat, INDIA_CENTRE.lon))
      const [x, y, z] = latLonToXYZ(lat, lon, 1.0004)
      buf.push(x, y, z, 1.05 + v * v * 1.7, 0.3 + v * 0.6, nearIndia, 1)
    }
  }

  // 2 - India land: a stratified grid over the window, kept where the detailed mask is land.
  {
    const cells = Math.round(300 * Math.sqrt(density))
    const { lon0, lon1, lat0, lat1 } = INDIA_WINDOW
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const lon = lon0 + ((i + rand()) / cells) * (lon1 - lon0)
        const lat = lat0 + ((j + rand()) / cells) * (lat1 - lat0)
        const edge = 1 - smooth(13, 19, angularDistance(lat, lon, INDIA_CENTRE.lat, INDIA_CENTRE.lon))
        if (edge <= 0.01) continue
        const p = indiaPx(india, lat, lon)
        if (sample(india, 1, p.x, p.y) < 0.5) continue
        const [x, y, z] = latLonToXYZ(lat, lon, 1.0001)
        buf.push(x, y, z, 1.1 + rand() * 0.3, (0.2 + rand() * 0.12) * edge, 0, 2)
      }
    }
  }

  // 3 - Atmosphere: a shell just above the surface; the shader shows it only at the rim.
  {
    const n = Math.round(9000 * density)
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n
      const r = Math.sqrt(1 - y * y)
      const th = i * golden
      const s = 1.012 + rand() * 0.01
      buf.push(Math.cos(th) * r * s, y * s, Math.sin(th) * r * s, 1.3, 0.22 + rand() * 0.1, 0, 3)
    }
  }

  // 4 - India lights, from the detailed window.
  {
    const { lon0, lon1, lat0, lat1 } = INDIA_WINDOW
    const { cdf, total } = buildCdf(india, (_x, y, v) => v * Math.cos((lat1 - ((y + 0.5) / india.height) * (lat1 - lat0)) * DEG))
    const n = Math.round(42000 * density)
    for (let i = 0; i < n; i++) {
      const idx = pick(cdf, rand() * total)
      const px = (idx % india.width) + rand()
      const py = Math.floor(idx / india.width) + rand()
      const lon = lon0 + (px / india.width) * (lon1 - lon0)
      const lat = lat1 - (py / india.height) * (lat1 - lat0)
      const edge = 1 - smooth(13, 19, angularDistance(lat, lon, INDIA_CENTRE.lat, INDIA_CENTRE.lon))
      if (edge <= 0.01) continue
      const v = india.data[idx * 4] / 255
      const [x, y, z] = latLonToXYZ(lat, lon, 1.0005)
      buf.push(x, y, z, 0.9 + v * v * 1.6, (0.28 + v * 0.62) * edge, 1, 4)
    }
  }

  // 5 - A made-up cluster of lights around the dot: a few soft blobs joined by "roads".
  {
    const n = Math.round(7000 * density)
    const hubs = Array.from({ length: 7 }, () => ({
      lat: dot.lat + gauss(rand) * 0.35,
      lon: dot.lon + gauss(rand) * 0.4,
      spread: 0.03 + rand() * 0.08,
    }))
    hubs[0] = { lat: dot.lat, lon: dot.lon, spread: 0.06 }
    for (let i = 0; i < n; i++) {
      let lat: number
      let lon: number
      if (rand() < 0.62) {
        const h = hubs[Math.floor(rand() * hubs.length)]
        lat = h.lat + gauss(rand) * h.spread
        lon = h.lon + gauss(rand) * h.spread
      } else {
        const a = hubs[Math.floor(rand() * hubs.length)]
        const b = hubs[Math.floor(rand() * hubs.length)]
        const t = rand()
        lat = a.lat + (b.lat - a.lat) * t + gauss(rand) * 0.006
        lon = a.lon + (b.lon - a.lon) * t + gauss(rand) * 0.006
      }
      const v = rand()
      const [x, y, z] = latLonToXYZ(lat, lon, 1.00052)
      buf.push(x, y, z, 0.9 + v * 1.3, 0.25 + v * 0.55, 1, 5)
    }
  }

  return buf.finish(true)
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
