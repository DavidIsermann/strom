import { Color } from 'three'
import { Batch } from '../ackerbogen/batch'
import { Kind } from '../ackerbogen/material'
import { type Builder, type P } from '../kaiserswerth/fabric'
import { trailer } from '../landwege/farms'
import { gate } from '../landwege/furniture'
import { plank, post, label } from '../landwege/surfaces'
import { horizontal, mix, seeded, type XYZ } from '../world/path'
import type { Places } from './places'

// Narrow paddock bands behind the existing timber rails on the dike.
// Offsets need not be constant: the parcel turns away towards the stables.
function tape(site: Places, start: number, end: number, from: number, to: number) {
  const n = Math.ceil(Math.hypot(end - start, to - from) / 3.7)
  let a = site.at(start, from)
  for (let i = 0; i <= n; i++) {
    const s = mix(start, end, i / n)
    const b = site.at(s, mix(from, to, i / n))
    const m = site.builder(s)
    m.at(b.x, b.y, b.z, b.angle, () => {
      m.box(0, -0.21, 0, 0.108, 1.56, 0.108, post(0x73614d))
      m.detail(1, () => m.box(0, 1.35, 0, 0.116, 0.032, 0.116, 0x443b34))
    })
    if (i) {
      m.at(a.x, a.y, a.z, Math.atan2(b.z - a.z, b.x - a.x), () => {
        const w = horizontal(a, b),
          dy = b.y - a.y
        for (const y of [0.53, 1.13]) {
          const paint = y > 1 ? 0xe2dbbc : 0xb8b6a2
          m.face(paint, [0, y, 0], [w, y + dy, 0], [w, y + dy + 0.042, 0], [0, y + 0.042, 0])
          m.detail(1, () => m.box(0, y - 0.027, 0, 0.142, 0.08, 0.117, 0x3f433d))
        }
      })
    }
    a = b
  }
}

export function paddock(site: Places) {
  tape(site, 30433, 30514, -20, -39)
  tape(site, 30518, 30536, -40, -49)
  tape(site, 30538, 30663, -20, -18.6)
  tape(site, 30663, 30661, -18.6, -53)
  tape(site, 30775, 30762, -32, -78)
  const a = site.at(30514, -39),
    b = site.at(30518, -40)
  const m = site.builder(30514)
  m.at(a.x, a.y, a.z, Math.atan2(b.z - a.z, b.x - a.x), () => gate(m, horizontal(a, b), b.y - a.y, true))
  site.place(30437, -10.4, 1.16, (m) => {
    for (const x of [-0.68, 0.68]) m.box(x, -0.45, 0, 0.114, 2.1, 0.12, post(0x644d34))
    m.box(0, 0.92, 0, 1.69, 0.55, 0.13, plank(0x4a392d))
    m.panel(0, 0.98, 0.068, 1.57, 0.43, label(19))
  })
  // Low green arched cover seen in the DOP beside the exercise strips.
  const x = -3507.1,
    z = -5598.2
  const cover = site.builder(30728)
  cover.at(x, site.ground(x, z), z, 0.303, () => {
    const point = (u: number, k: number): P => [
      u,
      0.64 + 2.42 * Math.sin((k * Math.PI) / 10),
      2.86 * Math.cos((k * Math.PI) / 10),
    ]
    for (let i = 0; i < 10; i++) {
      cover.face(0x50796c, point(-16, i), point(16, i), point(16, i + 1), point(-16, i + 1))
      for (const end of [-16, 16]) cover.face(0x31443c, [end, 0.64, 0], point(end, i), point(end, i + 1))
      cover.detail(1, () => {
        for (let u = -16; u <= 16; u += 4) cover.beam(point(u, i), point(u, i + 1), 0.072, 0x748e84)
      })
    }
    cover.box(0, -1.05, 0, 32, 1.7, 5.72, 0x375146)
  })
  site.place(30766, -44, -0.41, trailer)
}

// Small mobile grazing flock, based on the group next to the Lotzweg
// turn-off in the aerial view. The placement and coat patterns are illustrative.
function ewe(
  m: Builder,
  bodies: Batch,
  p: XYZ,
  angle: number,
  down: boolean,
  wool: number,
  face: number,
  hoof: (x: number, z: number) => number,
) {
  // Indexed cross sections keep a continuous wool normal across the back.
  // The short axes turn downwards on the legs. Darken under the belly.
  const c = Math.cos(angle),
    s = Math.sin(angle)
  function loft(paint: number, rows: number[][], leg?: number) {
    const n = leg === undefined ? 8 : 5
    const tint = new Color(paint)
    let prev = 0
    for (const [i, [x, y, r, w = r]] of rows.entries()) {
      const a = rows[Math.max(0, i - 1)],
        b = rows[Math.min(rows.length - 1, i + 1)]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const slope = (a[2] - b[2]) / length
      let first = 0
      for (let j = 0; j < n; j++) {
        const u = Math.cos((j * 2 * Math.PI) / n),
          v = Math.sin((j * 2 * Math.PI) / n)
        const xx = x + (leg === undefined ? 0 : r * u),
          yy = y + (leg === undefined ? r * u : 0),
          zz = (leg ?? 0) + w * v
        const nx = leg === undefined ? slope : u,
          ny = leg === undefined ? u : -slope
        const id = bodies.vertex(
          p.x + c * xx - s * zz,
          p.y + yy,
          p.z + s * xx + c * zz,
          tint,
          0.93 + 0.17 * ny,
          (xx + v * 0.2) * 2.1,
          yy * 2.1,
          Kind.Coat,
          c * nx - s * v,
          ny,
          s * nx + c * v,
        )
        if (!j) first = id
      }
      if (i)
        for (let j = 0; j < n; j++) {
          const k = (j + 1) % n
          bodies.face(prev + j, first + j, first + k, prev + k)
        }
      prev = first
    }
  }
  loft(wool, [
    [-0.56, 0.57, 0, 0],
    [-0.45, 0.56, 0.257, 0.214],
    [-0.24, 0.553, 0.329, 0.28],
    [0.1, 0.538, 0.341, 0.283],
    [0.358, 0.558, 0.292, 0.235],
    [0.5, 0.57, 0.164, 0.15],
    [0.53, 0.57, 0, 0],
  ])
  const y = down ? 0.36 : 0.875
  loft(wool, [
    [0.25, 0.601, 0.225, 0.21],
    [0.459, down ? 0.485 : 0.705, 0.18, 0.168],
    [0.57, y, 0.116, 0.12],
  ])
  loft(face, [
    [0.46, y, 0.06, 0.07],
    [0.58, y, 0.143, 0.126],
    [0.7, y - 0.038, 0.143, 0.103],
    [0.81, y - 0.165, 0.077, 0.081],
    [0.844, y - 0.181, 0, 0],
  ])
  m.beam([-0.48, 0.652, 0], [-0.59, 0.398, 0.018], 0.106, wool)
  for (const sign of [-1, 1]) {
    const z = sign * 0.143
    for (const end of [-1, 1]) {
      const x = end * 0.331,
        foot = x + sign * 0.057
      const floor = hoof(foot, z)
      const knee = x - end * 0.048
      loft(
        wool,
        [
          [x, 0.487, 0.096],
          [knee, 0.207, 0.047],
        ],
        z,
      )
      loft(
        face,
        [
          [knee, 0.23, 0.04],
          [foot, floor, 0.03],
        ],
        z,
      )
      m.detail(2, () => m.box(foot + 0.008, floor - 0.026, z, 0.089, 0.073, 0.064, 0x302a23))
    }
    m.beam([0.557, y + 0.052, sign * 0.066], [0.495, y + 0.078, sign * 0.237], 0.063, face, 0.04)
    m.detail(2, () => {
      m.box(0.671, y + 0.014, sign * 0.109, 0.029, 0.03, 0.021, 0x181510)
      m.box(0.535, y + 0.025, sign * 0.203, 0.029, 0.055, 0.013, 0xc0983b)
    })
  }
}
export function flock(site: Places, bodies: Batch) {
  const rand = seeded(31026)
  // Two groups with a clear break across the Landwege farm track.
  for (const [s, d, yaw] of [
    [31017, 7.2, 0.22],
    [31020, 5.9, 2.87],
    [31022, 7.8, 3.54],
    [31023, 5.3, -0.24],
    [31026, 6.6, 0.6],
    [31028, 5.6, 2.68],
    [31029, 8, 0.35],
    [31033, 6.1, 3.23],
    [31036, 5.4, 0.51],
    [31069, 5.6, 3.52],
    [31072, 6.3, 2.8],
    [31077, 5.5, 0.34],
    [31081, 6.5, 2.98],
    [31082, 8.4, 0.26],
    [31086, 6.4, 2.91],
    [31092, 5.2, 0.4],
  ]) {
    const p = site.at(s, d),
      angle = p.angle + yaw
    const c = Math.cos(angle),
      t = Math.sin(angle)
    const hoof = (x: number, z: number) =>
      site.ground(p.x + x * c - z * t, p.z + x * t + z * c) - p.y - 0.023
    const wool = [0xd9cfac, 0xe6dcc1, 0xccc2ac, 0xd1c4a4][Math.floor(rand() * 4)]
    const face = rand() < 0.61 ? 0x4f4438 : 0xb5a78b
    const m = site.builder(s)
    m.detail(1, () =>
      m.at(p.x, p.y, p.z, angle, () => ewe(m, bodies, p, angle, rand() < 0.68, wool, face, hoof)),
    )
    site.tracks(s).contact(site.ground, p, angle, 1.86, 0.94)
  }
}
