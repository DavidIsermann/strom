import * as T from 'three'
import type { Twin } from '../twin'
import { createTrees, type Plant } from '../trees'
import type { Checkpoint } from '../world/assembly'
import { disposeGroup, Surface } from '../world/geometry'
import { Path, seeded } from '../world/path'
import type { Field } from './field'
import { grain } from './terrain'
import { widths, links } from './streets.json'
import { trees } from './wood.json'

const blockMetres = 360
const visibility = 1650
const shadowRange = 128
const streetBlock = 720
const streetRange = 545
type Sites = { buildings: number[][]; streets: number[][] }

/** One shared window atlas. The night mask illuminates individual rooms. */
function facade(emission: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  const random = seeded(153)
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  rect(emission ? '#000' : '#f7f5ef', 0, 0, canvas.width, canvas.height)
  for (let j = 0; j < 8; j++)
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
      if (j === 7 && (i === 0 || i === 3)) {
        const door = i === 0
        rect(emission ? '#000' : '#9d9281', door ? 23 : 9, 20, door ? 82 : 110, 108)
        rect(emission ? '#000' : '#e5dbc9', door ? 27 : 13, 23, door ? 74 : 102, 103)
        rect(emission ? '#000' : '#394547', door ? 31 : 17, 27, door ? 66 : 94, 102)
        g.fillStyle = glass
        g.fillRect(door ? 36 : 20, 31, door ? 56 : 88, door ? 22 : 64)
        if (door) {
          rect(emission ? '#000' : '#644237', 36, 58, 56, 70)
          rect(emission ? '#000' : '#82604e', 40, 62, 47, 51)
          if (!emission) rect('#dac499', 45, 84, 5, 3)
        } else {
          rect(emission ? '#000' : '#747470', 62, 28, 4, 71)
          rect(emission ? '#000' : '#ceb995', 12, 20, 104, 11)
        }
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
          ((h - plinth) * Math.min(8, storeys)) / (8 * (eaves - plinth)),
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

export async function district(
  field: Field,
  step: Checkpoint,
  { buildings, streets }: Sites,
  twin?: Twin,
) {
  const root = new T.Group()
  root.name = 'Düsseltal, Grafenberg und Gerresheim'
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
  const lots = new Map<number, number[][]>()
  for (const row of buildings) {
    if (twin?.covers(Math.round(row[2] / 10), Math.round(row[3] / 10))) continue
    const cell = Math.floor(row[2] / (blockMetres * 10)) * 100 + Math.floor(row[3] / (blockMetres * 10))
    const group = lots.get(cell)
    if (group) group.push(row)
    else lots.set(cell, [row])
  }
  try {
    let count = 0
    for (const group of lots.values()) {
      const wall = empty(),
        roof = empty()
      for (const row of group) {
        // A missing photographic tile must not recolour its neighbours.
        house(row, field.ground, wall, roof, seeded(Math.imul(row[2], 73856093) ^ row[3]))
      }
      mesh(root, wall, material, 'Fassaden')
      mesh(root, roof, slate, 'Dächer')
      count += group.length
      if (count >= 480) {
        count = 0
        await step()
      }
    }
    const blocks = root.children.map((mesh) => {
      const sphere = (mesh as T.Mesh).geometry.boundingSphere!
      return { mesh, x: sphere.center.x, z: sphere.center.z, radius: sphere.radius }
    })
    // Bound the visible road network independently of the more distant skyline.
    const patches = new Map<number, { roads: Surface; paths: Surface; dividers: Surface }>()
    const survey = new Map(widths.map(([i, dm, lanes]) => [i, { width: dm / 10, lanes }]))
    function street(w: number, lanes: number, coords: number[], foot = false) {
      const key =
        Math.floor(coords[0] / (streetBlock * 10)) * 100 + Math.floor(coords[1] / (streetBlock * 10))
      let patch = patches.get(key)
      if (!patch) {
        patch = { roads: new Surface(6), paths: new Surface(4), dividers: new Surface() }
        patches.set(key, patch)
      }
      const { roads, paths, dividers } = patch
      const paint = foot ? paths : roads
      const nodes = []
      for (let i = 0; i < coords.length; i += 2)
        nodes.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
      const axis = new Path(nodes, false)
      const sections = axis.sections(w > 7 ? 1.8 : 2.5)
      for (let i = 1; i < sections.length; i++) {
        const a = sections[i - 1],
          b = sections[i]
        const at = (p: typeof a, r: number, lift = 0) => {
          const x = p.x - p.dz * r,
            z = p.z + p.dx * r
          return { x, z, y: field.ground(x, z) + (foot ? 0.054 : 0.042) + lift }
        }
        // One strip per marked lane. Wide approaches follow the crossfall
        // instead of spanning the whole junction with a single triangle.
        const n = Math.max(1, lanes)
        for (let l = 0; l < n; l++) {
          const left = w * (l / n - 0.5),
            right = left + w / n
          paint.quad(
            at(a, left),
            at(a, right),
            at(b, right),
            at(b, left),
            left,
            a.distance,
            w / n,
            b.distance - a.distance,
          )
          if (l && i % 5 < 2 && a.distance > 2 && b.distance < axis.length - 2)
            dividers.quad(
              at(a, left - 0.066, 0.009),
              at(a, left + 0.066, 0.009),
              at(b, left + 0.066, 0.009),
              at(b, left - 0.066, 0.009),
              0,
              a.distance,
              0.132,
              b.distance - a.distance,
            )
        }
      }
    }
    streets.forEach(([w, ...points], i) => {
      const measured = survey.get(i)
      street(measured?.width ?? w, measured?.lanes ?? 0, points, w === 2)
    })
    for (const [dm, lanes, ...points] of links) street(dm / 10, lanes, points)
    const white = new T.MeshStandardMaterial({ color: 0xe8e5db, side: T.DoubleSide })
    const sand = new T.MeshStandardMaterial({
      color: 0xb9ac91,
      map: grain(251, 0.51),
      side: T.DoubleSide,
      roughness: 0.92,
    })
    const bitumen = new T.MeshStandardMaterial({
      color: 0x696963,
      roughness: 0.9,
      side: T.DoubleSide,
      map: grain(95, 0.45),
    })
    const network: T.Mesh[] = []
    for (const { roads, paths, dividers } of patches.values()) {
      for (const mesh of [
        roads.build(root, bitumen, 'Nebenstraßen'),
        paths.build(root, sand, 'Fußwege'),
        dividers.build(root, white, 'Fahrstreifen'),
      ]) {
        if (mesh) network.push(mesh)
      }
    }
    return {
      root,
      update(x: number, z: number) {
        for (const mesh of network) {
          const { center, radius } = mesh.geometry.boundingSphere!
          mesh.visible = (center.x - x) ** 2 + (center.z - z) ** 2 < (streetRange + radius) ** 2
        }
        for (const b of blocks) {
          const d2 = (b.x - x) ** 2 + (b.z - z) ** 2
          b.mesh.visible = d2 < (visibility + b.radius) ** 2
          b.mesh.castShadow = b.mesh.receiveShadow = d2 < (shadowRange + b.radius) ** 2
        }
      },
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

export function woodland({ ground }: Field) {
  const forest = createTrees(
    trees.map(([a, b, h]): Plant => {
      const x = a / 10,
        z = b / 10
      return {
        x,
        z,
        y: ground(x, z) - 0.23,
        height: h / 10,
        kind: h < 40 ? 'bush' : h > 170 && Math.abs(a % 11) === 0 ? 'poplar' : 'plane',
      }
    }),
  )
  forest.root.name = 'Grafenberg · Alleen und Laubwald'
  return forest
}
