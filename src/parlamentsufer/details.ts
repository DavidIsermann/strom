import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
} from 'three'
import type { Circuit } from '../world/course'
import { mix, offset, seeded, type XYZ } from '../world/path'
import { finish, type Sheet } from './mesh'
import { interpolate, spacing, walkWidth, type Bank, type Ground } from './profile'

const iron = 0x2b3134

/** Bank and position between two sections, for details off the 2 m grid. */
function between(list: Bank[], s: number) {
  const k = (s - list[0].p.distance) / spacing
  const i = Math.min(Math.floor(k), list.length - 2)
  if (i < 0) return
  const a = list[i],
    b = list[i + 1],
    t = k - i
  if (t > 1 || a.strength < 1 || b.strength < 1) return
  return { a, b, t, level: mix(a.level, b.level, t), edge: mix(a.edge, b.edge, t) }
}

/** Cast mooring posts on the coping, as on the real river wall. */
export const moorings = [978, 1014, 1050, 1086, 1122, 1158, 1194, 1230, 1266, 1302, 1338, 1374, 1410]
/** Backless stone benches on the landward side of the river walk. */
export const benches = [1068, 1140, 1212, 1284, 1356]
/** Steps down to the walk where the path runs well above it. */
export const flight = { at: 1104, width: 1.8 }

export function furnish(sheet: Sheet, course: Circuit, list: Bank[]) {
  const frame = (s: number, right: number, base: number) => {
    const p = course.at(s, 4.4)
    return (along: number, up: number, across: number): XYZ => ({
      ...offset(p, right + across, 0, along),
      y: base + up,
    })
  }
  for (const s of moorings) {
    const here = between(list, s)
    if (!here) continue
    const at = frame(s, here.edge - 0.29, here.level + 0.07)
    sheet.turned(
      at,
      [
        [0.27, -0.04],
        [0.27, 0.05],
        [0.16, 0.1],
        [0.135, 0.36],
        [0.235, 0.47],
        [0.245, 0.55],
        [0.15, 0.61],
        [0, 0.625],
      ],
      iron,
    )
  }
  for (const s of benches) {
    const here = between(list, s)
    if (!here) continue
    const at = frame(s, here.edge - walkWidth + 0.42, here.level)
    for (const x of [-0.72, 0.72])
      sheet.box(at, [x - 0.11, x + 0.11], [-0.15, 0.39], [-0.2, 0.2], finish.granite, 0xd8d8d8)
    for (const z of [-0.17, 0, 0.17])
      sheet.box(at, [-1, 1], [0.39, 0.45], [z - 0.07, z + 0.07], finish.plain, 0x6d5138)
  }
}

export interface Flight {
  treads: { near: number; far: number; y: number }[]
  /** Offset at which the paved link to the river walk begins. */
  foot: number
}

/** Needs a real drop. The fallback has hardly any and keeps its lawn. */
export function steps(course: Circuit, ground: Ground, list: Bank[]): Flight | undefined {
  const here = between(list, flight.at)
  if (!here) return
  const lawn = here.a.lawn.map(([d, y], j): [number, number] => [
    mix(d, here.b.lawn[j][0], here.t),
    mix(y, here.b.lawn[j][1], here.t),
  ])
  const p = course.at(flight.at, 4.4)
  const q = offset(p, 4.95)
  const bottom = here.level + 0.1
  const top = Math.max(ground(q.x, q.z) + 0.075, interpolate(lawn, 5) + 0.02)
  const count = Math.round((top - bottom) / 0.16)
  if (count < 5) return
  const rise = (top - bottom) / count
  const run = 0.32
  // A longer landing at the top, until the flight clears the lawn below it.
  for (let landing = 0.4; landing < 1.6; landing += 0.1) {
    const treads: Flight['treads'] = Array.from({ length: count }, (_, i) => ({
      near: i ? 4.95 + landing + (i - 1) * run : 4.95,
      far: 4.95 + landing + i * run,
      y: top - i * rise,
    }))
    if (treads.some((t) => interpolate(lawn, t.near) > t.y - 0.02)) continue
    const foot = treads[count - 1].far
    return foot < here.edge - walkWidth - 0.4 ? { treads, foot } : undefined
  }
}

function rock() {
  const geometry = new IcosahedronGeometry(1, 0)
  const p = geometry.getAttribute('position')
  // Split faces and a flat bed, identical for shared corners.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const chip = 0.84 + 0.2 * Math.sin(5.3 * x + 2.1 * y + 7.7 * z)
    p.setXYZ(i, x * chip, Math.max(-0.6, y * chip), z * (1.88 - chip))
  }
  geometry.deleteAttribute('uv')
  return geometry
}

/** Loose armour stones, fixed at build time. The revetment shader fades each
 * one between 26 and 46 m, so a batch is only submitted near the camera. */
export function rubble(
  list: Bank[],
  material: Material,
  part: number,
  geometry: BufferGeometry = rock(),
) {
  const rand = seeded(9601 + part)
  const matrices: Matrix4[] = []
  const tints: number[] = []
  const a = new Vector3(),
    u = new Vector3(),
    v = new Vector3(),
    n = new Vector3()
  for (let i = 1; i < list.length; i++) {
    const b = list[i - 1],
      c = list[i]
    if (b.strength < 1 || c.strength < 1) continue
    const from = b.rubble[0][0] - 0.35,
      to = b.rubble[b.rubble.length - 1][0]
    const count = Math.round((to - from) * spacing * 0.6)
    for (let k = 0; k < count; k++) {
      const t = rand(),
        d = mix(from, to, rand())
      const line = (bank: Bank) => [...bank.pitch, ...bank.rubble.slice(1)]
      const y = (right: number) => mix(interpolate(line(b), right), interpolate(line(c), right), t)
      const height = y(d)
      const length = 0.17 + 0.36 * rand() ** 1.5
      const tint = 0.22 + 0.7 * rand(),
        salt = rand(),
        turn = rand() * Math.PI * 2
      if (height < -0.3) continue
      const right = new Vector3(-b.p.dz, y(d + 0.5) - height, b.p.dx).normalize()
      n.crossVectors(right, u.set(b.p.dx, 0, b.p.dz)).normalize()
      u.set(Math.cos(turn), 0, Math.sin(turn))
      v.crossVectors(u, n).normalize()
      u.crossVectors(n, v)
      a.set(mix(b.p.x, c.p.x, t) - b.p.dz * d, height + 0.04, mix(b.p.z, c.p.z, t) + b.p.dx * d)
      matrices.push(
        new Matrix4()
          .makeBasis(u, n, v)
          .scale(new Vector3(length, length * (0.42 + 0.4 * rand()), length * (0.6 + 0.35 * rand())))
          .setPosition(a),
      )
      tints.push(0.97, tint, salt)
    }
  }
  const mesh = new InstancedMesh(geometry, material, matrices.length)
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(tints), 3)
  mesh.name = 'Parlamentsufer · Wasserbausteine'
  mesh.receiveShadow = true
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return mesh
}

/** Tufts of grass along paving edges, in wall joints and between the setts.
 * Real triangles without alpha. Normals point up, so blades match the lawn. */
export function tufts(list: Bank[], part: number) {
  const rand = seeded(2207 + part)
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const ink = new Color()
  const tuft = (p: XYZ, height: number) => {
    const dry = rand()
    for (let k = 0; k < 4; k++) {
      const angle = rand() * Math.PI * 2,
        lean = height * (0.2 + 0.5 * rand())
      const x = Math.cos(angle),
        z = Math.sin(angle),
        w = 0.012 + 0.012 * rand()
      const i = positions.length / 3
      const h = height * (0.6 + 0.4 * rand())
      positions.push(p.x - z * w, p.y - 0.03, p.z + x * w, p.x + z * w, p.y - 0.03, p.z - x * w)
      positions.push(p.x + x * lean, p.y + h, p.z + z * lean)
      ink.setRGB(mix(0.085, 0.24, dry), mix(0.155, 0.2, dry), mix(0.047, 0.09, dry))
      for (const shade of [0.6, 0.6, 1.15]) colors.push(ink.r * shade, ink.g * shade, ink.b * shade)
      uv.push(0, 0, 0, 0, 0, 0)
      indices.push(i, i + 1, i + 2, i, i + 2, i + 1)
    }
  }
  for (let i = 1; i < list.length; i++) {
    const b = list[i - 1],
      c = list[i]
    if (b.strength < 1 || c.strength < 1) continue
    const place = (d: number, y: number, t: number, height: number) =>
      tuft(
        {
          x: mix(b.p.x, c.p.x, t) - b.p.dz * d,
          y,
          z: mix(b.p.z, c.p.z, t) + b.p.dx * d,
        },
        height,
      )
    const surface = (line: (bank: Bank) => [number, number][], d: number, t: number) =>
      mix(interpolate(line(b), d), interpolate(line(c), d), t)
    for (let k = 0; k < 3; k++) {
      const t = rand(),
        far = mix(b.edge, c.edge, t) - walkWidth
      place(far - 0.05 - 0.35 * rand() ** 2, mix(b.level, c.level, t) - 0.01, t, 0.1 + 0.14 * rand())
    }
    for (let k = 0; k < 5; k++) {
      const t = rand()
      const from = b.lawn[1][0],
        to = b.edge - walkWidth - 0.4
      const d = mix(from, to, rand())
      place(
        d,
        surface((bank) => bank.lawn, d, t),
        t,
        0.09 + 0.2 * rand() ** 2,
      )
    }
    for (let k = 0; k < 4; k++) {
      const t = rand()
      const d = mix(b.edge + 0.12, b.rubble[1][0], rand())
      const line = (bank: Bank) => [...bank.pitch, ...bank.rubble.slice(1)]
      place(d, surface(line, d, t), t, 0.16 + 0.38 * rand() ** 2)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const up = new Float32Array(positions.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  geometry.setAttribute('normal', new Float32BufferAttribute(up, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setAttribute('finish', new Float32BufferAttribute(new Float32Array(up.length / 3), 1))
  geometry.setIndex(indices)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
