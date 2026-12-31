import * as T from 'three'
import type { Twin } from '../twin'
import type { Checkpoint } from '../world/assembly'
import { disposeGroup } from '../world/geometry'
import { clamp, mix, Path, seeded, type Section } from '../world/path'
import { buildingGround } from './buildingGround'
import { duesselBridges } from './duesselBridges'
import { fahneburgWalk } from './fahneburgWalk'
import type { Field } from './field'
import { hillTracks, trackWidth } from './hillPaths'
import { knittkuhl } from './junction'
import { parkJunctions } from './parkJunctions'
import { PathSurface, pathProjector } from './paths'
import { grain } from './terrain'
import { xaverius } from './xaverius'
import { widths, links } from './streets.json'

const blockMetres = 360
const visibility = 1650
const shadowRange = 128
const streetBlock = 720
const maxStraight = 16
type Sites = { buildings: number[][]; streets: number[][] }

// Eight rows of windows plus one row with a door and a wide gate.
const atlasRows = 9
const groundStep = 0.5
const maxThreshold = 0.14
const plinthHeight = 0.18
const sillAllowance = 0.15

/** One shared window atlas. The night mask illuminates individual rooms. */
function facade(emission: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128 * atlasRows
  const g = canvas.getContext('2d')!
  const random = seeded(153)
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  rect(emission ? '#000' : '#f7f5ef', 0, 0, canvas.width, canvas.height)
  for (let j = 0; j < atlasRows; j++)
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
      if (j === atlasRows - 1 && (i === 0 || i === 3)) {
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
  map.wrapS = T.RepeatWrapping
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

/** Sample the whole wall, including hollows between equal corners. */
function frontage(a: Point, b: Point, surface: Field['ground']) {
  const length = a.distanceTo(b)
  const columns = Math.max(1, Math.round(length / 3.15))
  const steps = Math.max(1, Math.ceil(length / groundStep))
  let low = Infinity,
    high = -Infinity
  for (let k = 0; k <= steps; k++) {
    const y = surface(mix(a.x, b.x, k / steps), mix(a.y, b.y, k / steps))
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  return { a, b, length, columns, low, high, threshold: high + 0.03 }
}

type Front = ReturnType<typeof frontage>
const floors = (height: number) => clamp(Math.round(height / 3.2), 1, atlasRows - 1)

/** Require level ground across the central bay and one metre in front.
 * Paths and yards can follow either the terrain mesh or the source field. */
function accessible(
  front: Front,
  outside: number,
  eaves: number,
  surface: Field['ground'],
  ground: Field['ground'],
) {
  const { a, b, length, columns, low, threshold } = front
  const width = length / columns
  const height = eaves - threshold
  if (width < 2.45 || width > 3.9 || threshold - low > maxThreshold) return false
  const pitch = height / floors(height)
  if (pitch < 2.4 || pitch > 3.75) return false
  const dx = (outside * (b.y - a.y)) / length
  const dz = (outside * (a.x - b.x)) / length
  const level = (y: number) => y >= threshold - maxThreshold && y <= threshold + 0.04
  const steps = Math.ceil(width / groundStep)
  for (let i = 0; i <= steps; i++) {
    const t = (Math.floor(columns / 2) + i / steps) / columns
    for (let j = 0; j <= 2; j++) {
      const x = mix(a.x, b.x, t) + (dx * j) / 2,
        z = mix(a.y, b.y, t) + (dz * j) / 2
      if (!level(surface(x, z)) || !level(ground(x, z))) return false
    }
  }
  return true
}

/** A pitched roof over the actual footprint. Cut each roof triangle and
 * the two gables at the ridge, even for L-shaped houses and courtyards. */
function house(
  row: number[],
  ground: Field['ground'],
  surface: Field['ground'],
  walls: Polygon,
  roof: Polygon,
  rand: () => number,
) {
  const [height, kind] = row
  const outline: Point[] = []
  for (let i = 2; i < row.length; i += 2) outline.push(new T.Vector2(row[i] / 10, row[i + 1] / 10))
  const floor = outline.map((p) => ground(p.x, p.y))
  // Retain the original roof datum and fit the exposed storeys below it.
  const eaves = Math.max(...floor) + 0.21 + height / 10
  const masonry = new T.Color(0x9b9180)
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
  const outside = T.ShapeUtils.isClockWise(outline) ? -1 : 1
  const fronts = outline.map((a, i) => frontage(a, outline[(i + 1) % outline.length], surface))
  // Reserve one entrance bay on the longest suitable frontage.
  let entrance: Front | undefined
  for (const front of fronts) {
    if (entrance && front.length <= entrance.length) continue
    if (accessible(front, outside, eaves, surface, ground)) entrance = front
  }
  for (const front of fronts) {
    const { a, b, length, columns, low, high, threshold } = front
    if (length < 0.01) continue
    const base = low - 1.4
    const plinth = front === entrance ? threshold : low + plinthHeight
    // The sill starts 24 texels above the bottom of a 128-texel bay.
    // Carry the plaster below the sill down to the low stone plinth.
    const bottom = Math.max(plinth, high - sillAllowance)
    const storeys = floors(eaves - bottom)
    const pitch = (eaves - bottom) / storeys
    function strip(p: Point, q: Point, lower: number, upper: number, tint: T.Color) {
      for (const [v, h] of [
        [p, lower],
        [p, upper],
        [q, upper],
        [p, lower],
        [q, upper],
        [q, lower],
      ] as const)
        vertex(roof, v, h, tint, v.x / 3, h / 3)
    }
    strip(a, b, base, plinth, masonry)

    function windows(from: number, to: number, entry = false, upper = eaves, rows = storeys) {
      if (from === to) return
      const p = from === 0 ? a : a.clone().lerp(b, from / columns)
      const q = to === columns ? b : a.clone().lerp(b, to / columns)
      const u = entry ? (origin === 3 ? 3 : 0) : origin + from
      const span = length < 1.85 ? 0 : to - from
      const row = entry ? 0 : 1
      const lower = upper - rows * pitch
      for (const [v, h, x, y] of [
        [p, lower, u, row],
        [p, upper, u, row + rows],
        [q, upper, u + span, row + rows],
        [p, lower, u, row],
        [q, upper, u + span, row + rows],
        [q, lower, u + span, row],
      ] as const)
        vertex(walls, v, h, color, x / 4, y / atlasRows)
    }
    if (front === entrance) {
      const door = Math.floor(columns / 2)
      windows(0, door)
      windows(door, door + 1, true)
      windows(door + 1, columns)
    } else windows(0, columns)

    // Continue the horizontal courses downhill only where an entire bay
    // clears the bank. The exposed basement never uses the entrance row.
    if (bottom - plinth >= pitch && columns > 1) {
      let p = a
      for (let k = 0; k < columns; k++) {
        const q = k + 1 === columns ? b : a.clone().lerp(b, (k + 1) / columns)
        const limit = Math.max(plinth, frontage(p, q, surface).high - sillAllowance)
        const rows = clamp(Math.floor((bottom - limit) / pitch), 0, atlasRows - 1)
        if (rows > 0) windows(k, k + 1, false, bottom, rows)
        strip(p, q, plinth, bottom - rows * pitch, color)
        p = q
      }
    } else if (bottom > plinth) strip(a, b, plinth, bottom, color)

    function gable(p: Point, q: Point) {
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
    if (rise) {
      const m = cut(a, b)
      if (m) {
        gable(a, m)
        gable(m, b)
      } else gable(a, b)
    }
  }
}

const parallel = (a: Section, b: Section) => Math.abs(a.dx - b.dx) + Math.abs(a.dz - b.dz) < 1e-6

// Keep construction caches out of the ride's update closure.
type Road = {
  root: T.Group
  asphalt: T.MeshStandardMaterial
  junction?: { paving: T.Material; paint: T.Material }
}
async function streetNetwork(
  root: T.Group,
  field: Field,
  step: Checkpoint,
  streets: number[][],
  road: Road,
  surface: Field['ground'],
) {
  // Bound the visible road network independently of the more distant skyline.
  const project = pathProjector(field)
  const patches = new Map<number, { roads: PathSurface; paths: PathSurface; dividers: PathSurface }>()
  const survey = new Map(widths.map(([i, dm, lanes]) => [i, { width: dm / 10, lanes }]))
  function street(w: number, lanes: number, coords: number[], foot = false) {
    const nodes = []
    for (let i = 0; i < coords.length; i += 2)
      nodes.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
    parkJunctions(nodes)
    const axis = new Path(nodes, false)
    const walk = foot && fahneburgWalk(axis, field, surface)
    const sections = axis.sections(w > 7 ? 1.8 : 2.5)
    let start = sections[0]
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1],
        b = sections[i]
      const key = Math.floor(b.x / streetBlock) * 100 + Math.floor(b.z / streetBlock)
      let patch = patches.get(key)
      if (!patch) {
        patch = {
          roads: new PathSurface(4, 0.042),
          paths: new PathSurface(4, 0.054),
          dividers: new PathSurface(1, 0.051),
        }
        patches.set(key, patch)
      }
      const { roads, paths, dividers } = patch
      const paint = foot ? paths : roads
      // A straight run needs no intermediate seams. Bound the search
      // rectangle on long diagonals and keep every bend and dash.
      const next = sections[i + 1]
      if (
        !next ||
        b.distance - start.distance >= maxStraight ||
        !parallel(start, b) ||
        !parallel(b, next)
      ) {
        if (!walk || !walk(paint, start, b)) project(paint, start, b, -w / 2, w / 2)
        start = b
      }
      if (i % 5 < 2 && a.distance > 2 && b.distance < axis.length - 2)
        for (let l = 1; l < lanes; l++) {
          const r = w * (l / lanes - 0.5)
          project(dividers, a, b, r - 0.066, r + 0.066)
        }
    }
  }
  for (const [i, [w, ...points]] of streets.entries()) {
    const measured = survey.get(i)
    const track = hillTracks.get(i)
    if (!track) street(measured?.width ?? w, measured?.lanes ?? 0, points, w === 2)
    else if (track.length) street(trackWidth, 0, track, true)
    if ((i + 1) % 200 === 0) await step()
  }
  for (const [dm, lanes, ...points] of links) street(dm / 10, lanes, points)
  const white = new T.MeshStandardMaterial({ color: 0xe8e5db, side: T.DoubleSide })
  const sand = new T.MeshStandardMaterial({
    color: 0xb9ac91,
    map: grain(251, 0.51),
    side: T.DoubleSide,
    roughness: 0.92,
  })
  // Junctions use the identical asphalt and normals. Attach them to the
  // road for single ownership and disposal, but cull with the local network.
  const network = duesselBridges(root, surface)
  if (road.junction) network.push(...knittkuhl(field, road.root, road.asphalt, road.junction))
  for (const { roads, paths, dividers } of patches.values()) {
    for (const update of [
      roads.build(road.root, road.asphalt, 'Nebenstraßen'),
      paths.build(root, sand, 'Fußwege'),
      dividers.build(root, white, 'Fahrstreifen'),
    ]) {
      if (update) network.push(update)
    }
  }
  return network
}

export async function district(
  field: Field,
  step: Checkpoint,
  { buildings, streets }: Sites,
  road: Road,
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
  const surface = buildingGround(field)
  const lots = new Map<number, number[][]>()
  let churchPacked: boolean | undefined
  for (const row of buildings) {
    const packed = twin?.covers(Math.round(row[2] / 10), Math.round(row[3] / 10))
    // The tower, nave and side chapel share this one OSM outline.
    if (row[2] === 23010 && row[3] === -23269) {
      churchPacked = packed ?? false
      continue
    }
    if (packed) continue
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
        house(row, field.ground, surface, wall, roof, seeded(Math.imul(row[2], 73856093) ^ row[3]))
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
    const church = churchPacked === undefined ? undefined : xaverius(churchPacked)
    if (church) root.add(church.root)
    const network = await streetNetwork(root, field, step, streets, road, surface)
    return {
      root,
      update(x: number, z: number) {
        church?.update(x, z)
        for (const update of network) update(x, z)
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

export { woodland } from './woodland'
