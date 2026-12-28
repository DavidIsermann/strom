import * as T from 'three'
import { createTrees, type Plant } from '../trees'
import type { Checkpoint } from '../world/assembly'
import { disposeGroup, Surface } from '../world/geometry'
import { Path, seeded } from '../world/path'
import type { Field } from './field'
import { grain } from './terrain'

type Sites = { buildings: number[][]; streets: number[][]; trees: number[][] }

/** One shared window atlas. The night mask illuminates individual rooms. */
function facade(emission: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  const random = seeded(153)
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  rect(emission ? '#000' : '#f7f5ef', 0, 0, 512, 512)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(i * 128, j * 128)
      const lit = random() > 0.52
      const blind = Math.round(random() ** 3 * 56)
      const curtains = random() > 0.58
      if (!emission) {
        rect('#e6e3dd', 0, 1, 128, 3)
        rect('#d5cfc4', 29, 25, 74, 79)
        rect('#9e9688', 28, 23, 71, 77)
        rect('#eae8db', 30, 26, 67, 73)
        rect('#666056', 33, 28, 61, 68)
      }
      const glass = g.createLinearGradient(0, 29, 0, 97)
      glass.addColorStop(0, emission ? (lit ? '#fcaa65' : '#000') : '#697b8a')
      glass.addColorStop(1, emission ? (lit ? '#ffdc92' : '#000') : '#262d32')
      g.fillStyle = glass
      g.fillRect(35, 30, 57, 65)
      const trim = emission ? '#000' : '#e4dfd1'
      if (curtains) {
        rect('#e5dfcb73', 35, 30, 8, 65)
        rect('#e5dfcb73', 85, 30, 7, 65)
      }
      rect(trim, 62, 29, 3, 68)
      rect(trim, 33, 49, 61, 3)
      rect(emission ? '#000' : '#c3baae', 34, 29, 59, blind)
      if (!emission) {
        for (let y = 31; y < 29 + blind; y += 4) rect('#746e665e', 34, y, 59, 1)
        rect('#978d7e', 26, 99, 75, 4)
        rect('#fffefa', 25, 97, 76, 3)
      }
      g.restore()
    }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}

const paint = [0xe8dcc8, 0xd3c2b1, 0xf5ebda, 0xc0ad95, 0xb8795b, 0xe6d7b8, 0xcdab93, 0xa98c7e, 0xeee7d9]
const tiles = [0x625958, 0x574e4c, 0x97553b, 0xa05132, 0x774838, 0x514f50]
type Point = T.Vector2
type Polygon = { vertices: number[]; colors: number[]; uv: number[] }
const empty = (): Polygon => ({ vertices: [], colors: [], uv: [] })

function vertex(mesh: Polygon, p: Point, y: number, color: T.Color, u: number, v: number) {
  mesh.vertices.push(p.x, y, p.y)
  mesh.colors.push(color.r, color.g, color.b)
  mesh.uv.push(u, v)
}

function mesh(root: T.Group, data: Polygon, material: T.Material, name: string) {
  if (!data.vertices.length) return
  const geometry = new T.BufferGeometry()
  for (const [key, values, n] of [
    ['position', data.vertices, 3],
    ['color', data.colors, 3],
    ['uv', data.uv, 2],
  ] as const)
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, n))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const part = new T.Mesh(geometry, material)
  part.name = name
  part.receiveShadow = part.castShadow = true
  root.add(part)
}

/** A pitched roof over the actual footprint. Cut each roof triangle and
 * the two gables at the ridge, even for L-shaped houses and courtyards. */
function house(
  row: number[],
  ground: Field['ground'],
  walls: Polygon,
  roof: Polygon,
  rand: () => number,
) {
  const [height, kind] = row
  const outline: Point[] = []
  for (let i = 2; i < row.length; i += 2) outline.push(new T.Vector2(row[i] / 10, row[i + 1] / 10))
  const floor = outline.map((p) => ground(p.x, p.y))
  // Keep the windows in complete storeys. A stone plinth takes up
  // the change in ground level instead of exposing half a basement.
  const plinth = Math.max(...floor) + 0.21
  const eaves = plinth + height / 10
  const storeys = Math.max(1, Math.round(height / 32))
  const masonry = new T.Color(0x9b9180)
  const base = Math.min(...floor) - 1.4
  const color = new T.Color(kind === 2 ? 0xd4c0a3 : paint[Math.floor(rand() * paint.length)])
  const slate = new T.Color(kind === 2 ? 0x495855 : tiles[Math.floor(rand() * tiles.length)])
  if (kind === 3) {
    // Schloß Hamborn. Keep the colour draws above stable for the rest of the town.
    color.setHex(0xb9ac98)
    slate.setHex(0x454954)
  } else if (kind === 4 || kind === 5) {
    // The white outbuildings at Schloss Neuhaus have slate and tile roofs.
    color.setHex(0xf7eed9)
    slate.setHex(kind === 4 ? 0x585960 : 0x99432c)
  }
  const axis = new T.Vector2()
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    if (a.distanceToSquared(b) > axis.lengthSq()) axis.set(a.y - b.y, b.x - a.x)
  }
  axis.normalize()
  const cross = outline.map((p) => axis.dot(p))
  const low = Math.min(...cross),
    high = Math.max(...cross)
  const mid = (low + high) * 0.5
  const rise = kind === 0 ? 0 : Math.min((high - low) * 0.27, kind === 2 ? 8 : 4.7)
  const ridge = (p: Point) => axis.dot(p) - mid
  const top = (p: Point) => eaves + rise * (1 - Math.abs(ridge(p)) / Math.max(0.1, high - mid))
  function cut(a: Point, b: Point) {
    const d = ridge(a),
      e = ridge(b)
    return rise && d * e < 0 ? a.clone().lerp(b, d / (d - e)) : undefined
  }
  for (const tri of T.ShapeUtils.triangulateShape(outline, [])) {
    const pieces: Point[][] = [[], []]
    tri.forEach((v, k) => {
      const p = outline[v],
        q = outline[tri[(k + 1) % 3]]
      const at = ridge(p)
      if (!rise || at <= 0) pieces[0].push(p)
      if (rise && at >= 0) pieces[1].push(p)
      const cross = cut(p, q)
      if (cross) for (const face of pieces) face.push(cross)
    })
    for (const face of pieces)
      for (let k = 2; k < face.length; k++)
        for (const p of [face[0], face[k], face[k - 1]]) vertex(roof, p, top(p), slate, p.x / 5, p.y / 5)
  }
  const origin = Math.floor(rand() * 4)
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    const len = a.distanceTo(b)
    if (len < 0.01) continue
    const span = Math.max(1, Math.round(len / 3.15)) / 4
    function panel(p: Point, q: Point) {
      for (const [v, h] of [
        [p, base],
        [p, plinth],
        [q, plinth],
        [p, base],
        [q, plinth],
        [q, base],
      ] as const)
        vertex(roof, v, h, masonry, v.x / 3, h / 3)
      for (const [v, h] of [
        [p, plinth],
        [p, eaves],
        [q, eaves],
        [p, plinth],
        [q, eaves],
        [q, plinth],
      ] as const)
        vertex(
          walls,
          v,
          h,
          color,
          origin / 4 + (span * a.distanceTo(v)) / len,
          ((h - eaves) * storeys) / (4 * (eaves - plinth)),
        )
      if (rise)
        for (const [v, h] of [
          [p, eaves],
          [p, top(p)],
          [q, top(q)],
          [p, eaves],
          [q, top(q)],
          [q, eaves],
        ] as const)
          vertex(roof, v, h, color, v.x / 5, h / 5)
    }
    const m = cut(a, b)
    if (m) {
      panel(a, m)
      panel(m, b)
    } else panel(a, b)
  }
}

export async function district(field: Field, step: Checkpoint, { buildings, streets }: Sites) {
  const root = new T.Group()
  root.name = 'Paderborn · Bebauung und Seitenstraßen'
  const material = new T.MeshStandardMaterial({
    map: facade(false),
    emissiveMap: facade(true),
    emissive: 0xffe6c6,
    emissiveIntensity: 0,
    roughness: 0.82,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const slate = new T.MeshStandardMaterial({
    map: grain(238, 0.45),
    roughness: 0.94,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const rand = seeded(5497)
  const lots = new Map<number, number[][]>()
  for (const row of buildings) {
    const cell = Math.floor(row[2] / 4200) * 100 + Math.floor(row[3] / 4200)
    const group = lots.get(cell)
    if (group) group.push(row)
    else lots.set(cell, [row])
  }
  try {
    let count = 0
    for (const group of lots.values()) {
      const wall = empty(),
        roof = empty()
      for (const row of group) house(row, field.ground, wall, roof, rand)
      mesh(root, wall, material, 'Fassaden')
      mesh(root, roof, slate, 'Dächer')
      count += group.length
      if (count >= 480) {
        count = 0
        await step()
      }
    }
    const roads = new Surface(6)
    for (const [w, ...coords] of streets) {
      const nodes = []
      for (let i = 0; i < coords.length; i += 2)
        nodes.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
      const axis = new Path(nodes, false)
      const sections = axis.sections(4)
      for (let i = 1; i < sections.length; i++) {
        const a = sections[i - 1],
          b = sections[i]
        const vertices = [a, b].flatMap((p) =>
          [-w / 2, w / 2].map((r) => {
            const x = p.x - p.dz * r,
              z = p.z + p.dx * r
            return { x, z, y: field.ground(x, z) + 0.042 }
          }),
        )
        roads.quad(
          vertices[0],
          vertices[1],
          vertices[3],
          vertices[2],
          0,
          a.distance,
          w,
          b.distance - a.distance,
        )
      }
    }
    roads.build(
      root,
      new T.MeshStandardMaterial({
        color: 0x696963,
        roughness: 0.9,
        side: T.DoubleSide,
        map: grain(95, 0.45),
      }),
      'Nebenstraßen',
    )
    return {
      root,
      update() {},
      setDusk(enabled: boolean) {
        material.emissiveIntensity = enabled ? 0.74 : 0
      },
      dispose() {
        disposeGroup(root)
      },
    }
  } catch (e) {
    disposeGroup(root)
    throw e
  }
}

export function woodland({ ground }: Field, { trees }: Sites, broadleaf = false) {
  const forest = createTrees(
    trees.map(([a, b, h]): Plant => {
      const x = a / 10,
        z = b / 10
      return {
        x,
        z,
        y: ground(x, z) - 0.23,
        height: h / 10,
        kind:
          h < 40
            ? 'bush'
            : h > 158 && (!broadleaf || Math.abs(a % 7) === 0 || h > 237)
              ? 'poplar'
              : 'plane',
      }
    }),
  )
  forest.root.name = 'Paderborn · Alleen, Hecken und Talwald'
  return forest
}
