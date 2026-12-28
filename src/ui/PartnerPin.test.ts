import { describe, expect, it } from 'vitest'
import { partnerBearing, partnerOffset } from './PartnerPin'

const centre = { x: 109, y: 72 }
describe('companion on the two maps', () => {
  it('keeps an unobstructed fix and separates two coincident positions from a finish pennant', () => {
    expect(partnerOffset(60, 12, centre, undefined, 218, 144)).toEqual({ dx: 0, dy: 0 })
    for (const goal of [undefined, centre, { x: 132, y: 73 }, { x: 114, y: 89 }]) {
      const { dx, dy } = partnerOffset(centre.x, centre.y, centre, goal, 218, 144)
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(22)
      if (goal) {
        const x = centre.x + dx - goal.x,
          y = centre.y + dy - goal.y
        expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(19)
        expect(x > -12 && x < 27 && y > -36 && y < 0).toBe(false)
      }
    }
  })
  it('keeps the second rider visible next to clamped or flipped flags and a close finish', () => {
    const flags = [
      [0, 0, 102, 30],
      [42, 30, 47, 53],
      [48, 73, 212, 108],
    ] as const
    for (let x = 14; x < 223; x += 8) {
      for (let y = 12; y <= 130; y += 6) {
        const { dx, dy } = partnerOffset(x, y, { x: 44, y: 53 }, { x: 103, y: 55 }, 238, 154, flags)
        const px = x + dx,
          py = y + dy
        expect(px >= 10 && px <= 228 && py >= 10 && py <= 144).toBe(true)
        expect(Math.hypot(px - 44, py - 53)).toBeGreaterThanOrEqual(22)
        expect(Math.hypot(px - 103, py - 55)).toBeGreaterThanOrEqual(19)
        for (const [left, top, right, bottom] of flags)
          expect(Math.max(left - px, px - right, top - py, py - bottom)).toBeGreaterThanOrEqual(11)
      }
    }
    expect(partnerOffset(190, 44, centre, undefined, 238, 154, flags)).toEqual({ dx: 0, dy: 0 })
  })
  it('only uses a bearing outside the inset and points to the companion, not in their heading', () => {
    expect(partnerBearing({ x: 60, y: -40 }, { x: 12, y: -1 }, 218, 144)).toBeNull()
    expect(partnerBearing({ x: 210, y: -4 }, { x: 0, y: -4 }, 218, 144)).toMatchObject({ angle: 90 })
    for (let i = 0; i < 360; i += 2) {
      const theta = (i * Math.PI) / 180
      const rider = { x: Math.cos(theta) * 11, y: Math.sin(theta) * 11 }
      const other = { x: rider.x + Math.sin(theta) * 231, y: rider.y - Math.cos(theta) * 231 }
      const { x, y, angle } = partnerBearing(other, rider, 218, 144)!
      expect(Math.sin(((angle - i) * Math.PI) / 360)).toBeCloseTo(0)
      expect(Math.abs(x)).toBeLessThan(100)
      expect(Math.abs(y)).toBeLessThan(64)
      expect(x > 35 && y < -22).toBe(false)
      expect(x < -61 && y > 43).toBe(false)
    }
  })
})
