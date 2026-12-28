import { line, type Batch, type Ground, type Frame } from './batch'
import type { Front } from './fronts'
import type { Plot } from './plots'
import { hedge, shrub } from './planting'
import { avenue, dyke, type Street } from './streets'
import { seeded } from '../world/path'

function pier(g: Batch, f: Frame, x: number, stone: number, h: number) {
  g.ledge(f, x - 0.16, x + 0.16, -0.45, h + 0.45, -0.18, 0.18, stone, true)
  g.face(f, x - 0.16, x + 0.16, -0.45, h, -0.18, stone)
  g.ledge(f, x - 0.21, x + 0.21, h, 0.085, -0.216, 0.216, 0xb7afa2, true)
}

function fence(g: Batch, f: Frame, w: number, height: number, stone: number, design: number) {
  if (w < 0.45) return
  const e = w / 2
  g.ledge(f, -e, e, -0.64, 0.94, -0.12, 0.12, stone, true)
  g.face(f, -e, e, -0.64, 0.3, -0.12, stone)
  if (design % 3 === 0) {
    hedge(g, f.move(0, 0.27, 0), w, height - 0.14, design)
    return
  }
  g.ledge(f, -e, e, 0.3, 0.085, -0.155, 0.155, 0xbdb9aa)
  g.face(f, -e, e, 0.385, height, 0, 0x354040, 5, Math.round(w * 5))
  g.ledge(f, -e, e, height, 0.052, -0.04, 0.04, 0x353c3a)
  const n = Math.ceil(w / 3.3)
  for (let i = 1; i < n; i++) pier(g, f, -e + (w * i) / n, stone, height + 0.075)
}

function parcel(
  g: Batch,
  street: Street,
  ground: Ground,
  from: number,
  to: number,
  gate: number,
  door: Frame,
  seed: number,
) {
  const rand = seeded(seed)
  const width = to - from
  const full = street === avenue || street === dyke
  const wall = -street.walk - 0.48 - rand() * 0.35
  const frame = (s: number, d: number) => street.frame(s, d, ground, 0.17)
  const iron = rand() > 0.42 ? 0x39464b : 0x314337
  const stone = [0x99846c, 0x88847b, 0x7d695b, 0xb6afa4][seed % 4]
  const h = 0.93 + rand() * 0.36
  const gap = 0.92
  const f = frame(gate, wall)
  const left = gate - gap,
    right = gate + gap
  g.level = 0
  for (const [a, b] of [
    [from, left],
    [right, to],
  ]) {
    const w = b - a
    if (w < 0.25) continue
    const garden = frame((a + b) * 0.5, wall)
    const depth = full
      ? Math.min(4.5, Math.max(1.3, street.project(door.origin).separation + wall - 1.6))
      : 2.9
    // Inner terraces follow the actual terrain. An earth-coloured skirt
    // closes the visible edge when a lower front garden meets the dyke.
    const corners = [frame(a, wall), frame(b, wall), frame(b, wall - depth), frame(a, wall - depth)]
    const lawn = rand() > 0.38 ? 0x68753d : 0x556531
    g.quad(corners[0].origin, corners[1].origin, corners[2].origin, corners[3].origin, lawn, 9)
    g.quad(
      corners[0].at(0, -0.8, 0),
      corners[1].at(0, -0.8, 0),
      corners[1].origin,
      corners[0].origin,
      0x71664f,
    )
    if (w > 1.8) {
      const size = Math.min(0.91, depth * 0.34, w * 0.19)
      const plant = frame((a + b) * 0.5, wall - depth * 0.51)
      shrub(g, plant, size, seed + a)
      if (w > 4.5 && depth > 2.6) {
        const part = frame(a + w * 0.22, wall - depth * 0.43)
        shrub(g, part, 0.82, seed + b)
        if (rand() > 0.26)
          hedge(g, frame((a + b) * 0.5, wall - 0.65), w - 0.45, 0.85 + rand() * 0.92, seed)
      }
    }
    g.level = 1
    fence(g, garden, w, h, stone, seed)
  }
  g.level = 0
  const edge = frame(gate, -street.walk + 0.045)
  const paved = seed % 2 ? 0xa9a290 : 0x9a8f81
  // The garden may drop away from the raised dyke. Drape both
  // edges independently so a crest cannot swallow the footpath.
  const path = (side: number, t: number) => {
    const a = door.at(gap * side, 0.11, 0.14),
      b = f.at(gap * side, 0.035, 0)
    const x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t
    return { x, z, y: t === 1 ? b.y : ground(x, z) + 0.12 + t * 0.07 }
  }
  const pieces = Math.ceil(Math.hypot(f.origin.x - door.origin.x, f.origin.z - door.origin.z) / 1.6)
  for (let i = 0; i < pieces; i++) {
    const a = i / pieces,
      b = (i + 1) / pieces
    g.quad(path(-1, a), path(1, a), path(1, b), path(-1, b), paved, 8, 4)
  }
  g.quad(
    f.at(-gap, 0.035, 0),
    f.at(gap, 0.035, 0),
    edge.at(gap, 0.111, 0),
    edge.at(-gap, 0.111, 0),
    paved,
    8,
    4,
  )
  g.level = 1
  for (const u of [-gap, gap]) pier(g, f, u, stone, h + 0.16)
  if (seed % 4 !== 0) {
    g.face(f, -gap, gap, 0.07, h, 0.01, iron, 5, 11)
    g.ledge(f, -gap, gap, h, 0.07, -0.04, 0.04, iron)
    g.ledge(f, -0.03, 0.03, 0.075, h, -0.04, 0.045, iron)
  }
  if (full) {
    g.level = 2
    g.face(f, gap - 0.115, gap + 0.115, h - 0.25, h - 0.08, 0.19, iron)
    g.face(f, gap - 0.088, gap + 0.088, h - 0.16, h - 0.14, 0.192, 0xc0ad8e)
    if (seed % 3 === 1) g.face(f, -gap - 0.115, -gap + 0.115, h + 0.28, h + 0.46, 0.05, 0xf6ebd4, 4)
  }
}

export function garden(g: Batch, street: Street, site: Front, ground: Ground) {
  if (site.entrance < 0) return
  const { frame: f, length } = line(site.a, site.b, ground)
  const x = (length * (site.entrance + 0.5)) / site.axes
  const door = f.move(x, 0, 0)
  const from = street.project(f.origin).distance
  const to = street.project(f.at(length, 0, 0)).distance
  const gate = street.project(door.origin).distance
  parcel(g, street, ground, from + 0.04, to - 0.04, gate, door, Math.round(-site.a[0] * 15))
  return gate
}

export function forecourts(g: Batch, street: Street, ground: Ground, plots: Plot[]) {
  for (const [a, b, s, d] of plots) {
    parcel(g, street, ground, a + 0.08, b - 0.08, s, street.frame(s, -d, ground), Math.round(a * 13))
  }
}
