import { expect, it } from 'vitest'
import { anchor } from '../../src/quayside/profile'
import { circuits } from '../../src/world/course'
import { kinds } from '../../src/world/lamplight'
import { offset } from '../../src/world/path'
import type { Lamp } from './model'
import { ahead, expected, wallFace } from './places'

const lamp = (x: number, z = 0): Lamp => ({ x, y: 6, z, kind: kinds.street })
const wall = { x: 0, y: 2, z: 0 }
const river = { x: 1, y: 0, z: 0 }
const city = { x: -1, y: 0, z: 0 }

it('expects no light on a wall from the lamps behind it', () => {
  const behind = lamp(-1.1)
  expect(expected(behind, [behind], wall, river)).toBe('dunkel')
  expect(expected(behind, [behind], wall, city)).toBe('licht')
  expect(expected(behind, [behind], wall, { x: 0, y: 1, z: 0 })).toBe('licht')
  expect(expected(behind, [behind, lamp(-1.1, 4)], wall, river)).toBe('dunkel')
})

it('makes no claim where another lamp or the edge of the globe may shine', () => {
  const behind = lamp(-1.1)
  const front = lamp(3)
  expect(expected(behind, [behind, front], wall, river)).toBeUndefined()
  expect(expected(front, [behind, front], wall, river)).toBe('licht')
  const flush = lamp(-0.1)
  expect(expected(flush, [flush], wall, river)).toBeUndefined()
  const far = lamp(-11)
  expect(expected(far, [far], wall, river)).toBeUndefined()
})

it('turns the flood wall towards the river along the whole clip', () => {
  const course = circuits.city
  for (let m = 690; m < 780; m += 5) {
    const { p, n } = wallFace(course, m, 2)
    const at = course.at(m, 4.4)
    expect(Math.hypot(n.x, n.z)).toBeCloseTo(1, 6)
    // The route runs in front of the wall, the lamps stand 1.1 m behind it.
    expect(ahead(at, p, n)).toBeGreaterThan(5)
    expect(ahead(offset(at, anchor(at).wall - 1.1), p, n)).toBeLessThan(-1)
  }
})
