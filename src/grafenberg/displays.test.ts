import { expect, it } from 'vitest'
import { oldTown } from '../margareta/streets'
import { Masonry, shop, showcase, Wall } from '../twin/relief'
import { course } from './site.fixture'

it('varies the displays only in the Benderstraße run, keeping one finish per front', () => {
  const layouts = new Set<number>()
  let fronts = 0,
    panes = 0
  for (const {
    edge: [x, z, a, b],
    decorate,
  } of oldTown.walls) {
    const { distance } = course.project({ x: (x + a) / 2, z: (z + b) / 2 })
    const here = distance >= 8350 && distance <= 8690
    const width = Math.hypot(a - x, b - z)
    const batch = new Masonry(oldTown.reveal)
    decorate(new Wall(batch, x, z, (a - x) / width, (b - z) / width, width, () => [0, 0]))
    const kinds = new Set<number>()
    for (let i = 0; i < batch.surface.length; i += 12) {
      const kind = Math.floor(batch.surface[i + 2])
      if (kind !== shop && kind < showcase) continue
      expect(kind >= showcase).toBe(here)
      if (!here) continue
      kinds.add(kind)
      layouts.add(kind)
      panes++
    }
    if (kinds.size) {
      expect(kinds.size).toBe(1)
      fronts++
    }
  }
  expect(fronts).toBe(18)
  expect(panes).toBe(35)
  expect(layouts.size).toBe(4)
})

it('preserves the reveal and distant light while encoding the pane aspect in the existing UVs', () => {
  function window(type: number) {
    const batch = new Masonry(oldTown.reveal)
    const wall = new Wall(batch, 5719.87, -892.67, 1, 0, 20, () => [0, 0])
    wall.window(5, 40.71, 9.71, 2.56, 0x3f5154, type)
    return { batch, openings: wall.openings }
  }
  const original = window(shop)
  const { batch, openings } = window(showcase)
  expect(openings).toHaveLength(1)
  expect(openings).toEqual(original.openings)
  expect(batch.positions).toEqual(original.batch.positions)
  expect(batch.indices).toEqual(original.batch.indices)
  for (let i = 0; i < 8; i += 2) {
    expect(batch.uv[i]).toBe(original.batch.uv[i])
    const ratio = batch.uv[i + 1] / 65535
    expect(ratio / (1 - ratio)).toBeCloseTo(9.71 / 2.56, 3)
  }
})
