import { prepare, type Point } from './refine'

// Run once per course. Each band has two backing buffers shared by all
// its tiles. Transfer ownership without copying the complete height field.
self.onmessage = async ({ data }: MessageEvent<Point[]>) => {
  try {
    const field = await prepare(data, new AbortController().signal)
    const buffers = new Set<ArrayBuffer>()
    for (const tile of field.tiles) {
      buffers.add(tile.heights.buffer as ArrayBuffer)
      buffers.add(tile.radii.buffer as ArrayBuffer)
    }
    self.postMessage({ field }, { transfer: [...buffers] })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
