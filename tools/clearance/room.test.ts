import { BoxGeometry, Group, Mesh } from 'three'
import { expect, it } from 'vitest'
import { Path } from '../../src/world/path'
import { lateralRoom } from './room'

it('measures both sides including wind, transformed obstacles, multiple hits and the road grade', () => {
  const path = new Path(
    [
      { x: 0, y: 0, z: 0 },
      { x: 8, y: 4, z: 0 },
      { x: 16, y: 4, z: 0 },
    ],
    false,
  )
  const scan = lateralRoom(path)
  function post(x: number, y: number, z: number) {
    const support = new Mesh(new BoxGeometry(0.1, 0.22, 0.1))
    support.position.set(x, y, z)
    return support
  }
  const bank = new Group()
  bank.position.y = 2
  // At x=4, the road is two metres higher than at the start of this edge.
  bank.add(post(4, 1, -3.6), post(4, 1, -2.36), post(5, 1.3, 1.85), post(4, -2, 1.0))
  scan.observe(bank)
  expect(scan.bins[0]).toEqual([0, 2.25, 1.75])
  expect(scan.bins[1].slice(1)).toEqual([4, 4])
  scan.observe(post(11, 5.1, -2.16), undefined, true)
  expect(scan.bins[1].slice(1)).toEqual([1.75, 4])
})
