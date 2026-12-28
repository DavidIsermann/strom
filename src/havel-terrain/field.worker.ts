import type { Route } from './field'
import { prepare } from './prepare'

self.onmessage = async ({ data }: MessageEvent<Route>) => {
  try {
    const { field, detail } = await prepare(data, new AbortController().signal)
    const transfer = [field.steps, field.offsets, field.heights, field.radii, detail].map(
      (v) => v.buffer as ArrayBuffer,
    )
    for (const margin of field.verge) if (margin) transfer.push(margin.buffer as ArrayBuffer)
    self.postMessage({ field, detail }, { transfer })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
