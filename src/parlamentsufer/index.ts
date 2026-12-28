import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh } from 'three'
import { materials } from '../revetments/material'
import type { Circuit } from '../world/course'
import { mix, offset, seeded, type XYZ } from '../world/path'
import type { Stage } from '../world/renderer'
import { flight, furnish, rubble, steps, tufts } from './details'
import { bankMaterial } from './material'
import type { Pedestrian } from '../promenade-people'
import { riversideVisitors } from './visitors'
import { finish, Sheet } from './mesh'
import {
  banks,
  interpolate,
  lawnColumns,
  on,
  sink,
  spacing,
  walkWidth,
  type Bank,
  type Ground,
} from './profile'

/** Clinker strip beside the cycle path. The terrain mask turns to lawn here. */
const forecourt = { from: 1046, to: 1172, near: 2.62, far: 4.95 }

function walk(sheet: Sheet, ground: Ground, list: Bank[]) {
  const stations = list.map((b) => b.p.distance)
  const at = (b: Bank, right: number, y: number) => sink(ground, b, right, y)
  sheet.strip(
    list.map((b) => {
      const [d] = b.lawn[0]
      const q = offset(b.p, d - 0.35)
      return [at(b, d - 0.35, ground(q.x, q.z) - 0.1), ...b.lawn.map(([right, y]) => at(b, right, y))]
    }),
    stations,
    finish.lawn,
    0xffffff,
    // A little less sky at the foot of the slope.
    [1, 1, ...Array.from({ length: lawnColumns - 1 }, (_, j) => 1 - 0.1 * Math.sin((Math.PI * j) / 7))],
  )
  const band = (
    points: (b: Bank) => [number, number][],
    kind: 2 | 3 | 4,
    color?: number,
    shade?: number[],
  ) =>
    sheet.strip(
      list.map((b) => points(b).map(([d, y]) => at(b, d, y))),
      stations,
      kind,
      color,
      shade,
    )
  const w = walkWidth
  band(
    (b) => [
      [b.edge - w, b.level - 0.14],
      [b.edge - w, b.level + 0.025],
    ],
    finish.granite,
    0xb4b0a8,
  )
  band(
    (b) => [
      [b.edge - w, b.level + 0.025],
      [b.edge - w + 0.16, b.level + 0.025],
    ],
    finish.granite,
    0xc9c5bc,
  )
  band(
    (b) => [
      [b.edge - w + 0.16, b.level + 0.02],
      [b.edge - 0.62, b.level],
    ],
    finish.brick,
  )
  band(
    (b) => [
      [b.edge - 0.62, b.level],
      [b.edge - 0.62, b.level + 0.07],
    ],
    finish.granite,
    0xaaa79f,
  )
  band(
    (b) => [
      [b.edge - 0.62, b.level + 0.07],
      [b.edge + 0.07, b.level + 0.055],
    ],
    finish.granite,
  )
  band(
    (b) => [
      [b.edge + 0.07, b.level + 0.055],
      [b.edge + 0.07, b.level - 0.17],
    ],
    finish.granite,
    0xbdbab2,
  )
  band(
    (b) => [
      [b.edge + 0.07, b.level - 0.17],
      [b.edge, b.level - 0.17],
    ],
    finish.granite,
    0x55534f,
  )
  band(
    (b) => [
      [b.edge, b.level - 0.1],
      [b.edge + 0.02, Math.min(b.level - 0.12, b.pitch[0][1]) - 0.25],
    ],
    finish.masonry,
  )
  sheet.strip(
    list.map((b) => b.pitch.map(([d, y]) => at(b, d, y))),
    stations,
    finish.pitching,
    0xffffff,
    [0.72, 0.95, 1],
  )
}

function pavedForecourt(sheet: Sheet, ground: Ground, list: Bank[]) {
  const bay = list.filter((b) => b.p.distance >= forecourt.from && b.p.distance <= forecourt.to)
  if (bay.length < 2) return []
  const { near, far } = forecourt
  const stations = bay.map((b) => b.p.distance)
  const slope = (b: Bank) => {
    const p = offset(b.p, near, 0, 1),
      q = offset(b.p, near, 0, -1)
    return (ground(p.x, p.z) - ground(q.x, q.z)) / 2
  }
  const floor = (b: Bank, right: number, h: number): XYZ => {
    // Cover the terrain diagonals next to the section as well.
    let y = -Infinity
    for (const x of [-1, -0.5, 0, 0.5, 1]) {
      const q = offset(b.p, right, 0, x)
      y = Math.max(y, ground(q.x, q.z) - x * slope(b))
    }
    // Ease down through the last two rows. A continuous elevated slab
    // would leave a dark, five-centimetre step across the full path.
    const end = Math.min(b.p.distance - forecourt.from, forecourt.to - b.p.distance)
    const rise = h > 0 ? 0.006 + (h - 0.006) * Math.min(1, end / 4) : h
    return on(b.p, right, y + rise)
  }
  const columns = Array.from({ length: 5 }, (_, j) => mix(near + 0.13, far - 0.18, j / 4))
  const upper = bay.map((b) => columns.map((d) => floor(b, d, 0.05)))
  sheet.strip(
    bay.map((b) => [floor(b, near, -0.16), floor(b, near, 0.012), floor(b, near + 0.13, 0.05)]),
    stations,
    finish.granite,
    0x9c9890,
  )
  sheet.strip(upper, stations, finish.brick)
  sheet.strip(
    bay.map((b) => [floor(b, far - 0.18, 0.05), floor(b, far - 0.18, 0.075), floor(b, far, 0.075)]),
    stations,
    finish.granite,
    0xc9c5bc,
  )
  sheet.strip(
    bay.map((b) => [floor(b, far, 0.075), floor(b, far, -0.3)]),
    stations,
    finish.granite,
    0x9c9890,
  )
  // Close both ends down into the ground.
  const [first, last] = [bay[0], bay[bay.length - 1]]
  sheet.quad(
    floor(first, near, -0.2),
    floor(first, far, -0.2),
    floor(first, far, 0.05),
    floor(first, near, 0.012),
    finish.granite,
    0x9c9890,
  )
  sheet.quad(
    floor(last, far, -0.2),
    floor(last, near, -0.2),
    floor(last, near, 0.012),
    floor(last, far, 0.05),
    finish.granite,
    0x9c9890,
  )
  return upper
}

function stairway(sheet: Sheet, course: Circuit, ground: Ground, list: Bank[]) {
  const stair = steps(course, ground, list)
  if (!stair) return
  const p = course.at(flight.at, 4.4)
  const at = (along: number, up: number, right: number): XYZ => ({
    ...offset(p, right, 0, along),
    y: up,
  })
  const half = flight.width / 2
  for (const { near, far, y } of stair.treads)
    sheet.box(at, [-half, half], [y - 1.1, y], [near, far + 0.02], finish.granite, 0xcfccc4)
  // Paved link across the lawn to the river walk.
  const rows = list.filter((b) => Math.abs(b.p.distance - flight.at) <= spacing)
  const link = (along: number) => {
    const t = (along + flight.at - rows[0].p.distance) / spacing
    const i = Math.min(Math.floor(t), rows.length - 2)
    const [a, b] = [rows[i], rows[i + 1]]
    return Array.from({ length: 6 }, (_, j) => {
      const right = mix(stair.foot - 0.1, mix(a.edge, b.edge, t - i) - walkWidth + 0.02, j / 5)
      return at(along, mix(interpolate(a.lawn, right), interpolate(b.lawn, right), t - i) + 0.035, right)
    })
  }
  const stops = [-half, 0, half]
  sheet.strip(stops.map(link), stops, finish.brick)
  // Low granite strings on both sides instead of another railing.
  const [top] = stair.treads,
    foot = stair.treads[stair.treads.length - 1]
  for (const x of [-half - 0.18, half]) {
    const corner = (along: number, up: number, right: number) => at(x + along, up, right)
    const a = (along: number, up = 0) => corner(along, top.y + 0.06 + up, top.near)
    const b = (along: number, up = 0) => corner(along, foot.y + 0.06 + up, foot.far)
    sheet.quad(a(0), b(0), b(0.18), a(0.18), finish.granite)
    sheet.quad(b(0, -1.1), a(0, -1.1), a(0), b(0), finish.granite, 0xaaa79f)
    sheet.quad(a(0.18, -1.1), b(0.18, -1.1), b(0.18), a(0.18), finish.granite, 0xaaa79f)
    sheet.quad(b(0.18, -1.1), b(0, -1.1), b(0), b(0.18), finish.granite, 0xaaa79f)
    sheet.quad(a(0, -1.1), a(0.18, -1.1), a(0.18), a(0), finish.granite, 0xaaa79f)
  }
}

/** The rubble bed uses the same shader as the revetments further downstream. */
function bed(ground: Ground, list: Bank[]) {
  const rand = seeded(5113)
  const positions: number[] = [],
    grade: number[] = [],
    indices: number[] = []
  const columns = list[0].rubble.length
  list.forEach((b, i) => {
    b.rubble.forEach(([d, y], j) => {
      const inner = j > 0 && j < columns - 1
      const p = sink(ground, b, d, y + (inner ? 0.07 * rand() : 0))
      positions.push(p.x, p.y, p.z)
      grade.push(j ? 0.86 + 0.12 * rand() : 0.8, 0.34 + 0.34 * rand())
      if (!i || !j) return
      const k = i * columns + j
      indices.push(k - columns - 1, k - columns, k, k - columns - 1, k, k - 1)
    })
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(grade, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

const bay = 44

/** River side of the path between the Rheinkniebrücke and the harbour mouth.
 * Everything is built once. `update` only toggles a handful of batches. */
export function createParlamentsufer(
  course: Circuit,
  ground: Ground,
  list = banks(course, ground),
): Stage & { people: Pedestrian[] } {
  const root = new Group()
  root.name = 'Parlamentsufer'
  if (!list.length) return { root, people: [], update() {}, dispose: () => root.removeFromParent() }

  const stone = materials()
  stone.foam.dispose()
  for (const m of [stone.bed, stone.block]) m.userData.roadLight = true
  const surface = bankMaterial(stone.map)
  // Coarse terrain can rise through the bank from about 200 m. The offset
  // grows with the square of the distance: 2 mm at 10 m, 0.8 m at 200 m.
  for (const m of [surface, stone.bed]) {
    m.polygonOffset = true
    m.polygonOffsetUnits = -40
  }

  const sheet = new Sheet()
  walk(sheet, ground, list)
  const upper = pavedForecourt(sheet, ground, list)
  stairway(sheet, course, ground, list)
  furnish(sheet, course, list)
  const terrace = new Mesh(sheet.build(), surface)
  terrace.name = 'Parlamentsufer · Uferweg und Mauer'
  const toe = new Mesh(bed(ground, list), stone.bed)
  toe.name = 'Parlamentsufer · Steinschüttung'
  root.add(terrace, toe)

  const batches: { mesh: Mesh; range: number }[] = [
    { mesh: terrace, range: 1100 },
    { mesh: toe, range: 730 },
  ]
  let rock: BufferGeometry | undefined
  for (let i = 0; i < list.length - 1; i += bay) {
    const part = list.slice(i, i + bay + 1)
    const grass = new Mesh(tufts(part, i), surface)
    grass.name = 'Parlamentsufer · Gräser'
    const stones = rubble(part, stone.block, i, rock)
    rock = stones.geometry
    root.add(grass, stones)
    batches.push({ mesh: grass, range: 85 }, { mesh: stones, range: 48 })
  }
  for (const { mesh } of batches) {
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
  }
  const boxes = batches.map(({ mesh, range }) => {
    const { min, max } = (mesh instanceof InstancedMesh ? mesh : mesh.geometry).boundingBox!
    return { mesh, min, max, range: range * range }
  })

  let disposed = false
  function update(x: number, z: number, timeSeconds: number) {
    if (disposed) return
    stone.seconds.value = timeSeconds
    for (const { mesh, min, max, range } of boxes) {
      const dx = Math.max(0, min.x - x, x - max.x)
      const dz = Math.max(0, min.z - z, z - max.z)
      mesh.visible = dx * dx + dz * dz < range
    }
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    people: riversideVisitors(list, upper),
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      for (const geometry of new Set(batches.map(({ mesh }) => mesh.geometry))) geometry.dispose()
      for (const { mesh } of batches) if (mesh instanceof InstancedMesh) mesh.dispose()
      root.clear()
      for (const m of [surface, stone.bed, stone.block]) m.dispose()
      stone.map.dispose()
    },
  }
}
