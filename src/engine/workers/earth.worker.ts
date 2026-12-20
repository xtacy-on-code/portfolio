/// <reference lib="webworker" />
import { sampleEarth, type EarthInput } from '../geometry/earth-sampler'

// Sampling ~150k points takes tens of milliseconds; doing it here keeps scrolling smooth.
self.onmessage = (e: MessageEvent<EarthInput>) => {
  const data = sampleEarth(e.data)
  const transfer: Transferable[] = [data.position.buffer, data.size.buffer, data.alpha.buffer, data.color.buffer, data.seed.buffer, data.group.buffer]
  ;(self as unknown as DedicatedWorkerGlobalScope).postMessage(data, transfer)
}
