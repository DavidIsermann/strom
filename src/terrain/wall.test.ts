import { expect, it } from 'vitest'
import { groundSampler } from './field'
import { rhine } from './grid'
import { cutWall } from './wall'

it('cuts even a diagonal crossing at the toe and leaves lower ground and the upper landing alone', () => {
  const grid = { ...rhine, X: -8, Z: -8, W: 16, H: 16, stride: 17, vertices: 17 ** 2 }
  const heights = new Int16Array(grid.vertices).fill(800)
  const ground = groundSampler(heights, grid)
  const wall = [
    { x: 4.05, z: -4, y: 5 },
    { x: -3.95, z: 4, y: 5 },
  ]
  heights[8 * grid.stride + 8] = 420
  cutWall(heights, grid, wall)
  expect(ground(0, 0)).toBe(4.2)
  expect(ground(1, 1)).toBeCloseTo(4.84)
  expect(ground(2, 2)).toBe(8)
  expect(ground(-2, -2)).toBeCloseTo(4.84)
  expect(ground(-3, -3)).toBe(8)
  expect(ground(4, -8)).toBe(8)
  for (let i = -40; i <= 40; i++) expect(ground(0.05 - i / 10, i / 10)).toBeLessThan(4.9)
})
