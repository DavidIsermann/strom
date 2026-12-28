import { expect, it } from 'vitest'
import { eastBank, overpasses, westBank } from '../paderborn-course'
import { circuits } from '../world/course'
import { offset, Path } from '../world/path'
import grid from './relief.json'
import { createField } from './field'

const course = circuits.haxterberg
const { ground } = createField(course, grid)
const alme = new Path(
  eastBank.map((p, i) => ({ x: (p.x + westBank[i].x) / 2, z: (p.z + westBank[i].z) / 2, y: p.y })),
  false,
)

it.each([15211.28, 19089.55])('keeps the river open under the cycle bridge at %i m', (at) => {
  const bike = course.at(at)
  const crossing = alme.project(bike)
  expect(crossing.separation).toBeLessThan(0.1)
  expect(course.viaduct(at)).toBe(true)
  for (let d = -7; d <= 7; d++) {
    const p = alme.position(crossing.distance + d)
    expect(ground(p.x, p.z)).toBeLessThan(p.y - 0.4)
    expect(p.y).toBeLessThan(bike.y - 1)
  }
})

it('supports the road along the river right up to each abutment', () => {
  let gap = 0
  for (let s = 15000; s <= 19200; s += 0.5) {
    if (course.viaduct(s)) continue
    for (const r of [-2, 0, 2]) {
      const p = offset(course.at(s), r)
      gap = Math.max(gap, p.y - ground(p.x, p.z))
    }
  }
  expect(gap).toBeLessThan(0.15)
})

it('follows the surveyed motorway bridges beyond the cycling crossings to their abutments', () => {
  for (const [i, lengths] of [
    [585, 166],
    [120, 175],
  ].entries()) {
    const { at, axes } = overpasses[i]
    const approach = course.at(at)
    const deck = axes[0]
    const hit = deck.project(approach)
    expect(hit.separation).toBeLessThan(6)
    expect(Math.abs(hit.distance - lengths[0])).toBeLessThan(2)
    expect(Math.abs(deck.length - hit.distance - lengths[1])).toBeLessThan(2)
    for (const axis of axes) {
      const crossing = axis.project(approach)
      const rise = axis.at(crossing.distance).y - approach.y
      expect(Math.abs(rise - [35, 14][i])).toBeLessThan(1)
      for (const p of [axis.at(0), axis.at(axis.length)]) expect(p.y - ground(p.x, p.z)).toBeLessThan(12)
    }
  }
})
