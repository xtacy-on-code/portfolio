// Screenshots for review: node scripts/shot.mjs <baseUrl> <outDir> <spec...>
// A spec is "name@WIDTHxHEIGHT?query", "name@WIDTHxHEIGHT#scrollY" or "name@WIDTHxHEIGHT~z" (scroll to a zoom level).
// Uses the system Chrome with SwiftShader, so WebGL works without a GPU (slowly).
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const [base, out, ...specs] = process.argv.slice(2)
mkdirSync(out, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'],
})

for (const spec of specs) {
  const m = spec.match(/^([\w-]+)@(\d+)x(\d+)(?:\?([^#~]*))?(?:#(\d+))?(?:~(-?[\d.]+))?$/)
  if (!m) throw new Error(`bad spec ${spec}`)
  const [, name, w, h, query = '', scroll, zoom] = m
  const page = await browser.newPage()
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warn') console.log(`[${name}] ${msg.type()}: ${msg.text()}`)
  })
  page.on('pageerror', (err) => console.log(`[${name}] pageerror: ${err.message}`))
  await page.setViewport({ width: Number(w), height: Number(h), deviceScaleFactor: 1, isMobile: Number(w) < 600, hasTouch: Number(w) < 600 })
  await page.goto(`${base}/?${query}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  if (scroll) {
    await page.evaluate((y) => window.scrollTo(0, Number(y)), scroll)
  }
  if (zoom) {
    await page.waitForFunction(() => window.__orbit, { timeout: 30000 })
    await page.evaluate((z) => window.__orbit.scrollToZ(Number(z)), zoom)
  }
  await page.waitForFunction(() => document.querySelector('[data-stage]')?.classList.contains('is-ready') || document.documentElement.classList.contains('no-webgl'), { timeout: 30000 }).catch(() => console.log(`[${name}] stage not ready`))
  await new Promise((r) => setTimeout(r, Number(process.env.WAIT ?? 3500)))
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 })
  console.log(`saved ${out}/${name}.jpg`)
  await page.close()
}
await browser.close()
