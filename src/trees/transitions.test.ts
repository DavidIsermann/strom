import { Vector4 } from 'three'
import { describe, expect, it } from 'vitest'
import { shrubScale } from '../grunewald/geometry'
import { shrubDistanceScale } from './geometry'
import { forest, port, rhine, treeTransitions } from './transitions'
import { random } from './forms'

const budgets = [
  { title: 'Krefeld', shrub: 1, ...port },
  { title: 'Rhein', shrub: shrubDistanceScale, ...rhine },
  { title: 'Havel', shrub: shrubScale, ...forest },
]

describe.each(budgets)('tree transitions on the $title', ({ step, shrub, near, middle }) => {
  it('keeps the active batch sufficient and follows every frame, including turns and rank ties', () => {
    const ranges = new Vector4()
    const bands = treeTransitions(ranges, step * shrub, near, middle)
    const rng = random(1105)
    const points = Array.from({ length: 680 }, (_, i) => ({
      plant: { x: (rng() - 0.5) * 112 + 40, z: (rng() - 0.5) * 130 },
      scale: i % 5 === 0 ? shrub : 1,
      d: 0,
    }))
    let cx = -Infinity,
      cz = -Infinity
    let mask: ReturnType<typeof bands.select> | undefined
    let mismatch = 0,
      uncovered = 0,
      speed = 0,
      overBudget = 0
    let last: Vector4 | undefined
    let px = 0,
      pz = 0
    for (let i = 0; i < 1150; i++) {
      const x = -62 + 0.127 * i,
        z = 10 * Math.sin(x * 0.16)
      const advance = Math.hypot(x - px, z - pz)
      const d = (p: (typeof points)[number]) => Math.hypot(x - p.plant.x, z - p.plant.z) * p.scale
      if (!mask || Math.hypot(x - cx, z - cz) >= step) {
        cx = x
        cz = z
        for (const p of points) p.d = d(p)
        const sorted = points.filter((p) => p.d < bands.outer).sort((a, b) => a.d - b.d)
        mask = bands.select(sorted, x, z)
        const n = sorted.filter((p) => p.d < mask!.nearEnd).length
        const m = sorted.filter((p) => p.d < mask!.middleEnd && p.d >= mask!.middleStart).length
        overBudget = Math.max(overBudget, n - near.count, m - middle.count)
      } else bands.update(x, z)
      // Independent, full ranking including the candidates beyond the cached neighbourhood.
      const all = points.map(d)
      for (let j = 0; j < points.length; j++) {
        const { d: atBuild } = points[j]
        if (all[j] < ranges.y && !(atBuild < mask.nearEnd)) uncovered++
        if (
          all[j] >= ranges.y &&
          all[j] < ranges.w &&
          !(atBuild >= mask.middleStart && atBuild < mask.middleEnd)
        )
          uncovered++
        if (all[j] > ranges.z && !(atBuild >= mask.farStart)) uncovered++
      }
      all.sort((a, b) => a - b)
      for (const [b, r] of [
        [near, ranges.y],
        [middle, ranges.w],
      ] as const) {
        const full =
          all.slice(b.count - 2, b.count + 1).reduce((s, v) => s + Math.min(b.radius, v), 0) / 3
        mismatch = Math.max(mismatch, Math.abs(Math.max(0, full - 2 * shrub * step) - r))
      }
      if (last) {
        const delta = ranges.clone().sub(last).toArray()
        for (const v of delta) speed = Math.max(speed, Math.abs(v) / advance)
      }
      last = ranges.clone()
      px = x
      pz = z
    }
    expect(mismatch).toBeLessThan(1e-8)
    expect(overBudget).toBe(0)
    expect(uncovered).toBe(0)
    // The boundary cannot move faster than the fastest object. No single-frame
    // jump at the point where a new grid cell or set of instances is adopted.
    expect(speed).toBeLessThanOrEqual(shrub + 1e-7)
  })

  it('handles coincident stems, empty sites, and a discontinuous course seek', () => {
    const ranges = new Vector4()
    const bands = treeTransitions(ranges, step * shrub, near, middle)
    for (const n of [0, 1, 1 + near.count, 1 + middle.count, 5000, 0]) {
      const group = Array.from({ length: n }, () => ({ plant: { x: 0, z: 0 }, d: 0, scale: 1 }))
      const mask = bands.select(group, 0, 0)
      expect(ranges.x).toBeLessThan(ranges.y)
      expect(ranges.z).toBeLessThan(ranges.w)
      expect(ranges.x).toBeLessThanOrEqual(ranges.z)
      expect(ranges.y).toBeLessThanOrEqual(ranges.w)
      expect(ranges.toArray().every(Number.isFinite)).toBe(true)
      if (n > middle.count) expect(mask.farStart).toBeLessThan(0)
      if (!n) expect(ranges.w).toBeCloseTo(middle.radius - 2 * step * shrub)
    }
  })
})
