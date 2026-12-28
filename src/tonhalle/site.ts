import { DataTexture, DoubleSide, LinearFilter, Mesh, MeshBasicMaterial } from 'three'
import { Block, Frame, type Ground, type Point, white } from '../am-strom/mesh'
import { iron, zinc } from '../am-strom/street'
import type { Pedestrian } from '../promenade-people'
import type { Circuit } from '../world/course'
import { offset, type XYZ } from '../world/path'

export const ivory = 0xf1ecda
export const red = 0xb2242b
export const blue = 0x214668
export const basalt = 0x5d5a56

export function xyz([x, y, z]: Point): XYZ {
  return { x, y, z }
}

/** Distances count back from Burgplatz. Local +X follows the ride, +Z faces the river. */
export class Site extends Block {
  readonly lamps: { x: number; y: number; z: number }[] = []
  constructor(
    course: Circuit,
    ground: Ground,
    readonly people: Pedestrian[],
    readonly shadows: Block,
  ) {
    super(course, ground)
  }

  pavement(m: number, right: number, turn = 0) {
    const p = this.route.at(-m)
    // The existing paving slopes from the granite edging to the outer shoulder.
    const fall =
      m > 1130
        ? -0.022
        : m > 578
          ? 0.014 - ((Math.abs(right) - 2.15) * 0.049) / ((right < 0 ? 6.25 : 6.6) - 2.15)
          : 0
    const a = offset(p, right, fall)
    return new Frame(this, [a.x, a.y, a.z], Math.atan2(p.dz, p.dx) + turn)
  }

  person(f: Frame, x: number, z: number, turn: number, sitting = false) {
    this.people.push({
      ...xyz(f.p(x, 0, z)),
      heading: Math.PI - f.angle + turn,
      action: sitting ? 'sit' : 'stand',
    })
  }

  contact(f: Frame, w: number, d: number) {
    const p = (u: number, v: number) => f.p((u * w) / 2, 0.012, (v * d) / 2)
    this.shadows.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), white, [0, 0, 1024, 1024])
  }

  /** Two companions have exactly translated paths, as required by groupSpeeds. */
  walk(from: number, to: number, right: number, run = false, pair = true) {
    const count = Math.ceil(Math.abs(from - to) / 3)
    const p = this.route.at(-from)
    const line = Array.from({ length: count + 1 }, (_, i) => {
      const m = from + ((to - from) * i) / count
      return xyz(this.pavement(m, right).origin)
    })
    for (const delta of pair ? [0, 0.94] : [0]) {
      const [start, ...path] = line.map((a) => {
        const x = a.x - p.dz * delta,
          z = a.z + p.dx * delta
        const y = a.y - (from > 578 && from <= 1130 ? delta * 0.011 : 0)
        return { x, y, z }
      })
      this.people.push({ ...start, heading: 0, action: run ? 'run' : 'walk', path })
    }
  }

  seat(f: Frame, wood = false) {
    this.level = 0
    f.box(0, 0.185, 0, 2.44, 0.42, 0.49, basalt)
    f.box(0, 0.389, 0, 2.67, 0.126, 0.61, wood ? iron : 0xbeb7aa)
    if (wood)
      for (let i = -2; i <= 2; i++)
        f.box(0, 0.446, 0.113 * i, 2.71, 0.045, 0.099, i % 2 ? 0xa6663e : 0x905837)
    this.level = 1
    f.box(0, 0.317, 0, 2.52, 0.04, 0.535, 0x443f39)
    this.contact(f, 3.8, 1.36)
    this.person(f, -0.49, 0.045, 0.29, true)
    this.person(f, 0.52, 0.025, -0.43, true)
    this.level = 0
  }
}

/** All short-range occlusion footprints in one transparent pass, even with no sun. */
export function contactMesh(block: Block) {
  const n = 48,
    data = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(((i + 0.5) * 2) / n - 1, ((j + 0.5) * 2) / n - 1)
      data[4 * (j * n + i) + 3] = Math.round(139 * Math.max(0, 1 - r * r) ** 2)
    }
  const map = new DataTexture(data, n, n)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  const mesh = new Mesh(
    block.build().geometry,
    new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.geometry.setDrawRange(0, mesh.geometry.index!.count)
  mesh.name = 'Tonhallenufer · Bodenkontakt'
  return mesh
}

export function pennant(f: Frame, height: number, w: number, h: number, colors: number[]) {
  const b = f.block
  b.level = 0
  f.drum(0, 0, 0, 0.032, height + 0.08, zinc, 6)
  f.drum(0, height + 0.06, 0, 0.054, 0.084, 0xd5ae71, 7, 0.035)
  const point = (i: number, j: number) => {
    const u = i / 12,
      v = j / colors.length
    return f.p(
      w * u,
      height - v * h - u * u * 0.34 + 0.05 * Math.sin(u * 7 - v),
      u * 0.155 * Math.sin(10 * u - 1.6 * v) + 0.19 * u,
    )
  }
  for (let i = 0; i < 12; i++)
    colors.forEach((c, j) => {
      b.quad(point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), point(i, j), c)
    })
}
