import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { decodeField, loadField } from './field'
import { rhine } from './grid'

const side = 64
const grid = { ...rhine, stride: side, vertices: side ** 2, textureWidth: side, textureHeight: side }
let seed = 1
// Noise that gzip cannot shrink to a single chunk.
const planes = Uint8Array.from({ length: 4 + 6 * side ** 2 }, () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0
  return seed >>> 26
})
planes.set(new TextEncoder().encode('RHE1'))
const packed = new Uint8Array(gzipSync(planes))

// Run the real worker module behind a MessageChannel. Its ports clone and
// transfer like a dedicated worker, including detached source buffers.
const workers: ChannelWorker[] = []

class ChannelWorker {
  channel = new MessageChannel()
  posted: unknown[] = []
  onmessage?: (event: MessageEvent) => void
  onerror?: (event: { message: string }) => void
  terminate = vi.fn(() => this.channel.port1.close())
  constructor() {
    workers.push(this)
    this.channel.port1.onmessage = (event) => this.onmessage?.(event)
    vi.stubGlobal('self', this.channel.port2)
    vi.resetModules()
    void import('./field.worker')
  }
  postMessage(message: unknown, transfer: Transferable[] = []) {
    this.posted.push(message)
    this.channel.port1.postMessage(message, transfer)
  }
}

/** Serve chunks on demand. Without `end`, the download stays open. */
function serve(chunks: Uint8Array<ArrayBuffer>[], end = true) {
  const cancelled = vi.fn()
  vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(out) {
        for (const chunk of chunks) out.enqueue(chunk)
        if (end) out.close()
        else signal?.addEventListener('abort', () => out.error(signal.reason))
      },
      cancel: cancelled,
    })
    return new Response(body)
  })
  return cancelled
}

function split(bytes: Uint8Array, size: number) {
  return Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) =>
    Uint8Array.from(bytes.subarray(i * size, (i + 1) * size)),
  )
}

beforeEach(() => {
  workers.length = 0
  vi.stubGlobal('Worker', ChannelWorker)
})
afterEach(() => vi.unstubAllGlobals())

it('returns the same bytes as the decoder and transfers every compressed chunk', async () => {
  const chunks = split(packed, 997)
  serve(chunks)
  const field = await loadField(grid)
  expect(field).toEqual(decodeField(planes, grid))
  expect(field.heights.byteLength).toBe(field.heights.buffer.byteLength)
  expect(field.rgba.byteLength).toBe(field.rgba.buffer.byteLength)
  expect(chunks.length).toBeGreaterThan(5)
  expect(chunks.every((chunk) => chunk.buffer.byteLength === 0)).toBe(true)
  expect(workers).toHaveLength(1)
  expect(workers[0].terminate).toHaveBeenCalledOnce()
})

it('decodes on the page to the same bytes when workers are missing', async () => {
  vi.stubGlobal('Worker', undefined)
  serve(split(packed, 997))
  expect(await loadField(grid)).toEqual(decodeField(planes, grid))
  expect(workers).toHaveLength(0)
})

it('keeps the original terrain if browser policy prevents worker construction', async () => {
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new DOMException('Worker blocked', 'SecurityError')
      }
    },
  )
  const cancelled = serve(split(packed, 1531))
  expect(await loadField(grid)).toEqual(decodeField(planes, grid))
  expect(cancelled).not.toHaveBeenCalled()
})

it('skips creating the worker if a route change wins the race with response headers', async () => {
  const controller = new AbortController()
  serve([packed.slice()])
  const pending = loadField(grid, controller.signal)
  controller.abort()
  await expect(pending).rejects.toBe(controller.signal.reason)
  expect(workers).toHaveLength(0)
})

it('starts no worker before the response and none for a missing file', async () => {
  let respond!: (response: Response) => void
  vi.stubGlobal('fetch', () => new Promise((resolve) => (respond = resolve)))
  const pending = loadField(grid)
  expect(workers).toHaveLength(0)
  respond(new Response(null, { status: 404 }))
  await expect(pending).rejects.toThrow('Missing local terrain')
  expect(workers).toHaveLength(0)
})

it('ends the worker when the route changes during the download', async () => {
  const controller = new AbortController()
  serve(split(packed, 997).slice(0, 2), false)
  const pending = loadField(grid, controller.signal)
  await vi.waitFor(() => expect(workers[0]?.posted).toHaveLength(3))
  controller.abort()
  await expect(pending).rejects.toBe(controller.signal.reason)
  expect(workers[0].terminate).toHaveBeenCalledOnce()
})

it('ends the worker when the route changes after the download', async () => {
  vi.stubGlobal(
    'Worker',
    class extends ChannelWorker {
      postMessage(message: unknown) {
        this.posted.push(message) // never answers
      }
    },
  )
  const controller = new AbortController()
  const remove = vi.spyOn(controller.signal, 'removeEventListener')
  serve([packed.slice()])
  const pending = loadField(grid, controller.signal)
  await vi.waitFor(() => expect(workers[0]?.posted.at(-1)).toBe(null))
  controller.abort()
  await expect(pending).rejects.toBe(controller.signal.reason)
  expect(workers[0].terminate).toHaveBeenCalledOnce()
  expect(remove).toHaveBeenCalledOnce()
})

it('reports damaged data from the worker and stops the rest of the download', async () => {
  const wrongMagic = planes.slice()
  wrongMagic[0]++
  const cancelled = serve([new Uint8Array(gzipSync(wrongMagic))], false)
  await expect(loadField(grid, new AbortController().signal)).rejects.toThrow('Invalid Rhine')
  expect(cancelled).toHaveBeenCalledOnce()
  expect(workers[0].terminate).toHaveBeenCalledOnce()

  // Incomplete planes, incomplete gzip and no gzip at all.
  for (const bytes of [
    new Uint8Array(gzipSync(planes.subarray(0, -1))),
    packed.slice(0, -20),
    planes.slice(),
  ]) {
    serve(split(bytes, 997))
    await expect(loadField(grid)).rejects.toThrow()
    expect(workers.at(-1)!.terminate).toHaveBeenCalledOnce()
  }
})

it('rejects when the connection breaks or the worker cannot start', async () => {
  vi.stubGlobal('fetch', async () => {
    const chunks = [packed.slice(0, 500)]
    return new Response(
      new ReadableStream({
        pull(out) {
          const chunk = chunks.pop()
          if (chunk) out.enqueue(chunk)
          else out.error(new TypeError('network error'))
        },
      }),
    )
  })
  await expect(loadField(grid)).rejects.toThrow('network error')
  expect(workers[0].terminate).toHaveBeenCalledOnce()

  serve([packed.slice(0, 500)], false)
  const pending = loadField(grid, new AbortController().signal)
  await vi.waitFor(() => expect(workers[1]?.posted).toHaveLength(2))
  workers[1].onerror?.({ message: '' })
  await expect(pending).rejects.toThrow('failed to start')
  expect(workers[1].terminate).toHaveBeenCalledOnce()
})
