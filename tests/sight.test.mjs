import { describe, it, expect } from 'vitest'
import { Scene } from 'three'
import { sightLog, startSightCheck } from '../tools/rides/sight.mjs'

const empty = () => Uint8Array.from({ length: 20 }, (_, i) => (i % 4 === 3 ? 255 : 0))

describe('sightlines in the isolated renderer', () => {
  it('distinguishes four of nine stray fragments from an opaque foreground', () => {
    const { record, report } = sightLog()
    const samples = empty()
    samples[0] = Math.round((4 / 9) * 255)
    expect(record(1070, 0.13, samples)).toBe(false)
    expect(report.blocked).toBe(0)
    samples[0] = Math.round((5 / 9) * 255)
    samples[1] = 51
    expect(record(1070.5, 0.12, samples)).toBe(true)
    expect(report.intervals[0]).toMatchObject({ at: 1070.5, hits: ['helmet'], ahead: 0.8 })
  })

  it('retains the range and the worst crop once per encounter, even across a lap end', () => {
    const { record, report } = sightLog()
    const samples = empty()
    samples[4] = 255
    expect(record(9149, 0.06, samples)).toBe(true)
    samples[16] = 255
    expect(record(9151, -0.07, samples)).toBe(false)
    expect(record(9152, -0.015, empty())).toBe(false)
    expect(record(9154, 0.01, empty())).toBe(false)
    expect(record(9156, -0.05, empty())).toBe(true)
    expect(report).toMatchObject({
      frames: 5,
      clipped: 3,
      blocked: 2,
      minEdge: -0.07,
      minEdgeAt: 9151,
      intervals: [
        { at: 9149, to: 9152, hits: ['back', 'front'], edge: -0.07 },
        { at: 9156, to: 9156, hits: [], edge: -0.05 },
      ],
    })
  })

  it('rejects a missing readback instead of counting it as a clear view', () => {
    const { record, report } = sightLog()
    expect(() => record(45, 0.2, new Uint8Array(20))).toThrow('Missing sightline')
    expect(report.frames).toBe(0)
  })

  it('restores Three callbacks even if the first draw throws or HDR is unavailable', () => {
    const original = Scene.prototype.onAfterRender
    const own = Object.hasOwn(Scene.prototype, 'onAfterRender')
    expect(() =>
      startSightCheck(() => {
        throw Error('aborted')
      }),
    ).toThrow('aborted')
    expect(Scene.prototype.onAfterRender).toBe(original)
    expect(() => startSightCheck(() => {})).toThrow('HDR')
    expect(Scene.prototype.onAfterRender).toBe(original)
    expect(Object.hasOwn(Scene.prototype, 'onAfterRender')).toBe(own)
  })
})
