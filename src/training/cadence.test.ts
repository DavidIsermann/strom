import { describe, expect, it } from 'vitest'
import { development, pedalSpeed, standardGearing } from './cadence'

describe('animation speed without invented telemetry', () => {
  const visual = (speedKmh: number, powerW: number) =>
    pedalSpeed({ speedKmh, powerW }, 10, standardGearing)
  it('projects wheel revolutions through a known gear, even below walking speed', () => {
    expect(development(standardGearing)).toBeCloseTo(6.19118)
    expect(visual(2, 3)).toBeCloseTo(5.38)
    expect(visual(5.2, 7)).toBeCloseTo(14.0, 1)
    expect(visual(30, 190)).toBeCloseTo(80.76)
    expect(
      pedalSpeed({ speedKmh: 18, powerW: 80 }, 0, { frontTeeth: 40, rearTeeth: 20, wheelMm: 2000 }),
    ).toBe(75)
  })
  it('keeps an estimate from the trainer plausible at a crawl, but never a reported cadence', () => {
    const slow = (powerW: number, worldMps: number, cadenceRpm?: number) =>
      pedalSpeed({ speedKmh: 20, powerW, cadenceRpm }, worldMps, standardGearing)
    const free = slow(200, 10)
    expect(free).toBeCloseTo(53.84)
    expect(slow(1, 0.63)).toBeCloseTo(14.5, 1)
    expect(slow(5, 1.38)).toBeCloseTo(31.8, 1)
    expect(slow(12, 1.35)).toBeCloseTo(31.2, 1)
    expect(slow(5, 3)).toBe(free)
    expect(slow(120, 0.3)).toBe(free)
    // Before the ride the sensor check still shows what the trainer's wheel gives.
    expect(slow(5, 0)).toBe(free)
    for (const watts of [0, 1, 5, 12, 120])
      for (const reported of [0, 55, 96]) expect(slow(watts, 0.3, reported)).toBe(reported)
  })
  it('allows the virtual wheel to coast and respects a measured zero', () => {
    expect(visual(20, 0)).toBe(0)
    expect(visual(0, 5)).toBe(0)
    expect(pedalSpeed({ speedKmh: 15 }, 10, standardGearing)).toBe(0)
    expect(pedalSpeed({ cadenceRpm: 0, powerW: 9, speedKmh: 12 }, 7, standardGearing)).toBe(0)
    expect(pedalSpeed({ cadenceRpm: 96, powerW: 0 }, 7, standardGearing)).toBe(96)
    expect(pedalSpeed({ powerW: 4 }, 14, standardGearing)).toBeLessThan(20)
    expect(pedalSpeed({ powerW: 220 }, 0, standardGearing)).toBe(0)
  })
})
