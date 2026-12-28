import { Builder, type P } from '../kaiserswerth/fabric'
import { plank, post } from '../landwege/surfaces'
import { mix, seeded } from '../world/path'
import { ink, roundFace } from './atlas'
import { sign } from './signs'
import type { Tracks } from './tracks'
import type { Flight, Ground, Place } from './types'

const steel = 0x5c635f,
  dark = 0x383731,
  pine = plank(0x876448),
  oak = post(0x6a5139)

function bench(b: Builder, back: boolean, long: boolean) {
  const half = long ? 1.52 : 0.97
  for (const s of [-1, 1]) {
    const x = s * (half - 0.28)
    b.box(x, -0.48, 0, 0.146, 0.891, 0.32, oak)
    b.box(x, 0.332, 0, 0.132, 0.066, 0.52, steel)
    if (back) b.beam([x, 0.32, -0.17], [x, 0.953, -0.316], 0.07, steel)
    b.detail(1, () => {
      b.box(x, -0.13, 0, 0.168, 0.218, 0.348, 0x4a4236)
      for (const z of [-0.167, 0.167]) b.box(x, 0.46, z, 0.015, 0.006, 0.015, steel)
    })
  }
  for (const i of [-1, 0, 1])
    b.box(0, 0.395, 0.167 * i, half * 2, 0.065, 0.155, i === 0 ? plank(0x967456) : pine)
  if (back) {
    for (let i = 0; i < 2; i++) {
      const y = 0.598 + 0.176 * i,
        z = -0.18 - 0.04 * i
      b.beam([0, y, z], [0, y + 0.153, z - 0.033], 2 * half, pine, 0.052)
      b.detail(1, () => {
        for (const x of [half - 0.28, 0.28 - half])
          b.box(x, y + 0.068, z + 0.014, 0.021, 0.022, 0.015, steel)
      })
    }
  }
}

// A pause on the Krone and another at the bank of three seats above the
// Havel. Keep both vignettes on the seat, clear of the forest path.
function rest(b: Builder, id: number) {
  if (id === 9505529198)
    b.detail(1, () =>
      b.at(-0.34, 0.46, 0.017, 0.24, () => {
        b.box(0.27, 0.001, 0, 0.323, 0.012, 0.233, 0xefe9d4)
        b.face(
          ink('Grunewald'),
          [0.112, 0.014, 0.111],
          [0.429, 0.014, 0.111],
          [0.429, 0.021, -0.11],
          [0.112, 0.021, -0.11],
        )
        b.face(
          0xebe4ce,
          [0.429, 0.014, 0.111],
          [0.517, 0.002, 0.111],
          [0.517, 0.001, -0.11],
          [0.429, 0.021, -0.11],
        )
        const blue = 0x326b83
        b.round(0, 0, 0, 0.032, 0.048, 0.052, dark, 10)
        b.round(0, 0, 0.032, 0.223, 0.052, 0.051, blue, 10)
        b.round(0, 0, 0.223, 0.25, 0.051, 0.035, blue, 10)
        b.round(0, 0, 0.25, 0.274, 0.036, 0.036, 0xc0b89a, 10)
        b.round(0, 0, 0.274, 0.29, 0.034, 0.029, dark, 10)
        b.detail(2, () => {
          b.round(0, 0, 0.173, 0.181, 0.052, 0.052, 0xf3cb67, 10)
          b.round(0, 0, 0.185, 0.189, 0.052, 0.052, 0xd18c35, 10)
        })
      }),
    )
  if (id === 11328983434)
    b.detail(1, () =>
      b.at(0.46, 0.46, -0.015, -0.14, () => {
        const canvas = 0xc48a34,
          webbing = 0x434639
        // Rounded corners and a compressed roll top on a canvas day pack.
        const corners = [
          [-1, -0.62],
          [-0.7, -1],
          [0.7, -1],
          [1, -0.62],
          [1, 0.62],
          [0.7, 1],
          [-0.7, 1],
          [-1, 0.62],
        ]
        const layers = [
          [0, 0.135, 0.093],
          [0.054, 0.155, 0.1],
          [0.29, 0.148, 0.107],
          [0.38, 0.128, 0.077],
          [0.43, 0.151, 0.041],
        ]
        const point = (k: number, j: number): P => [
          layers[k][1] * corners[j][0],
          layers[k][0],
          layers[k][2] * corners[j][1],
        ]
        for (let k = 1; k < layers.length; k++)
          for (let j = 0; j < 8; j++) {
            const n = (j + 1) % 8
            b.face(
              k === 1 ? webbing : canvas,
              point(k - 1, j),
              point(k - 1, n),
              point(k, n),
              point(k, j),
            )
          }
        b.box(0, 0.419, 0, 0.331, 0.033, 0.093, 0x996c2d)
        b.box(0, 0.09, 0.11, 0.203, 0.127, 0.046, 0xac7025)
        b.detail(2, () => {
          for (const s of [-1, 1]) {
            b.beam([s * 0.09, 0.419, 0.045], [s * 0.09, 0.211, 0.136], 0.023, webbing, 0.013)
            b.box(s * 0.09, 0.253, 0.115, 0.033, 0.03, 0.021, dark)
            b.beam([s * 0.083, 0.37, -0.074], [s * 0.086, 0.083, -0.152], 0.04, webbing, 0.027)
          }
          b.box(0, 0.146, 0.136, 0.041, 0.021, 0.005, 0xe5d6b3)
        })
      }),
    )
}

function barrier(
  b: Builder,
  w: number,
  locked: boolean,
  base: (x: number, z: number) => number,
  paint: number,
) {
  const r = w / 2
  for (const x of [-r, r]) {
    const h = base(x, 0) - 0.24
    b.box(x, h, 0, 0.111, 1.08 - h, 0.117, paint)
    b.box(x, 1.08, 0, 0.119, 0.022, 0.122, dark)
    b.detail(1, () => {
      b.box(x, h, 0, 0.157, 0.33, 0.164, steel)
      for (const y of [0.48, 0.93]) b.box(x, y, 0.06, 0.128, 0.052, 0.045, steel)
    })
  }
  b.box(0, 0.887, 0.082, w, 0.099, 0.085, paint)
  b.beam([-r, 0.38, 0.081], [r - 0.06, 0.901, 0.081], 0.055, paint)
  if (locked) {
    b.box(0, 0.252, 0.078, w, 0.059, 0.059, paint)
    for (let i = 0; i < 7; i++) b.box(((i - 3) * w) / 8, 0.306, 0.08, 0.034, 0.588, 0.043, paint)
  }
  b.detail(1, () => {
    for (const i of [-1, 1]) {
      b.box(i * r * 0.73, 0.89, 0.082, 0.257, 0.094, 0.094, 0xd7d3bb)
      b.box(i * r * 0.73, 0.89, 0.082, 0.098, 0.096, 0.096, 0xa14832)
    }
    b.box(0, 0.756, 0.132, 0.392, 0.182, 0.025, steel)
    b.panel(0, 0.761, 0.147, 0.38, 0.17, ink('Forst'))
    b.box(-r, 0.804, 0.102, 0.049, 0.119, 0.042, 0x9a7848)
  })
}

function bollard(b: Builder) {
  b.round(0, 0, -0.25, 0.737, 0.101, 0.089, oak, 8, 0.21)
  b.round(0, 0, 0.737, 0.782, 0.089, 0.073, plank(0xab8861), 8, 0.21)
  b.detail(1, () => {
    b.round(0, 0, -0.031, 0.126, 0.105, 0.102, 0x514839, 8, 0.21)
    b.round(0, 0, 0.562, 0.594, 0.095, 0.094, 0xb7ae89, 8, 0.21)
  })
}

// Taper, varied bark and angled saw cuts keep a stack legible in silhouette.
// Local +Z points towards the approaching rider at the two timber landings.
function trunk(
  b: Builder,
  x: number,
  y: number,
  r: number,
  front: number,
  rear: number,
  dy: number,
  marked: boolean,
  rng: () => number,
) {
  const bark = [0x554539, 0x69503b, 0x48382a, 0x71523a, 0x5b4633]
  const phase = rng() * Math.PI
  function rim(j: number, end: boolean): P {
    const a = phase + (j * Math.PI * 2) / 9
    const radius = end ? r * 0.91 : r
    return [x + radius * Math.cos(a), y + radius * Math.sin(a) + (end ? dy : 0), end ? rear : front]
  }
  for (let j = 0; j < 9; j++) {
    const a = rim(j, false),
      c = rim(j + 1, false)
    b.face(post(bark[Math.floor(rng() * bark.length)]), a, c, rim(j + 1, true), rim(j, true))
    b.face(0x755338, [x, y + dy, rear], rim(j, true), rim(j + 1, true))
    b.face(0x664630, [x, y, front], a, c)
  }
  roundFace(b, x, y, front + 0.002, r * 0.849)
  if (marked)
    b.detail(1, () => {
      b.beam(
        [x - 0.056, y - 0.027, front + 0.005],
        [x + 0.062, y + 0.032, front + 0.005],
        0.014,
        0xd47638,
        0.009,
      )
      b.box(x - 0.04, y + 0.037, front + 0.006, 0.032, 0.021, 0.009, 0xe3ce87)
    })
}

function logs(b: Builder, base: (x: number, z: number) => number, stack: boolean, seed: number) {
  const rng = seeded(seed)
  if (!stack) {
    trunk(b, 0, base(0, 1.95) + 0.117, 0.167, 2, -2.16, base(0, -2) - base(0, 1.95), false, rng)
    return
  }
  const ends = [-1.57, 1.63]
  const seats = ends.map((z) => Math.max(base(-0.93, z), base(0, z), base(0.93, z)))
  for (const [i, z] of ends.entries()) {
    b.box(0, seats[i] - 0.136, z, 2.38, 0.226, 0.179, pine)
    for (const x of [-1.05, 1.05]) b.box(x, base(x, z) - 0.12, z, 0.086, 0.622, 0.1, oak)
  }
  const spacing = 0.323
  for (let i = 0; i < 4; i++) {
    const n = 6 - i
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) * 0.5) * spacing
      const y = seats[1] + 0.246 + i * 0.273
      trunk(
        b,
        x,
        y,
        0.151 + 0.016 * rng(),
        1.87 + rng() * 0.23,
        -1.85 - rng() * 0.27,
        seats[0] - seats[1],
        rng() < 0.28,
        rng,
      )
    }
  }
}

function postbox(b: Builder) {
  b.box(0, -0.3, 0, 0.076, 1.472, 0.105, steel)
  b.box(0, 0.991, 0, 0.529, 0.541, 0.334, 0xe3ac20)
  b.box(0, 1.524, 0, 0.562, 0.039, 0.368, 0xf6bf2a)
  b.box(0, 1.384, 0.167, 0.41, 0.057, 0.032, dark)
  b.detail(1, () => {
    b.box(0, 1.439, 0.186, 0.445, 0.023, 0.091, 0xd59d0d)
    b.panel(0, 1.09, 0.169, 0.207, 0.158, ink('Post'))
    b.box(0.193, 1.14, 0.171, 0.021, 0.032, 0.013, dark)
    b.box(0, 0.989, 0.17, 0.504, 0.011, 0.014, 0x956018)
  })
}

export function furnish(b: Builder, tracks: Tracks, ground: Ground, place: Place) {
  const [id, kind, s, x, z, yaw, w] = place
  const y = ground(x, z)
  const c = Math.cos(yaw),
    a = Math.sin(yaw)
  const base = (u: number, v: number) => ground(x + u * c - v * a, z + u * a + v * c) - y
  const seat = kind === 'seat' || kind === 'bench'
  const pile = kind === 'timber'
  const map = kind === 'map' || kind === 'havelMap'
  const fallen = kind === 'trunk'
  const span = w || (seat || map ? 2.45 : pile ? 2.54 : 0.66)
  const depth = fallen || pile ? 4.7 : seat ? 1.17 : 0.66
  if (seat || map || pile || w) tracks.patch(ground, x, z, yaw, span + 1.9, depth + 2.25, true)
  tracks.patch(ground, x, z, yaw, span, depth)
  b.at(x, y, z, yaw, () => {
    if (seat) {
      bench(b, kind === 'bench', id === 1142506668)
      rest(b, id)
    } else if (kind === 'bar' || kind === 'gate')
      barrier(b, w, kind === 'gate', base, id % 3 === 0 ? 0x655846 : 0x435345)
    else if (pile || fallen) logs(b, base, pile, id)
    else if (kind === 'bollard') bollard(b)
    else if (kind === 'postbox') postbox(b)
    else if (kind === 'bin') {
      b.box(0, -0.3, -0.17, 0.067, 1.44, 0.073, steel)
      b.round(0, 0, 0.29, 0.88, 0.153, 0.211, 0xb56234, 10)
      b.round(0, 0, 0.88, 0.896, 0.194, 0.194, dark, 10)
    } else sign(b, kind, s)
  })
}

// Crossfall reaches two metres across the width of the Stößensee stairs
// in the base relief. Seat each tread on the low side, level its top at
// the high side and turn the lower flight to meet the approach from below.
export function flight(b: Builder, ground: Ground, [[x, z], [a, c]]: Flight, rail: boolean) {
  const length = Math.hypot(a - x, c - z)
  const yaw = Math.atan2(c - z, a - x) + Math.PI / 2
  const dx = Math.cos(yaw),
    dz = Math.sin(yaw)
  const level = (u: number, v: number) => ground(x + u * dx - v * dz, z + u * dz + v * dx)
  const half = rail ? 0.89 : 0.775
  const start = rail ? half : 0
  const count = rail ? 30 : 27
  const step = (length - start) / count
  const high = (v: number) => Math.max(level(-half, v), level(half, v), level(0, v)) + 0.06
  function tread(u: number, v: number, w: number, d: number, h: number, i: number) {
    const base =
      Math.min(
        level(u - w / 2, v - d / 2),
        level(u - w / 2, v + d / 2),
        level(u + w / 2, v - d / 2),
        level(u + w / 2, v + d / 2),
        h,
      ) - 0.22
    b.box(u, base, v, w, h - base, d, 0x1000000 * 3 + 0x666251)
    b.detail(1, () =>
      b.box(u, h - 0.065, v, w + 0.027, 0.068, d + 0.024, [0x948f82, 0x9d9586, 0x938e85][i % 3]),
    )
  }

  b.at(x, 0, z, yaw, () => {
    for (let i = 0; i < count; i++) {
      const v = -start - (i + 0.5) * step
      tread(0, v, 2 * half, step, high(v - 0.5 * step), i)
    }
    if (!rail) return
    const landing = high(-half)
    tread(0, 0, 2 * half, 2 * half, landing, 0)
    const run = 2.46,
      n = 11
    const bottom = Math.max(level(half + run, -half), level(half + run, half)) + 0.043
    for (let i = 0; i < n; i++) {
      const u = half + (run * (i + 0.5)) / n
      const top = Math.max(
        mix(landing, bottom, (i + 1) / n),
        level(u, -half) + 0.04,
        level(u, half) + 0.04,
      )
      tread(u, 0, run / n, 2 * half, top, i)
    }

    function railing(points: P[]) {
      for (const [i, p] of points.entries()) {
        b.box(p[0], p[1] - 1.12, p[2], 0.053, 1.12, 0.053, steel)
        if (i === 0) continue
        const prev = points[i - 1]
        b.beam(prev, p, 0.057, steel)
        b.detail(1, () =>
          b.beam([prev[0], prev[1] - 0.46, prev[2]], [p[0], p[1] - 0.46, p[2]], 0.031, steel),
        )
      }
    }
    for (const s of [-1, 1]) {
      const points: P[] = []
      for (let j = 3; j >= 0; j--) {
        points.push([half + (run * j) / 3, mix(landing, bottom, j / 3) + 0.96, s * half])
      }
      if (s > 0) points.push([-half, landing + 0.96, half])
      for (let j = s < 0 ? 1 : 0; j <= 7; j++) {
        const v = -start - ((length - start) * j) / 7
        points.push([-s * half, high(v) + 0.96, v])
      }
      railing(points)
    }
  })
}
