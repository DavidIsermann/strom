import { unpackField } from './decode'
import type { FieldReply } from './field.worker'
import { rhine } from './grid'

export { decodeField } from './decode'

type Field = Awaited<ReturnType<typeof unpackField>>

// The page owns the request and hands each compressed chunk over without a
// copy. Only the two finished buffers come back, again by transfer.
async function unpackInWorker(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  grid: typeof rhine,
  signal?: AbortSignal,
) {
  let worker: Worker
  try {
    worker = new Worker(new URL('./field.worker.ts', import.meta.url), { type: 'module' })
  } catch (error) {
    // No bytes have left this thread yet. Restricted web views can still use
    // the local height field without requesting it a second time.
    if (error instanceof DOMException && error.name === 'SecurityError') return unpackField(body, grid)
    throw error
  }
  const reader = body.getReader()
  let cancel = () => {}
  async function feed() {
    worker.postMessage(grid)
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      worker.postMessage(value, [value.buffer])
    }
    worker.postMessage(null)
  }
  try {
    return await new Promise<Field>((resolve, reject) => {
      cancel = () => reject(signal?.reason)
      signal?.addEventListener('abort', cancel, { once: true })
      worker.onmessage = ({ data }: MessageEvent<FieldReply>) => {
        if ('error' in data) reject(new Error(data.error))
        else resolve(data)
      }
      worker.onerror = (event) => reject(new Error(event.message || 'Terrain worker failed to start'))
      worker.onmessageerror = () => reject(new Error('Invalid terrain worker response'))
      feed().catch(reject)
    })
  } finally {
    signal?.removeEventListener('abort', cancel)
    worker.terminate()
    // Stops the download after a decoding error. An aborted body rejects here.
    reader.cancel().catch(() => {})
  }
}

export async function loadField(grid = rhine, signal?: AbortSignal) {
  const response = await fetch('/terrain/' + grid.file, { signal })
  signal?.throwIfAborted()
  if (!response.ok || !response.body) {
    throw new Error('Missing local terrain cache /terrain/' + grid.file)
  }
  if (typeof Worker === 'undefined') return unpackField(response.body, grid)
  return unpackInWorker(response.body, grid, signal)
}

/** Barycentric interpolation on the same alternating diagonals as the finest LOD. */
export function groundSampler(heights: Int16Array, grid = rhine) {
  const { X, Z, W, H, stride } = grid
  return (x: number, z: number) => {
    const u = x - X
    const v = z - Z
    if (u < 0 || u > W || v < 0 || v > H) return 0
    const i = Math.min(Math.floor(u), W - 1)
    const j = Math.min(Math.floor(v), H - 1)
    const p = i + stride * j
    const a = heights[p], b = heights[p + 1]
    const c = heights[p + stride], d = heights[p + stride + 1]
    const s = u - i, t = v - j
    if ((i ^ j) & 1) {
      return (s + t <= 1
        ? a + s * (b - a) + t * (c - a)
        : d + (1 - s) * (c - d) + (1 - t) * (b - d)) * .01
    }
    return (s >= t
      ? a + s * (b - a) + t * (d - b)
      : a + s * (d - c) + t * (c - a)) * .01
  }
}
