import { unpackField } from './decode'
import type { rhine } from './grid'

type FieldRequest = typeof rhine | Uint8Array<ArrayBuffer> | null
export type FieldReply = Awaited<ReturnType<typeof unpackField>> | { error: string }

let input: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>>

// One field per worker: first the grid, then the gzip chunks in order, then null.
self.onmessage = async ({ data }: MessageEvent<FieldRequest>) => {
  if (!data) return input.close()
  if (data instanceof Uint8Array) return input.enqueue(data)
  const packed = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      input = controller
    },
  })
  try {
    const { heights, rgba } = await unpackField(packed, data)
    self.postMessage({ heights, rgba }, { transfer: [heights.buffer, rgba.buffer] })
  } catch (error) {
    // The failed stream no longer accepts chunks that are still on their way.
    self.onmessage = null
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
