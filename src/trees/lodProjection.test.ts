import { Line3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { atlasSize, shoots } from './atlas'
import { TreeLayout } from './progression'
import { grow } from './forms'
import { geometry } from './geometry'
import { compare, paintShoots, project, type View } from './lodProjection'

// Heights of plane trees that change level beside the Bilk harbour crane, lap
// metres 1210 to 1310. Keep the original close-up test distances.
const species = [
  { name: 'plane 0', variant: 0, heights: [14.3, 10.6], before: { difference: 0.234, flipped: 6.4 } },
  { name: 'plane 1', variant: 1, heights: [16.3, 10.8], before: { difference: 0.248, flipped: 9.8 } },
]
const views: View[] = [
  [38, 1.9, 0.2],
  [38, 1.9, 2.3],
  [45, 1.9, 1.2],
  [45, 1.9, 3.3],
  [43, 3.4, 4.4],
  [43, 12, 5.4],
  [55, 2.4, 3.8],
  [66, 2, 1.8],
].map(([distance, eye, azimuth]) => ({ distance: distance!, eye: eye!, azimuth: azimuth! }))

describe('change between near and middle trees', () => {
  const models = species.map(({ variant }) => grow(variant))
  const brushes = paintShoots([0, 1, 2, 3].map(grow))

  it('keeps painted leaves inside the triangle and diamond outlines at both levels', () => {
    for (const level of ['near', 'middle'] as const) {
      const covered = new Set<string>()
      for (const variant of [0, 2, 3]) {
        const layout = new TreeLayout()
        const geo = geometry(grow(variant), variant, level, layout)
        const uv = geo.getAttribute('uv')
        for (const [spray, { start, count }] of layout.leaves) {
          const key = spray.tile + '-' + count
          if (covered.has(key)) continue
          covered.add(key)
          const { data, size } = brushes[spray.tile][0]
          const [x, y, w, h] = shoots[spray.tile]
          // Convert the emitted UVs back to pixels of the painted shoot.
          const ring = (count === 3 ? [0, 1, 2] : [0, 1, 3, 2]).map((i) => [
            ((uv.getX(start + i) * atlasSize - x) * size) / w,
            (((1 - uv.getY(start + i)) * atlasSize - y) * size) / h,
          ])
          const edges = ring.map(([x0, y0], k) => {
            const [x1, y1] = ring[(k + 1) % count]
            const length = Math.hypot(x1 - x0, y1 - y0)
            return { x0, y0, nx: (y1 - y0) / length, ny: (x0 - x1) / length }
          })
          let total = 0,
            clipped = 0
          for (let j = 0; j < size; j++)
            for (let i = 0; i < size; i++) {
              const opacity = data[2 * (j * size + i) + 1]
              if (opacity < 0.05) continue
              total += opacity
              for (const { x0, y0, nx, ny } of edges) {
                // Reserve two texels for the filter footprint at the cut.
                if ((i + 0.5 - x0) * nx + (j + 0.5 - y0) * ny < 2) {
                  clipped += opacity
                  break
                }
              }
            }
          expect(clipped / total, level + ' brush ' + key).toBeLessThan(0.005)
        }
        geo.dispose()
      }
      expect(covered.size).toBe(6)
    }
  })

  it.each(species)('keeps clumps, density and light of $name', ({ name, variant, heights, before }) => {
    const near = geometry(models[variant]!, variant, 'near')
    const middle = geometry(models[variant]!, variant, 'middle')
    const mean = { overlap: 0, difference: 0, density: 0, flipped: 0, largest: 0, light: 0 }
    const keys = Object.keys(mean) as (keyof typeof mean)[]
    for (const height of heights)
      for (const view of views) {
        const result = compare(
          project(near, height, view, brushes),
          project(middle, height, view, brushes),
        )
        for (const key of keys) mean[key] += result[key] / (heights.length * views.length)
      }
    console.info(name, Object.fromEntries(keys.map((key) => [key, +mean[key].toFixed(3)])))
    // `before` holds the result of the four separate shoots per branch.
    expect(mean.difference).toBeLessThan(before.difference * 0.6)
    expect(mean.flipped).toBeLessThan(before.flipped * 0.34)
    expect(mean.overlap).toBeGreaterThan(0.79)
    expect(mean.density).toBeGreaterThan(0.93)
    expect(mean.density).toBeLessThan(1.04)
    expect(mean.light).toBeGreaterThan(0.9)
    expect(mean.light).toBeLessThan(1.05)
    near.dispose()
    middle.dispose()
  })

  it.each(species)('roots every group of $name on its branch within the old budget', ({ variant }) => {
    const form = models[variant]!
    const layout = new TreeLayout()
    const geo = geometry(form, variant, 'middle', layout)
    const { position, detail } = geo.attributes
    expect(geo.index!.count / 3).toBe(606)
    const root = new Vector3()
    const stem = new Line3()
    expect(layout.leaves.size).toBe(form.sprays.length)
    for (const shoot of form.sprays) {
      const { start } = layout.leaves.get(shoot)!
      root.fromBufferAttribute(position!, start).multiplyScalar(form.height)
      if (!shoot.lateral) {
        expect(root.distanceTo(shoot.anchor)).toBeLessThan(1e-4)
        stem.start.copy(root)
        stem.end.fromBufferAttribute(position!, start + 1)
        stem.end
          .lerp(new Vector3().fromBufferAttribute(position!, start + 2), 0.5)
          .multiplyScalar(form.height)
      } else {
        const p = stem.closestPointToPoint(shoot.base, true, new Vector3())
        expect(root.distanceTo(p)).toBeLessThan(1e-4)
      }
      expect(detail!.getY(start)).toBe(0)
    }
    geo.dispose()
  })
})
