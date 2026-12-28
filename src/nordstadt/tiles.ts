import { BufferAttribute, BufferGeometry } from 'three'
import type { clearance } from './clearance'

export type Tile = { geometry: BufferGeometry; counts: number[] }
/** Contiguous vertices of one building part and the terrain height below it. */
export type Part = { first: number; end: number; ground: number }
export type PartTile = Tile & { parts: Part[] }
const INVALID = 'Invalid NCT1 north city asset'

// The bundle stores positions in 2 cm increments relative to a tile and the
// individual building's plinth. The rest can go to the GPU without conversion.
export function readTiles(
  data: ArrayBuffer,
  ground: (x: number, z: number) => number,
  allowed: ReturnType<typeof clearance>,
) {
  if (data.byteLength < 16) throw new Error(INVALID)
  const [magic, nTiles, size, lightSize] = new Uint32Array(data, 0, 4)
  const layerBytes = 36 * size * size * 4
  let offset = 16 + layerBytes + lightSize * lightSize
  if (
    magic !== 0x3154434e ||
    !nTiles ||
    !size ||
    !lightSize ||
    offset >= data.byteLength ||
    offset % 4
  ) {
    throw new Error(INVALID)
  }
  const masks = new Uint8Array(data, 16, layerBytes)
  const sunlight = new Uint8Array(data, 16 + layerBytes, lightSize * lightSize)
  const tiles: PartTile[] = []
  for (let tile = 0; tile < nTiles; tile++) {
    if (offset + 20 > data.byteLength) throw new Error(INVALID)
    const [x, z, nParts, nVertices, nIndices] = new Int32Array(data, offset, 5)
    offset += 20
    const end = offset + 20 * nParts + 24 * nVertices + 4 * nIndices
    if (nParts <= 0 || nVertices <= 0 || nIndices <= 0 || end > data.byteLength) throw new Error(INVALID)
    const parts = new Uint32Array(data, offset, nParts * 5)
    const anchors = new Int16Array(data, offset, nParts * 10)
    offset += 20 * nParts
    const local = new Int16Array(data, offset, 3 * nVertices)
    const coords = new Int16Array(data, offset + 6 * nVertices, 4 * nVertices)
    const normals = new Int8Array(data, offset + 14 * nVertices, 3 * nVertices)
    const colors = new Uint8Array(data, offset + 17 * nVertices, 3 * nVertices)
    const surfaces = new Uint8Array(data, offset + 20 * nVertices, 4 * nVertices)
    const index = new Uint32Array(data, offset + 24 * nVertices, nIndices)
    offset = end
    const xyz = new Float32Array(3 * nVertices)
    const groups: Uint32Array[][] = [[], [], [], []]
    const placed: Part[] = []
    let vertex = 0,
      used = 0,
      first = 0
    for (let k = 0; k < nParts; k++) {
      const count = parts[5 * k + 1],
        core = parts[5 * k + 2],
        detail = parts[5 * k + 3],
        tier = parts[5 * k + 4]
      const last = first + core + detail
      if (
        !count ||
        !core ||
        core % 3 ||
        detail % 3 ||
        tier > 2 ||
        vertex + count > nVertices ||
        last > nIndices
      ) {
        throw new Error(INVALID)
      }
      for (let j = first; j < last; j++) {
        if (index[j] < vertex || index[j] >= vertex + count) throw new Error(INVALID)
      }
      for (let i = 3 * vertex; i < 3 * (vertex + count); i += 3) {
        xyz[i] = x + local[i] * 0.02
        xyz[i + 2] = z + local[i + 2] * 0.02
      }
      const cx = anchors[10 * k],
        cz = anchors[10 * k + 1]
      if (allowed(xyz, index, vertex, count, first, last, cx, cz)) {
        const y = ground(cx, cz)
        if (!Number.isFinite(y)) throw new Error('Invalid terrain elevation in north city')
        for (let i = 3 * vertex + 1; i < 3 * (vertex + count); i += 3) xyz[i] = y + local[i] * 0.02
        // Compact away reserved sites, including their vertices and bounds.
        if (used < vertex) {
          for (const attribute of [xyz, normals, colors])
            attribute.copyWithin(3 * used, 3 * vertex, 3 * (vertex + count))
          for (const attribute of [coords, surfaces])
            attribute.copyWithin(4 * used, 4 * vertex, 4 * (vertex + count))
          for (let j = first; j < last; j++) index[j] -= vertex - used
        }
        groups[tier].push(index.subarray(first, first + core))
        if (detail) groups[3].push(index.subarray(first + core, last))
        placed.push({ first: used, end: used + count, ground: y })
        used += count
      }
      first = last
      vertex += count
    }
    if (vertex !== nVertices || first !== nIndices) throw new Error(INVALID)
    if (!used) continue
    const counts: number[] = []
    let total = 0
    for (const group of groups) {
      for (const row of group) total += row.length
      counts.push(total)
    }
    const sorted = used < 65536 ? new Uint16Array(total) : new Uint32Array(total)
    let cursor = 0
    for (const group of groups)
      for (const row of group) {
        sorted.set(row, cursor)
        cursor += row.length
      }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(xyz.subarray(0, 3 * used), 3))
    geometry.setAttribute('normal', new BufferAttribute(normals.subarray(0, 3 * used), 3, true))
    geometry.setAttribute('color', new BufferAttribute(colors.subarray(0, 3 * used), 3, true))
    geometry.setAttribute('northUV', new BufferAttribute(coords.subarray(0, 4 * used), 4))
    geometry.setAttribute('northFace', new BufferAttribute(surfaces.subarray(0, 4 * used), 4))
    geometry.setIndex(new BufferAttribute(sorted, 1))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    tiles.push({ geometry, counts, parts: placed })
  }
  if (offset !== data.byteLength) throw new Error(INVALID)
  return { tiles, masks, sunlight, size, lightSize }
}
