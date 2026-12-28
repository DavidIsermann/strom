import { afterEach, expect, it, vi } from 'vitest'
import { decodeField, loadField } from './field'
import { rhine } from './grid'
import { heightPlanes } from './heightPlanes'

const grid = { ...rhine, stride: 3, vertices: 6, textureWidth: 2, textureHeight: 1 }
const packet = Uint8Array.of(
  ...new TextEncoder().encode('RHE1'),
  ...[2, 1, 4, 255, 0, 3], // low bytes
  ...[1, 0, 0, 1, 2, 0], // high bytes
  ...[0, 63, 16, 15, 32, 31, 48, 47], // RGBA planes
)

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('decodes row deltas and six-bit channels across arbitrary chunk boundaries without buffering the body', async () => {
  // Fragment the decompressor output even inside the magic and the byte planes.
  vi.stubGlobal(
    'DecompressionStream',
    class extends TransformStream<Uint8Array, Uint8Array> {
      constructor() {
        super({
          transform(bytes, out) {
            for (const byte of bytes) out.enqueue(Uint8Array.of(byte))
          },
        })
      }
    },
  )
  vi.stubGlobal('fetch', async () => new Response(packet))
  const buffer = vi.spyOn(Response.prototype, 'arrayBuffer')
  const field = await loadField(grid)
  expect(buffer).not.toHaveBeenCalled()
  expect([...field.heights]).toEqual([129, 128, 130, -256, 0, -2])
  expect([...field.rgba]).toEqual([0, 65, 130, 195, 255, 60, 125, 190])
  expect(decodeField(packet, grid)).toEqual(field)
  expect(field.heights.buffer).not.toBe(field.rgba.buffer)
})

it('rejects invalid headers, trailing bytes and truncated planes', () => {
  const wrongMagic = packet.slice()
  wrongMagic[3]++
  for (const bytes of [
    wrongMagic,
    packet.slice(0, 3),
    packet.slice(0, -1),
    Uint8Array.of(...packet, 0),
  ]) {
    expect(() => decodeField(bytes, grid)).toThrow('Invalid Rhine')
  }
})

it('resumes inside a run and resets the predictor across variable tile sizes', () => {
  const runs = [3, 1, 4]
  const planes = Uint8Array.of(2, 1, 4, 255, 0, 3, 1, 2, 1, 0, 0, 255, 2, 0, 0, 0)
  for (let split = 0; split <= planes.length; split++) {
    const field = heightPlanes(8, (index) => runs[index])
    field.write(planes.subarray(0, split))
    field.write(planes.subarray(split))
    expect([...field.heights]).toEqual([129, 128, 130, -32768, 256, 254, 253, 254])
  }
})

it('rejects a run that cannot advance the height decoder', () => {
  const field = heightPlanes(1, () => 0)
  expect(() => field.write(Uint8Array.of(0, 0))).toThrow('Invalid terrain height run')
})
