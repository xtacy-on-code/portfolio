import { stops } from '../content/site'
import { formatScale } from './ruler'

/** The instrument readout in the bottom-left corner: current scale and the nearest stop. */
export function setupReadout() {
  const value = document.querySelector<HTMLElement>('[data-readout-value]')
  const name = document.querySelector<HTMLElement>('[data-readout-name]')
  let lastValue = ''
  let lastName = ''
  return {
    update(z: number) {
      const v = formatScale(z)
      if (value && v !== lastValue) value.textContent = lastValue = v
      let best: (typeof stops)[number] = stops[0]
      for (const s of stops) if (Math.abs(s.z - z) < Math.abs(best.z - z)) best = s
      const n = best.label
      if (name && n !== lastName) name.textContent = lastName = n
    },
  }
}
