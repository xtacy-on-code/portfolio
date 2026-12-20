/**
 * All sound is made in code with the Web Audio API: no audio files.
 *
 * Only one sound: a soft click when the ruler snaps to a stop, like a dial clicking into
 * a detent. It is a very short burst of noise through a band-pass filter (the "click"),
 * with a quiet low sine under it (the "body"). No background sound at all.
 */
export class Sound {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private noise!: AudioBuffer
  private on = false
  private lastTick = 0

  get enabled() {
    return this.on
  }

  /** Must be called from a click or key handler (browsers only allow audio after a gesture). */
  async enable() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.8
      this.master.connect(this.ctx.destination)
      this.noise = this.makeNoise(0.03)
    }
    await this.ctx.resume()
    this.on = true
    this.tick(0.7) // a confirming click so the visitor hears what "on" means
  }

  disable() {
    this.on = false
    const ctx = this.ctx
    if (ctx) window.setTimeout(() => !this.on && ctx.suspend(), 200)
  }

  private makeNoise(seconds: number) {
    const ctx = this.ctx!
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }

  tick(strength = 1) {
    if (!this.ctx || !this.on) return
    const ctx = this.ctx
    const now = ctx.currentTime
    if (now - this.lastTick < 0.08) return
    this.lastTick = now

    // Click: band-passed noise, gone in about 20 ms.
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2600
    band.Q.value = 1.4
    const clickGain = ctx.createGain()
    clickGain.gain.setValueAtTime(0.22 * strength, now)
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02)
    src.connect(band).connect(clickGain).connect(this.master)
    src.start(now)
    src.stop(now + 0.03)

    // Body: a quiet low sine so it sounds like an object, not static.
    const body = ctx.createOscillator()
    body.type = 'sine'
    body.frequency.setValueAtTime(420, now)
    body.frequency.exponentialRampToValueAtTime(260, now + 0.03)
    const bodyGain = ctx.createGain()
    bodyGain.gain.setValueAtTime(0, now)
    bodyGain.gain.linearRampToValueAtTime(0.08 * strength, now + 0.002)
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)
    body.connect(bodyGain).connect(this.master)
    body.start(now)
    body.stop(now + 0.05)
  }
}
