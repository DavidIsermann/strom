import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  ShapeUtils,
  Vector2,
  type Material,
} from 'three'
import type { Field } from '../lakeField'
import { kind } from '../life/kit'
import { ranges, SECTION } from '../life/ranges'
import { patches } from './sites.json'

const LIFT = 0.032
const palette = [
  [0x888680, kind.slabs],
  [0xab9f87, kind.matt],
  [0xa29a8c, kind.slabs],
  [0x657940, kind.lawn],
]

/** The same NW–SE diagonal and local subdivision as terrainTile. Interpolate
 * inside that triangle, including at the edges of the Dubelohstraße cutting. */
export function groundLevel(field: Field) {
  const {
    grid: { x: west, z: north, step },
  } = field
  const samples = new Map<number, number>()
  function vertex(x: number, z: number) {
    const key = x * 65536 + z
    let y = samples.get(key)
    if (y === undefined) {
      y = field.ground(x, z)
      samples.set(key, y)
    }
    return y
  }
  return (x: number, z: number) => {
    const d = step / field.subdivisions(Math.floor((x - west) / step), Math.floor((z - north) / step))
    const a = west + Math.floor((x - west) / d) * d,
      b = north + Math.floor((z - north) / d) * d
    const u = (x - a) / d,
      v = (z - b) / d
    return (
      vertex(a, b) * (1 - Math.max(u, v)) +
      vertex(a + d, b + d) * Math.min(u, v) +
      (u > v ? vertex(a + d, b) * (u - v) : vertex(a, b + d) * (v - u))
    )
  }
}

export function outline(row: number[]) {
  const points: Vector2[] = []
  for (let i = 0; i < row.length; i += 2) points.push(new Vector2(row[i] / 10, row[i + 1] / 10))
  return points
}

/** Heights for tyres and walks over the draped parking and path polygons. */
export const pavedLevel = (ground: Field['ground']) => (x: number, z: number) => ground(x, z) + LIFT

export function forecourts(root: Group, material: Material, ground: Field['ground']) {
  const level = pavedLevel(ground)
  type Cell = { positions: number[]; colors: number[]; surface: number[]; indices: number[] }
  const cells = new Map<number, Cell>()
  for (const [s, id, ...rings] of patches as [number, number, ...number[][]][]) {
    const key = Math.floor(s / SECTION)
    const cell: Cell = cells.get(key) ?? { positions: [], colors: [], surface: [], indices: [] }
    cells.set(key, cell)
    const [paint, finish] = palette[id]
    const color = new Color(paint)
    const [shell, ...holes] = rings.map(outline)
    const faces = ShapeUtils.triangulateShape(shell, holes)
    const points = [shell, ...holes].flat()
    const heights: number[] = []
    const base = cell.positions.length / 3
    function add(p: Vector2) {
      const h = level(p.x, p.y)
      heights.push(h)
      cell.positions.push(p.x, h, p.y)
      cell.colors.push(color.r, color.g, color.b)
      cell.surface.push(p.x, p.y, finish)
    }
    points.forEach(add)
    const halves = new Map<number, number>()
    // Split the longest edge until the surface follows the ground. Adjacent
    // faces share midpoint vertices, even along the long edges of a car park.
    function triangle(i: number, j: number, k: number): void {
      const a = points[i],
        b = points[j],
        c = points[k]
      const ab = a.distanceToSquared(b),
        bc = b.distanceToSquared(c),
        ca = c.distanceToSquared(a)
      if (bc > ab && bc >= ca) return triangle(j, k, i)
      if (ca > ab) return triangle(k, i, j)
      if (ab > 0.56) {
        const edge = Math.min(i, j) * 1e6 + Math.max(i, j)
        let m = halves.get(edge)
        if (m === undefined) {
          const p = a.clone().lerp(b, 0.5)
          if (ab > 12 || Math.abs(level(p.x, p.y) - (heights[i] + heights[j]) / 2) > 0.015) {
            m = points.length
            halves.set(edge, m)
            points.push(p)
            add(p)
          }
        }
        if (m !== undefined) {
          triangle(i, m, k)
          triangle(m, j, k)
          return
        }
      }
      cell.indices.push(base + i, base + k, base + j)
    }
    for (const [a, b, c] of faces) triangle(a, b, c)
  }
  const meshes = Array.from(cells, ([i, c]) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(c.positions, 3))
    g.setAttribute('surface', new Float32BufferAttribute(c.surface, 3))
    g.setAttribute('color', new Float32BufferAttribute(c.colors, 3))
    g.setIndex(c.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const m = new Mesh(g, material)
    m.name = 'Vorplätze und Parkwege · ' + i
    m.receiveShadow = true
    root.add(m)
    return m
  })
  return (x: number, z: number) => {
    for (const mesh of meshes) {
      const { center, radius } = mesh.geometry.boundingSphere!
      mesh.visible = Math.hypot(center.x - x, center.z - z) < radius + ranges.yards
    }
  }
}
