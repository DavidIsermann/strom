import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three'
import type { Tile } from '../nordstadt/tiles'
import type { clearance } from './clearance'
import blocks from './lite.json'

// A small local survey for installations without the separate data package.
// It shares the main shader, dusk mode and triangle clearance test.
export function lite(allowed: ReturnType<typeof clearance>, ground: (x: number, z: number) => number) {
  const size = 32
  const masks = new Uint8Array(36 * size * size * 4)
  for (let i = 0; i < masks.length; i += 4) {
    const layer = Math.floor(i / (4 * size * size))
    const u = (i / 4) % size,
      v = Math.floor(i / 4 / size) % size
    const glass = layer >= 8 && layer < 35 && u > 8 && u < 23 && u !== 15 && v > 7 && v < 26 && v !== 20
    masks[i] = 204
    masks[i + 3] = glass ? 255 : 0
  }

  const cells = new Map<string, number[][]>()
  for (const block of blocks) {
    const id = Math.floor(block[2] / 2500) + ',' + Math.floor(block[3] / 2500)
    let group = cells.get(id)
    if (!group) cells.set(id, (group = []))
    group.push(block)
  }
  const tiles: Tile[] = []
  for (const group of cells.values()) {
    const positions: number[] = [],
      colors: number[] = [],
      uv: number[] = [],
      faces: number[] = [],
      index: number[] = []
    for (const [height, seed, ...ring] of group) {
      const shape: Vector2[] = []
      for (let j = 0; j < ring.length; j += 2) shape.push(new Vector2(ring[j] / 10, ring[j + 1] / 10))
      const roof = ShapeUtils.triangulateShape(shape, []).flat().reverse()
      const xy = new Float32Array(shape.flatMap((p) => [p.x, 0, p.y]))
      if (!roof.length || !allowed(xy, new Uint32Array(roof), 0, shape.length, 0, roof.length)) continue
      const base = ground(shape[0].x, shape[0].y)
      const floors = Math.max(1, Math.round(height / 33))
      const wall = new Color([0xcdc0af, 0xe2dbca, 0xd7d3c9, 0xa36b50][seed % 4])
      const offset = positions.length / 3
      for (const p of shape) {
        positions.push(p.x, base + height / 10, p.y)
        colors.push(0.138, 0.102, 0.084)
        uv.push(0, 0, 0, 0)
        faces.push(0, 0, 0, 0)
      }
      index.push(...roof.map((i) => offset + i))
      for (let i = 0; i < shape.length; i++) {
        const a = shape[i],
          b = shape[(i + 1) % shape.length]
        const width = a.distanceTo(b),
          bays = Math.max(1, Math.round(width / 3.3))
        const j = positions.length / 3
        index.push(j, j + 1, j + 2, j, j + 2, j + 3)
        for (const [p, high] of [
          [a, false],
          [b, false],
          [b, true],
          [a, true],
        ] as const) {
          positions.push(p.x, high ? base + height / 10 : Math.min(base, ground(p.x, p.y)) - 2, p.y)
          const light = high ? 1 : 0.58
          colors.push(wall.r * light, wall.g * light, wall.b * light)
          uv.push(p === a ? 0 : bays * 128, high ? floors * 128 : -80, 0, 0)
          faces.push(width > 1.8 ? 8 : 0, seed, floors, bays)
        }
      }
    }
    if (!index.length) continue
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
    geometry.setAttribute('northUV', new BufferAttribute(new Float32Array(uv), 4))
    geometry.setAttribute('northFace', new BufferAttribute(new Float32Array(faces), 4))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    tiles.push({ geometry, counts: [0, index.length, index.length, index.length] })
  }
  return { masks, size, lightSize: 1, sunlight: new Uint8Array([255]), tiles }
}
