import { Line3, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { atlasSize, bark, reliefGap, reliefHeight, shoots, silhouettes } from './atlas'
import { canopy, fork, forms, grow } from './forms'
import { geometry } from './geometry'

describe('tree templates', () => {
  it.each([0, 1])(
    'keeps plane %i above the path and preserves its nominal height across growth stages',
    (variant) => {
      const form = grow(variant)
      const firstBranch = form.limbs[1]!.path[0]!
      expect(firstBranch.y / form.height).toBeCloseTo(fork)
      for (const stage of ['near', 'middle'] as const) {
        const geo = geometry(form, variant, stage)
        const p = geo.getAttribute('position'),
          detail = geo.getAttribute('detail')
        for (const height of [8, 10, 15, 22]) {
          const lift = Math.max(0, 2.9 - height * fork)
          let top = 0,
            bottom = Infinity,
            lowLeaf = Infinity,
            lowBranch = Infinity
          for (let i = 0; i < p.count; i++) {
            const y = height * p.getY(i) + lift * detail.getX(i)
            top = Math.max(top, y)
            bottom = Math.min(bottom, y)
            if (detail.getY(i) >= 0) lowLeaf = Math.min(lowLeaf, y)
            if (Math.hypot(p.getX(i), p.getZ(i)) * height > 1.5) lowBranch = Math.min(lowBranch, y)
          }
          expect(bottom).toBeCloseTo(0)
          expect(top).toBeCloseTo(height, 1)
          expect(lowLeaf).toBeGreaterThan(2.9)
          expect(lowBranch).toBeGreaterThan(2.9)
        }
        geo.dispose()
      }
    },
  )

  it('connects each plane spray to real wood and the reduced spray to the simplified branch', () => {
    for (const variant of [0, 1]) {
      const { limbs, sprays } = grow(variant)
      const full = limbs.flatMap(({ path }) => path.slice(1).map((b, i) => new Line3(path[i]!, b)))
      const reduced = limbs
        .filter((l) => l.sides === 4)
        .map(({ path }) => new Line3(path[0]!, path.at(-1)!))
      const q = new Vector3()
      const touches = (p: Vector3, lines: Line3[]) =>
        lines.some((l) => l.closestPointToPoint(p, true, q).distanceToSquared(p) < 1e-10)
      expect(sprays.every((s) => touches(s.base, full))).toBe(true)
      expect(sprays.every((s) => touches(s.anchor, reduced))).toBe(true)
    }
  })

  it('shades crowded buds more strongly than open tips and bends normals away from neighbours', () => {
    const form = grow(0)
    const shoot = form.sprays[0]!
    const point = shoot.base.clone().lerp(shoot.tip, 0.64)
    const normal = new Vector3()
    const sample = canopy({ ...form, sprays: Array(12).fill(shoot) })
    const dense = sample(point, shoot.base, normal)
    const open = sample(point.clone().add(new Vector3(0, 3, 0)), point, normal)
    expect(dense).toBeLessThan(open * 0.6)
    expect(normal.length()).toBeCloseTo(1)
    expect(normal.y).toBeGreaterThan(0)
  })

  it('bounds uncut surface area and mesh cost independently of the mix of species', () => {
    const max = { near: 0, middle: 0, far: 0 }
    const triangle = new Triangle()
    forms.forEach((kind, i) => {
      const form = grow(i)
      for (const level of ['near', 'middle', 'far'] as const) {
        const geo = geometry(form, i, level)
        const ids = geo.index!.array
        const p = geo.getAttribute('position')
        const detail = geo.getAttribute('detail')
        max[level] = Math.max(max[level], ids.length / 3)
        if (level === 'far') expect(ids.length).toBe(6) // water reflection contract
        let area = 0
        for (let j = 0; j < ids.length; j += 3) {
          if (detail.getY(ids[j]!) < 0) continue
          triangle.a.fromBufferAttribute(p, ids[j]!)
          triangle.b.fromBufferAttribute(p, ids[j + 1]!)
          triangle.c.fromBufferAttribute(p, ids[j + 2]!)
          area += triangle.getArea() * form.height ** 2
        }
        expect(area).toBeGreaterThan(0)
        if (kind === 'plane') expect(area).toBeLessThan({ near: 1000, middle: 850, far: 250 }[level])
        geo.dispose()
      }
    })
    expect(24 * max.near + 80 * max.middle + 5000 * max.far).toBeLessThan(110_000)
  })

  it('keeps colour and normal tiles in one non-overlapping atlas', () => {
    const relief = silhouettes.map(([x, y, w]) => [x, y - reliefGap - reliefHeight, w, reliefHeight])
    const tiles = [...bark, ...shoots, ...silhouettes, ...relief]
    expect(atlasSize).toBeLessThanOrEqual(1536)
    tiles.forEach(([x, y, w, h], i) => {
      expect(x >= 0 && y >= 0 && x + w <= atlasSize && y + h <= atlasSize).toBe(true)
      for (const [a, b, c, d] of tiles.slice(i + 1)) {
        expect(x + w <= a || a + c <= x || y + h <= b || b + d <= y).toBe(true)
      }
    })
  })
})
