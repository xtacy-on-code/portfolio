import { Sound } from '../audio/sound'

/** The sound button in the header. Sound is always off until the visitor turns it on. */
export function setupSound() {
  const sound = new Sound()
  const button = document.querySelector<HTMLButtonElement>('[data-sound]')
  const label = button?.querySelector<HTMLElement>('.sound-label')
  button?.addEventListener('click', async () => {
    try {
      if (sound.enabled) sound.disable()
      else await sound.enable()
    } catch {
      // Audio can be refused (for example inside a sandboxed frame); stay silent.
    }
    button.setAttribute('aria-pressed', String(sound.enabled))
    if (label) label.textContent = sound.enabled ? 'Sound on' : 'Sound'
  })
  return {
    update: (z: number, zVel: number) => sound.update(z, zVel),
    tick: (strength?: number) => sound.tick(strength),
  }
}
