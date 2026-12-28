import { Color } from 'three'
import { Batch } from '../ackerbogen/batch'
import { spray } from '../ackerbogen/crops'
import { Kind } from '../ackerbogen/material'
import { mix, seeded } from '../world/path'
import type { Places } from './places'

const ochre = new Color(0xb5a058),
  green = new Color(0x788647),
  soil = new Color(0x69543e)
const reed = new Color(0x767c41),
  sedge = new Color(0x949052)

// The approach from the ferry runs directly between two cultivated strips.
// Windrows have one bearing per parcel even as the cycle path starts to bend.
export function fields(site: Places) {
  const rand = seeded(1814)
  const tops = new Batch(false, 4300),
    stalks = Array.from({ length: 3 }, () => new Batch(true, 8200))
  for (const [from, to, side, edge, width] of [
    [29050, 29456, -1, 5.1, 52],
    [29045, 29472, 1, 14, 45],
  ]) {
    const wheat = side < 0,
      tint = wheat ? ochre : green
    let prev = 0
    const count = Math.ceil((to - from) / 2.85)
    for (let i = 0; i <= count; i++) {
      const s = mix(from, to, i / count)
      const fade = Math.min(1, i * 0.43, (count - i) * 0.32)
      const inner = edge + Math.sin(s * 0.051) * 0.34
      let first = 0
      for (const [j, l] of [0, 0.25, 0.64, 1.8, 4, 8, 13, 18, 24, 30, 36, width - 2, width].entries()) {
        const { x, y, z } = site.at(s, side * (inner + l))
        const u = x * 0.897 + z * 0.442
        const norm = fade * Math.min(1, l * 2.1, (width - l) * 0.65)
        const height = norm * (wheat ? 0.7 : 0.49) * (0.94 + 0.068 * Math.sin(u) + 0.08 * rand())
        const k = tops.vertex(
          x,
          y + height - 0.054,
          z,
          tint,
          0.33 + 0.68 * norm,
          u,
          z,
          wheat ? Kind.Wheat : Kind.Green,
        )
        if (!j) first = k
        else if (i) tops.face(prev + j - 1, k - 1, k, prev + j)
      }
      prev = first
      if (!fade) continue
      for (let j = 0; j < 19; j++) {
        const d = inner + 0.07 + rand() ** 2 * 0.98
        const p = site.at(s + (j + rand() - 9.5) * 0.15, side * d)
        const a = p.angle + (rand() - 0.5) * 2.65
        const w = 0.29 + rand() * 0.24
        spray(
          stalks[Math.floor((3 * i) / count)],
          wheat ? 0 : 1,
          p.x,
          p.y - 0.065,
          p.z,
          Math.cos(a) * w,
          Math.sin(a) * w,
          (0.78 + 0.32 * rand()) * fade * (wheat ? 1 : 0.77),
          tint,
          0.94 + rand() * 0.33,
          0.77,
          0.042,
          -0.03,
        )
      }
    }
  }
  return { tops, stalks }
}

const profile: [number, number, Color][] = [
  [-1.97, -0.09, green],
  [-1.42, 0.235, reed],
  [-0.9, 0.18, sedge],
  [-0.44, 0.064, soil],
  [0.28, 0.032, soil],
  [0.8, 0.135, reed],
  [1.18, 0.24, sedge],
  [1.69, -0.07, green],
]
export function ditch(site: Places) {
  const rand = seeded(673320568)
  const bed = new Batch(false, 4800),
    reeds = new Batch(true, 5100)
  // Two open reaches of an intermittent ditch at Haus Leuchtenberg.
  // OSM 673320571 is a buried pipe. Never draw water across the dike.
  for (const [x, z, u, v] of [
    [-3716.37, -5419.09, -3570, -5392.3],
    [-3765.72, -5432.74, -3787.04, -5439.84],
  ]) {
    const len = Math.hypot(u - x, v - z)
    const dx = (u - x) / len,
      dz = (v - z) / len
    const angle = Math.atan2(dz, dx)
    const mouth = site.builder(31000)
    mouth.at(x, site.ground(x, z), z, angle, () => {
      mouth.box(0, -0.7, 0, 0.49, 1.94, 3.8, 0x928c78)
      mouth.box(0, 1.21, 0, 0.64, 0.18, 4, 0xb6b09c)
      mouth.at(0.26, 0, 0, -Math.PI / 2, () => {
        mouth.panel(0, -0.3, 0, 1.39, 1.25, 0x272b26)
        for (let i = -3; i <= 3; i++) mouth.box(0.18 * i, -0.25, 0.04, 0.055, 1.26, 0.064, 0x555d56)
        mouth.box(0, 0.64, 0.08, 1.52, 0.053, 0.041, 0x65655a)
      })
      for (const t of [-1, 1])
        mouth.beam([0.12, 0.46, 1.42 * t], [1.93, -0.33, 1.89 * t], 0.29, 0x989383, 1.09)
    })
    let last = 0
    const steps = Math.ceil(len / 1.24)
    for (let i = 0; i <= steps; i++) {
      const fade = Math.min(1, (steps - i) / 6)
      const dist = (i * len) / steps
      const ox = x + dx * dist,
        oz = z + dz * dist
      let start = 0
      for (const [j, [side, rise, tint]] of profile.entries()) {
        const d = side + rand() * 0.092
        const a = ox - dz * d,
          b = oz + dx * d
        const k = bed.vertex(
          a,
          site.ground(a, b) + (rise + 0.08) * fade - 0.08,
          b,
          tint,
          0.71 + rand() * 0.43,
          a,
          b,
          Kind.Soil,
        )
        if (!j) start = k
        else if (i) bed.face(last + j - 1, k - 1, k, last + j)
      }
      last = start
      if (!fade || !i) continue
      for (let j = 0; j < 6; j++) {
        const d = (j % 2 ? 1 : -1) * (0.64 + 0.92 * rand())
        const a = ox - dz * d,
          b = oz + dx * d
        const dir = rand() * Math.PI
        spray(
          reeds,
          3,
          a,
          site.ground(a, b) - 0.07,
          b,
          0.52 * Math.sin(dir),
          0.52 * Math.cos(dir),
          (0.58 + rand() * 0.93) * fade,
          j % 3 ? reed : sedge,
          1.23,
          0.84,
          0.13,
          0.06,
        )
      }
    }
  }
  return { bed, reeds }
}

// The ordinary meadow strips break at the bridge. Leave short, mown
// gaps at the two signs, the counter and the join with the rising ramp.
export function banks(site: Places) {
  const edges = new Batch(true, 7400)
  const rand = seeded(31419)
  for (const [from, to, side] of [
    [31125, 31265, 1],
    [31142, 31234, -1],
    [31272, 31290, 1],
    [31352, 31410, 1],
    [31345, 31376, -1],
    [31424, 31429, 1],
    [31490, 31560, 1],
    [31512, 31542, -1],
  ]) {
    for (let s = from; s < to; s += 0.24) {
      const size = Math.min(1, (s - from) / 4, (to - s) / 7)
      const wave = 0.47 + 0.23 * Math.sin(s * 0.42) + 0.18 * Math.sin(s * 0.15)
      if (rand() > wave + 0.26) continue
      const d = (side < 0 && s > 31431 ? 7.38 : 4.53) + rand() ** 2 * 2.7
      const p = site.at(s, d * side)
      const a = p.angle + rand() * 2.85
      const w = 0.43 + rand() * 0.45
      spray(
        edges,
        3,
        p.x,
        p.y - 0.075,
        p.z,
        Math.cos(a) * w,
        Math.sin(a) * w,
        0.15 + size * (0.26 + rand() * 0.43) * (0.65 + 0.45 * wave),
        rand() < 0.21 ? sedge : green,
        0.85 + rand() * 0.51,
        0.77,
        0.07,
        -0.04,
      )
    }
  }
  return edges
}
