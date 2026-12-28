import { describe, expect, it } from 'vitest'
import { Telemetry } from './telemetry'
import { signalWindowMs, PowerTrace } from './signal'

describe('live power trace', () => {
  it('keeps individual observed zeroes, never infers watts from cadence or speed, and forgets them on disconnect', () => {
    const signals = new Telemetry()
    signals.trainer.ingest({ powerW: 3, speedKmh: 2.03 }, 0)
    signals.trainer.ingest({ cadenceRpm: 66 }, 250)
    signals.cadence.ingest({ powerW: 130, cadenceRpm: 67 }, 350)
    signals.trainer.ingest({ speedKmh: 3.6 }, 500)
    signals.trainer.ingest({ powerW: NaN }, 750)
    signals.trainer.ingest({ powerW: 0 }, 1000)
    signals.trainer.ingest({ powerW: 9000 }, 1250)
    expect(signals.powerTrace.view(2000)).toEqual({
      dots: [
        { age: 1000, watts: 0 },
        { age: 2000, watts: 3 },
      ],
      max: 3,
      lastMs: 1000,
      limited: false,
    })
    expect(signals.powerTrace.view(signalWindowMs).dots).toEqual([{ age: 14000, watts: 0 }])
    expect(signals.powerTrace.view(signalWindowMs + 1000).dots).toEqual([])
    signals.trainer.clear()
    expect(signals.powerTrace.view(21_000).lastMs).toBeUndefined()
  })
  it('retains a bounded recent suffix of a high rate feed in reverse order', () => {
    const trace = new PowerTrace()
    for (let i = 0; i < 1300; i++) trace.push(i, i)
    const { dots, limited, max } = trace.view(1300)
    expect(limited).toBe(true)
    expect(max).toBe(1299)
    expect(dots.length).toBeLessThan(600)
    expect(dots.every(({ watts, age }, i) => watts === 1299 - i && age === i + 1)).toBe(true)
    trace.clear()
    trace.push(1800, 7)
    expect(trace.view(1801).dots).toEqual([{ age: 1, watts: 7 }])
  })
})
