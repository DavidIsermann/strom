import * as T from 'three'
import { boats, piers } from '../paderborn/shores.json'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, seeded } from '../world/path'

const hardware = 0x7d8480,
  timber = 0x957554
const hullColours = [0xf6f2de, 0x234963, 0xe7dcb0, 0xd5dad8, 0x266991]
const canopyColours = [0x294e6f, 0xf0efe3, 0xa35745, 0x377578]
const harbourRange = 610
const bridgeRange = 450

/** The top of each floating pontoon follows the level of its own lake. */
function jetties(root: T.Group) {
  const edges = new StreetObjects()
  const top = new T.BufferGeometry()
  const positions: number[] = [],
    indices: number[] = []
  for (const { level, rim } of piers) {
    const outline: T.Vector2[] = []
    for (let i = 0; i < rim.length; i += 2) outline.push(new T.Vector2(rim[i] / 10, rim[i + 1] / 10))
    const y = level / 10 + 0.39
    const base = positions.length / 3
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outline, []))
      indices.push(a + base, c + base, b + base)
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length]
      positions.push(a.x, y, a.y)
      const length = a.distanceTo(b)
      if (length < 0.05) continue
      edges.box(
        { x: (a.x + b.x) / 2, z: (a.y + b.y) / 2, y: y - 0.18 },
        0.16,
        0.38,
        length,
        Math.atan2(b.x - a.x, b.y - a.y),
        timber,
      )
      for (let d = 0; d < length && length > 5; d += 8)
        edges.box(
          { x: a.x + ((b.x - a.x) * d) / length, z: a.y + ((b.y - a.y) * d) / length, y: y - 0.41 },
          0.18,
          1.79,
          0.18,
          0,
          0x535953,
        )
    }
  }
  top.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  top.setIndex(indices)
  top.computeVertexNormals()
  const decks = new T.Mesh(top, new T.MeshStandardMaterial({ color: 0xb39772, roughness: 0.91 }))
  decks.name = 'Stege'
  decks.receiveShadow = true
  root.add(decks)
  edges.build(root, new T.MeshStandardMaterial({ roughness: 0.76 }))
}

/** Illustrative moorings on the fingers at the north shore, not a census of boats. */
function sailingClub() {
  const group = new T.Group()
  group.name = 'Segelboote in Sande'
  const objects = new StreetObjects()
  const sides = new Surface()
  const rand = seeded(281)
  for (const [east, south, level, yaw] of boats) {
    const pivot = {
      x: east / 10,
      z: south / 10,
      y: level / 10,
      dx: Math.sin(yaw),
      dz: Math.cos(yaw),
      distance: 0,
    }
    const at = (u: number, v: number, h: number) => offset(pivot, v, h, u)
    const length = 4.8 + rand() * 0.8
    const half = length / 2
    const colour = hullColours[Math.floor(rand() * hullColours.length)]
    const cover = canopyColours[Math.floor(rand() * canopyColours.length)]
    const mast = 6.9 + rand() * 2.9
    objects.box(at(-0.4, 0, 0.25), 1.46, 0.62, length - 0.8, yaw, colour)
    objects.box(at(-0.37, 0, 0.57), 1.53, 0.12, length - 0.75, yaw, 0xf5eddc)
    objects.box(at(-0.58, 0, 0.78), 1.4, 0.36, length * 0.52, yaw, cover)
    objects.box(at(0.06, 0, 1.03), 1.27, 0.15, 1.42, yaw, 0xf1eddc)
    for (const sign of [-1, 1]) {
      const bow = at(half, 0, 0.62)
      sides.quad(
        at(half - 0.8, sign * 0.73, 0.59),
        at(half - 0.8, sign * 0.73, -0.05),
        at(half, 0, 0.22),
        bow,
        0,
        0,
        1,
        1,
      )
      sides.quad(at(half - 0.8, sign * 0.73, 0.59), bow, bow, at(half - 0.8, 0, 0.59), 0, 0, 1, 1)
      objects.beam(at(sign * (half - 0.18), 0, 0.64), at(0.44, 0, mast - 0.12), 0.015, 0x788589, false)
    }
    objects.beam(at(0.44, 0, 0.8), at(0.44, 0, mast), 0.046, 0xe6e1d7)
    objects.beam(at(0.43, 0, 1.5), at(-2.01, 0, 1.39), 0.083, cover, false)
  }
  sides.build(group, new T.MeshStandardMaterial({ color: 0xeae6d2, side: T.DoubleSide }), 'Bug')
  objects.build(group, new T.MeshStandardMaterial({ roughness: 0.61 }))
  return group
}

function dam(course: Circuit) {
  const span = course.geography.spans.find((s) => s.name === 'Franz Dirksmeyer-Brücke')!
  const group = new T.Group()
  group.name = span.name
  const fixtures = new StreetObjects()
  const { from, to } = span
  const lamps = []
  // The concrete deck stands on the two outlets, with a central pier.
  for (const d of [from + 5, from + 37, from + 71, from + 111, to - 7]) {
    const p = course.at(d)
    const yaw = Math.atan2(p.dx, p.dz)
    fixtures.box(offset(p, 0, -3.96), 7.2, 7.3, 1.67, yaw, 0xa7a090)
    fixtures.box(offset(p, 0, -0.64), 7.55, 0.55, 2.52, yaw, 0xa49f97)
  }
  for (const side of [-1, 1]) {
    const n = Math.ceil((to - from) / 0.28)
    for (let i = 0; i < n; i++) {
      const p = course.at(from + ((i + 0.5) * (to - from)) / n)
      fixtures.box(offset(p, side * 3.6, 0.61), 0.025, 0.98, 0.025, 0, hardware)
    }
  }
  for (let d = from + 6; d < to; d += 31) {
    const p = course.at(d)
    const yaw = Math.atan2(p.dx, p.dz)
    fixtures.beam(offset(p, -3.39, -0.12), offset(p, -3.39, 5.88), 0.078, hardware)
    fixtures.box(offset(p, -3.11, 5.92), 0.78, 0.13, 0.34, yaw, hardware)
    fixtures.box(offset(p, -3.01, 5.84), 0.57, 0.05, 0.24, yaw, 0xfcebd1)
    lamps.push(offset(p, -3.01, 5.81))
  }
  fixtures.build(group, new T.MeshStandardMaterial({ roughness: 0.68 }))
  return { group, lamps }
}

export function lippesee(course: Circuit) {
  const root = new T.Group()
  root.name = 'Lippesee · Hafen und Stauwehr'
  jetties(root)
  const marina = sailingClub(),
    bridge = dam(course)
  root.add(marina, bridge.group)
  const anchor = course.at(17170)
  return {
    root,
    lamps: bridge.lamps,
    update(x: number, z: number) {
      marina.visible = (x + 5260) ** 2 + (z + 4100) ** 2 < harbourRange ** 2
      bridge.group.visible = (x - anchor.x) ** 2 + (z - anchor.z) ** 2 < bridgeRange ** 2
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
