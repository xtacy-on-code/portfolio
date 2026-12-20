/**
 * Tracks the cursor (or a finger) in NDC and turns its speed into a 0..1 "stir" strength
 * that rises when it moves and fades when it stops. The scenes push points away from it.
 */
export class PointerTracker {
  readonly state = { x: 0, y: 0, strength: 0, seen: false }
  private target = { x: 0, y: 0 }
  private last = { x: 0, y: 0, t: 0 }
  private energy = 0

  constructor() {
    const onMove = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth) * 2 - 1
      const y = -((e.clientY / window.innerHeight) * 2 - 1)
      const t = e.timeStamp / 1000
      const dt = Math.max(1 / 240, t - this.last.t)
      const speed = Math.hypot((x - this.last.x) * window.innerWidth, (y - this.last.y) * window.innerHeight) / 2 / dt
      if (this.last.t > 0) this.energy = Math.min(1, this.energy + Math.min(speed / 2400, 0.35))
      this.last = { x, y, t }
      this.state.seen = true
      this.target.x = x
      this.target.y = y
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onMove, { passive: true })
  }

  update(dt: number) {
    const k = 1 - Math.exp(-dt * 14)
    this.state.x += (this.target.x - this.state.x) * k
    this.state.y += (this.target.y - this.state.y) * k
    this.energy *= Math.exp(-dt * 1.6)
    this.state.strength = this.energy
  }
}
