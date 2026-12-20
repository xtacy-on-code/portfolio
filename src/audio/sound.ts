/**
 * All sound is made in code with the Web Audio API: no audio files.
 *
 * Hum: two slightly detuned sawtooth oscillators and a sine an octave below, through a
 * low-pass filter. Its pitch falls one octave across the whole zoom (110 Hz in orbit,
 * 55 Hz at the bits), so it deepens as you zoom in, and it swells a little with speed.
 *
 * Tick: a 40 ms sine blip with a falling pitch, played when the ruler snaps to a stop and,
 * more softly, when the zoom crosses a power of ten.
 */
export class Sound {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private hum!: GainNode
  private filter!: BiquadFilterNode
  private oscs: OscillatorNode[] = []
  private on = false
  private lastDecade = NaN
  private lastTick = 0

  get enabled() {
    return this.on
  }

  /** Must be called from a click or key handler (browsers only allow audio after a gesture). */
  async enable() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctx()
      this.build()
    }
    await this.ctx.resume()
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0.9, t, 0.25)
    this.on = true
  }

  disable() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0, t, 0.08)
    this.on = false
    const ctx = this.ctx
    window.setTimeout(() => {
      if (!this.on) ctx.suspend()
    }, 500)
  }

  private build() {
    const ctx = this.ctx!
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.destination)

    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.Q.value = 0.8
    this.filter.frequency.value = 500

    this.hum = ctx.createGain()
    this.hum.gain.value = 0.05
    this.filter.connect(this.hum).connect(this.master)

    const make = (type: OscillatorType, gain: number) => {
      const o = ctx.createOscillator()
      o.type = type
      const g = ctx.createGain()
      g.gain.value = gain
      o.connect(g).connect(this.filter)
      o.start()
      this.oscs.push(o)
      return o
    }
    make('sawtooth', 0.32)
    make('sawtooth', 0.32).detune.value = 7
    make('sine', 0.9)
  }

  /** Called every frame. */
  update(z: number, zVel: number) {
    if (!this.ctx || !this.on) return
    const t = this.ctx.currentTime
    const f = 110 * Math.pow(2, (z - 7.5) / 16)
    this.oscs[0].frequency.setTargetAtTime(f, t, 0.08)
    this.oscs[1].frequency.setTargetAtTime(f, t, 0.08)
    this.oscs[2].frequency.setTargetAtTime(f / 2, t, 0.08)
    this.filter.frequency.setTargetAtTime(f * 5 + Math.min(600, Math.abs(zVel) * 120), t, 0.1)
    this.hum.gain.setTargetAtTime(0.045 + 0.07 * Math.min(1, Math.abs(zVel) / 3), t, 0.15)

    const decade = Math.floor(z)
    if (!Number.isNaN(this.lastDecade) && decade !== this.lastDecade) this.tick(0.35)
    this.lastDecade = decade
  }

  tick(strength = 1) {
    if (!this.ctx || !this.on) return
    const now = this.ctx.currentTime
    if (now - this.lastTick < 0.06) return
    this.lastTick = now
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(1900, now)
    o.frequency.exponentialRampToValueAtTime(820, now + 0.04)
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(0.16 * strength, now + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
    o.connect(g).connect(this.master)
    o.start(now)
    o.stop(now + 0.06)
  }
}
