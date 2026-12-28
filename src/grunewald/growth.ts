import { Vector3 } from 'three'
import { random, type Limb, type Spray, type TreeForm } from '../trees/forms'
import type { Species } from './plan'

export const species: readonly Species[] = ['K', 'K', 'L', 'L', 'B', 'S']
export interface Model extends TreeForm {
  species: Species
  diameter: number
}

const step = (p: Vector3, bearing: number, reach: number, up: number) =>
  new Vector3(p.x + Math.cos(bearing) * reach, p.y + up, p.z + Math.sin(bearing) * reach)

// A loose multi-stemmed shrub. Forks on the outside bend under their
// foliage. Shorter shoots fill the lower crown without a level hedge top.
function shrub(): Model {
  const limbs: Limb[] = [],
    sprays: Spray[] = []
  const rand = random(3947)
  const base = new Vector3(0, -0.08, 0)
  for (let i = 0; i < 9; i++) {
    const a = 2.4 * i + rand() * 0.54
    const radius = 0.27 + 0.9 * rand()
    const joint = step(base, a - 0.2, radius * 0.38, 0.44 + rand() * 0.17)
    const end = step(joint, a, radius * 0.61, 1.02 - radius * 0.54 + rand() * 0.29)
    limbs.push({ path: [base, joint, end], radii: [0.034, 0.022, 0.009], sides: 4 })
    for (let k = 0; k < 4; k++) {
      const anchor = k < 2 ? joint : end
      const angle = a + [-0.78, 0.53, -0.42, 0.84][k]
      const bud = step(anchor, angle, 0.24, 0.14)
      for (let j = 0; j < 3; j++) {
        const dir = angle + [0, 1.52, -1.34][j]
        const base = j ? anchor : bud
        const reach = (0.46 + rand() * 0.41) * (j ? 0.79 : 1)
        const pitch = k < 2 ? 0.01 + rand() * 0.61 : 0.38 + rand() * 0.93
        const tip = step(base, dir, reach * Math.cos(pitch), reach * Math.sin(pitch))
        sprays.push({
          base,
          tip,
          width: reach * 1.04,
          roll: rand() * 2.57 - 1.28,
          light: 0.79 + 0.39 * rand(),
          tile: 2,
          anchor,
          lateral: j > 0,
        })
      }
    }
  }
  return { kind: 'bush', species: 'S', diameter: 0, height: 2.41, width: 4.83, limbs, sprays }
}

// Generate in metres. Near and middle use the same scaffold, down to the
// individual knots where the primary sprays emerge. The atlas projects it too.
export function model(variant: number): Model {
  const type = species[variant]
  if (type === 'S') return shrub()
  const rng = random(77143 + 313 * variant)
  const between = (lo: number, hi: number) => lo + rng() * (hi - lo)
  const pine = type === 'K'
  const birch = type === 'B'
  const oak = type === 'L'
  const height = [23, 24, 20, 19, 18][variant]
  const width = [11.5, 12.5, 16, 15, 11][variant]
  const diameter = [0.41, 0.46, 0.51, 0.45, 0.29][variant]
  const radius = diameter * 0.5
  const limbs: Limb[] = []
  const sprays: Spray[] = []

  const bend = [0.85, -1.05, 0.55, -0.65, 0.7][variant]
  const fork = [0.56, 0.49, 0.25, 0.33, 0.3][variant] * height
  const summit = height - (oak ? 5.3 : 2.45)
  const heights = [-0.52, 0.03, 0.32, 0.82, 1.65, 2.95, (2.95 + fork) * 0.5, fork]
  for (let i = 1; i <= 6; i++) heights.push(fork + ((summit - fork) * i) / 6)
  const trunk = heights.map((h) => {
    const t = Math.max(0, h) / height
    return new Vector3(
      bend * (0.78 * t + 0.18 * Math.sin(14 * t) + 0.29 * Math.sin(6 * t)) - 0.05 * Math.sin(29 * t),
      h,
      0.46 * t * Math.sin(8 * t + variant) - 0.08 * Math.sin(18 * t),
    )
  })
  const radii = heights.map(
    (y, i) =>
      radius *
      ([1.54, 1.42, 1.17, 1.05, 1][i] ??
        1 - (0.39 * y) / height - 0.45 * Math.max(0, (y - fork) / (summit - fork))),
  )
  limbs.push({ path: trunk, radii, sides: 14 })

  // Buttress ribs sink into the soil. Split ends on the old branch collars
  // are intentionally asymmetric and droop on the dry lower whorls.
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3 + between(-0.33, 0.33)
    const p = step(trunk[1], a, radius * 1.33, 0.045)
    const tip = step(trunk[1], a + 0.24, radius * between(2.2, 3.8), -0.095)
    limbs.push({ path: [trunk[2], p, tip], radii: [radius * 0.72, radius * 0.37, 0.013], sides: 6 })
  }
  for (let i = 0; i < (pine ? 15 : birch ? 6 : 4); i++) {
    const h = 2.3 + ((fork - 1.5) * (i + rng())) / (pine ? 15 : birch ? 6 : 4)
    const k = heights.findIndex((y) => y > h)
    const base = trunk[k - 1]
      .clone()
      .lerp(trunk[k], (h - heights[k - 1]) / (heights[k] - heights[k - 1]))
    const a = 2.41 * i + between(-0.8, 0.8)
    const length = radius + between(0.11, 0.38) + rng() ** 3 * (pine ? 1.12 : 0.52)
    const neck = step(base, a, radius * 1.06, 0.047)
    const tip = step(neck, a + 0.17, length - radius, between(-0.32, 0.42) * length)
    const r = between(0.033, 0.07)
    limbs.push({ path: [base, neck, tip], radii: [r * 1.72, r, r * 0.44], sides: 4 })
    if (length > 0.84) {
      const joint = tip.clone().lerp(neck, 0.44)
      limbs.push({
        path: [joint, step(joint, a + 1.23, 0.27, 0.15)],
        radii: [r * 0.69, 0.006],
        sides: 3,
      })
    }
  }

  function flush(
    joint: Vector3,
    angle: number,
    pitch: number,
    span: number,
    count: number,
    anchor: Vector3,
  ) {
    for (let i = 0; i < count; i++) {
      const lateral = i > 0
      const base = lateral ? joint.clone().lerp(anchor, between(0.04, 0.62)) : joint
      const a = angle + (lateral ? (i % 2 ? 1 : -1) * between(0.83, 1.93) : 0)
      const l = span * (lateral ? between(0.62, 0.95) : 1)
      const p = pitch + (lateral ? between(-0.74, 0.56) : 0)
      const tip = step(base, a, l * Math.cos(p), l * Math.sin(p))
      const roll = between(-1.36, 1.36)
      sprays.push({
        base,
        tip,
        width: l * (pine ? 1.28 : birch ? 0.84 : 1.19),
        roll,
        tile: pine ? (rng() < 0.54 ? 0 : 1) : birch ? 3 : 2,
        light: between(0.82, 1.17),
        anchor,
        lateral,
      })
    }
  }

  // Open whorls under a flattened pine crown, a higher pendulous birch
  // and a spreading, multi-leader oak crown with long offset elbows.
  const leaders = pine ? 12 : oak ? 9 : 11
  for (let i = 0; i < leaders; i++) {
    const level = i / (leaders - 1)
    const k = 7 + Math.round(6 * level)
    const base = trunk[k]
    const a = (i + variant) * 2.39996 + between(-0.48, 0.48)
    const reach = pine
      ? (3.17 - 1.71 * level ** 2) * between(0.68, 1.07)
      : birch
        ? (2.6 - 1.75 * level ** 2) * between(0.7, 1.1)
        : (4.48 - 2.42 * level ** 2) * between(0.79, 1.02)
    const rise = pine
      ? between(-0.33, 1.56) + 0.78 * level
      : birch
        ? between(1.54, 3.8) - 0.81 * level
        : (summit - base.y) * between(0.19, 0.89) + between(0.82, 2.43)
    const twist = (i % 2 ? 1 : -1) * between(0.22, 0.68)
    const neck = step(base, a + twist, reach * 0.25, rise * (oak ? between(0.12, 0.34) : 0.23) + 0.09)
    const elbow = step(base, a + twist * 0.45, reach * between(0.51, 0.68), rise * between(0.31, 0.67))
    const turn = step(base, a - twist * 0.29, reach * 0.82, rise * between(0.73, 0.88))
    const tip = step(base, a, reach, rise)
    const thick = (pine ? 0.081 : birch ? 0.066 : 0.158) * (1.09 - 0.44 * level)
    limbs.push({
      path: [base, neck, elbow, turn, tip],
      radii: [1.35, 1, 0.71, 0.43, 0.22].map((r) => r * thick),
      sides: 5,
    })
    for (let j = 0; j < (oak ? 5 : 3); j++) {
      const at = [elbow, tip, turn, tip, turn][j]
      const b = a + [0.9, 0.18, -1.28, 1.39, -0.22][j] + between(-0.45, 0.45)
      const run = (oak ? 1.48 : pine ? 0.85 : 0.81) * between(0.66, 1.23)
      const up = oak ? between(0.51, 1.68) : pine ? between(0.05, 0.94) : between(0.13, 1.1)
      const end = step(at, b, run, up)
      const knot = step(at, b + 0.38, run * 0.51, up * 0.38)
      const r = thick * 0.34
      limbs.push({ path: [at, knot, end], radii: [r, r * 0.59, 0.007], sides: 3 })
      const size = between(0.72, 1.17) * (pine ? 1.61 : birch ? 1.86 : 2.19)
      const pitch = pine
        ? between(0.19, 0.89)
        : birch
          ? between(-1.23, -0.52) + level ** 5
          : between(-0.14, 1.03)
      flush(end, b, pitch, size, 3, at)
      flush(knot, b + (j % 2 ? -1 : 1) * 1.48, pitch + between(-0.27, 0.39), size * 0.87, 2, at)
    }
  }
  const scale = height / Math.max(...sprays.map((s) => s.tip.y))
  // Child joints share their actual vectors with the parent.
  const points = new Set(limbs.flatMap((l) => l.path))
  for (const s of sprays) points.add(s.base).add(s.tip)
  for (const p of points) p.y *= scale
  return { kind: 'plane', species: type, height, width, diameter, limbs, sprays }
}
