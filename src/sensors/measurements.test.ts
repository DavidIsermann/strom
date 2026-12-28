import { describe, expect, it } from 'vitest'
import {
  createCscCadenceParser,
  createCyclingPowerParser,
  parseHeartRateMeasurement,
  parseIndoorBikeData,
} from './measurements'

// Keep a non-zero byteOffset. A characteristic can expose a slice of a buffer.
function packet(...bytes: number[]) {
  const buffer = Uint8Array.of(0xff, ...bytes, 0xff)
  return new DataView(buffer.buffer, 1, bytes.length)
}

describe('FTMS / Indoor Bike Data 0x2AD2', () => {
  it('decodes little-endian speed, half revolutions per minute and signed watts', () => {
    expect(parseIndoorBikeData(packet(0x44, 0, 0x39, 0x0c, 181, 0, 0xfa, 0xff))).toStrictEqual({
      speedKmh: 31.29,
      cadenceRpm: 90.5,
      powerW: -6,
    })
    expect(parseIndoorBikeData(packet(0x44, 0, 0, 0, 0, 0, 0, 0))).toStrictEqual({
      speedKmh: 0,
      cadenceRpm: 0,
      powerW: 0,
    })
  })

  it.each([[7], [70, 0]].map((resistance) => ({ resistance })))(
    'skips optional fields with resistance bytes $resistance',
    ({ resistance }) => {
      const data = packet(
        0xfe,
        0x1f,
        0xc4,
        0x09,
        0x30,
        0x08, // flags, speed, average speed
        180,
        0,
        160,
        0,
        1,
        2,
        3,
        ...resistance,
        0x2c,
        1,
        0xfa,
        0, // instantaneous and average power
        10,
        0,
        32,
        3,
        5,
        151,
        70,
        60,
        0,
        30,
        0, // energy, HR, MET, times
      )
      expect(parseIndoorBikeData(data)).toStrictEqual({
        speedKmh: 25,
        powerW: 300,
        cadenceRpm: 90,
        heartRateBpm: 151,
      })
    },
  )

  it('reports individual fragments without filling in missing fields or substituting averages', () => {
    expect(parseIndoorBikeData(packet(0x45, 0, 160, 0, 210, 0))).toStrictEqual({
      cadenceRpm: 80,
      powerW: 210,
    })
    expect(parseIndoorBikeData(packet(0x00, 2, 0xe8, 3, 130))).toStrictEqual({
      speedKmh: 10,
      heartRateBpm: 130,
    })
    expect(parseIndoorBikeData(packet(0x8b, 0, 1, 2, 3, 4, 5, 6))).toBeUndefined()
  })

  it('accepts a VANRYSEL-HT extension exclusively on the observed field layout and preserves zero', () => {
    const trailer = [151, 0, 0, 0, 0, 0, 28, 0, 232, 3]
    const normal = packet(0x40, 0, 235, 0, 4, 0, ...trailer)
    expect(parseIndoorBikeData(normal, 'VANRYSEL-HT-Test')).toStrictEqual({ speedKmh: 2.35, powerW: 4 })
    expect(parseIndoorBikeData(normal, 'Other')).toBeUndefined()
    expect(parseIndoorBikeData(normal)).toBeUndefined()
    expect(parseIndoorBikeData(packet(0x40, 0, 0, 0, 0, 0, ...trailer), 'VanRysel-HT')).toStrictEqual({
      speedKmh: 0,
      powerW: 0,
    })
    expect(
      parseIndoorBikeData(packet(0x40, 0, 0, 0, 0, 0, ...trailer.slice(1)), 'VANRYSEL-HT-Test'),
    ).toBeUndefined()
    expect(
      parseIndoorBikeData(packet(0x44, 0, 0, 0, 0, 0, ...trailer), 'VANRYSEL-HT-Test'),
    ).toBeUndefined()
  })

  it('ignores malformed, incomplete and unavailable data', () => {
    const bytes = [0x44, 0x0b, 0, 0, 160, 0, 90, 0, 1, 2, 3, 4, 5, 140, 10, 0]
    for (let i = 0; i < bytes.length; i++) {
      expect(parseIndoorBikeData(packet(...bytes.slice(0, i)))).toBeUndefined()
    }
    expect(parseIndoorBikeData(packet(0x44, 2, 255, 255, 255, 255, 255, 127, 255))).toBeUndefined()
    expect(parseIndoorBikeData(packet(0x20, 0, 0, 0))).toBeUndefined()
    expect(parseIndoorBikeData(packet(0, 0, 0, 0, 0))).toBeUndefined()
  })
})

describe('CPS / Cycling Power Measurement 0x2A63', () => {
  it('keeps power-only measurements free of synthetic cadence or speed', () => {
    const parse = createCyclingPowerParser()
    expect(parse(packet(0, 0, 0xf0, 0xff))).toStrictEqual({ powerW: -16 })
    expect(parse(packet(0x10, 0, 0, 0, 1, 2, 3, 4, 5, 6))).toStrictEqual({ powerW: 0 })
  })

  it('finds the crank after optional fields and handles both uint16 counters wrapping', () => {
    const parse = createCyclingPowerParser()
    const frame = (turns: number, time: number) =>
      packet(
        0x7f,
        0x1f,
        44,
        1,
        100,
        12,
        0,
        1,
        2,
        3,
        4,
        5,
        6,
        turns & 255,
        turns >> 8,
        time & 255,
        time >> 8,
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12,
        13,
      )
    expect(parse(frame(65534, 65000), 0)).toStrictEqual({ powerW: 300 })
    expect(parse(frame(1, 1512), 2000)).toStrictEqual({ powerW: 300, cadenceRpm: 90 })
    expect(parse(frame(1, 1512), 2100)).toStrictEqual({ powerW: 300 })
  })

  it('does not refresh old cadence while coasting or span long gaps and counter resets', () => {
    const parse = createCyclingPowerParser()
    const frame = (turns: number, highByte: number) => packet(0x20, 0, 50, 0, turns, 0, 0, highByte)
    parse(frame(12, 0), 0)
    expect(parse(frame(13, 4), 1000)?.cadenceRpm).toBe(60)
    expect(parse(frame(13, 4), 64_500)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(14, 8), 66_000)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(15, 8), 66_500)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(0, 12), 67_000)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(1, 16), 68_000)?.cadenceRpm).toBe(60)
  })

  it('does not use a partial counter change to time the next revolution', () => {
    const parse = createCyclingPowerParser()
    const frame = (turns: number, highByte: number) => packet(0x20, 0, 50, 0, turns, 0, 0, highByte)
    parse(frame(10, 0), 0)
    expect(parse(frame(10, 2), 500)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(11, 4), 1000)).toStrictEqual({ powerW: 50, cadenceRpm: 60 })
    expect(parse(frame(12, 4), 1500)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(13, 8), 2000)).toStrictEqual({ powerW: 50, cadenceRpm: 120 })
    // A clock moving without a turn must not become the start of the next interval.
    expect(parse(frame(13, 30), 7500)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(14, 32), 8000)).toStrictEqual({ powerW: 50 })
    expect(parse(frame(15, 36), 9000)).toStrictEqual({ powerW: 50, cadenceRpm: 60 })
  })

  it('rejects truncation before changing the crank baseline', () => {
    const parse = createCyclingPowerParser()
    expect(parse(packet(0x20, 0, 30, 0, 1, 0, 0))).toBeUndefined()
    expect(parse(packet(0x20, 8, 30, 0, 1, 0, 0, 0, 0))).toBeUndefined()
    expect(parse(packet(0x20, 0, 30, 0, 2, 0, 0, 4))).toStrictEqual({ powerW: 30 })
  })
})

describe('CSC / CSC Measurement 0x2A5B', () => {
  const crank = (turns: number, ticks: number) =>
    packet(2, turns & 255, turns >> 8, ticks & 255, ticks >> 8)

  it('uses the crank clock across both uint16 rollovers, independent of delivery jitter', () => {
    const parse = createCscCadenceParser()
    expect(parse(crank(65534, 65000), 0)).toBeUndefined()
    expect(parse(crank(1, 1512), 1750)).toStrictEqual({ cadenceRpm: 90 })
    expect(parse(crank(2, 2312), 2650)).toStrictEqual({ cadenceRpm: 76.8 })
  })

  it('skips the six wheel bytes and allows packets with changing flags', () => {
    const parse = createCscCadenceParser()
    expect(parse(packet(1, 1, 2, 3, 4, 5, 6), 0)).toBeUndefined()
    expect(parse(packet(1, 2, 2, 3, 4, 5, 10), 1000)).toBeUndefined()
    expect(parse(packet(3, 1, 2, 3, 4, 5, 6, 8, 0, 0, 0), 2000)).toBeUndefined()
    expect(parse(packet(1, 3, 2, 3, 4, 5, 10), 3000)).toBeUndefined()
    expect(parse(crank(12, 2048), 4000)).toStrictEqual({ cadenceRpm: 120 })
    expect(parse(packet(3, 88, 0, 0, 0, 0, 0, 13, 0, 0, 12), 5000)).toStrictEqual({ cadenceRpm: 60 })
  })

  it('ignores malformed flags, truncated fields and extra bytes without moving the baseline', () => {
    const parse = createCscCadenceParser()
    parse(crank(0, 0), 0)
    const both = [3, 1, 0, 0, 0, 1, 0, 20, 0, 1, 0]
    for (let i = 0; i < both.length; i++) {
      expect(parse(packet(...both.slice(0, i)), 100)).toBeUndefined()
    }
    for (const flags of [0, 1, 6, 0x82]) {
      expect(parse(packet(flags, 20, 0, 1, 0), 200)).toBeUndefined()
    }
    expect(parse(packet(2, 20, 0, 1), 300)).toBeUndefined()
    expect(parse(packet(2, 20, 0, 1, 0, 0), 400)).toBeUndefined()
    expect(parse(packet(...both, 0), 500)).toBeUndefined()
    expect(parse(crank(1, 1024), 1000)).toStrictEqual({ cadenceRpm: 60 })
  })

  it('discards inconsistent deltas and recovers after a counter reset', () => {
    const parse = createCscCadenceParser()
    parse(crank(10, 0), 0)
    expect(parse(crank(16, 1024), 1000)).toBeUndefined() // 360 rpm
    expect(parse(crank(17, 7168), 2000)).toBeUndefined() // Six seconds on the event clock
    expect(parse(crank(0, 0), 3000)).toBeUndefined()
    expect(parse(crank(5, 1024), 4000)).toStrictEqual({ cadenceRpm: 300 })
  })

  it('does not use a partial counter change to time the next revolution', () => {
    const parse = createCscCadenceParser()
    parse(crank(10, 0), 0)
    expect(parse(crank(10, 512), 500)).toBeUndefined()
    expect(parse(crank(11, 1024), 1000)).toStrictEqual({ cadenceRpm: 60 })
    expect(parse(crank(12, 1024), 1500)).toBeUndefined()
    expect(parse(crank(13, 2048), 2000)).toStrictEqual({ cadenceRpm: 120 })
  })

  it('does not time a turn from a clock that moved without one after a gap', () => {
    const parse = createCscCadenceParser()
    parse(crank(10, 0), 0)
    expect(parse(crank(10, 5120), 5000)).toBeUndefined()
    expect(parse(crank(11, 5632), 5500)).toBeUndefined()
    expect(parse(crank(12, 6656), 6500)).toStrictEqual({ cadenceRpm: 60 })
  })

  it('distinguishes a slow revolution from a stop, then waits for a new pair on restart', () => {
    const parse = createCscCadenceParser()
    parse(crank(2, 0), 0)
    expect(parse(crank(2, 0), 1000)).toBeUndefined()
    expect(parse(crank(3, 2048), 2000)).toStrictEqual({ cadenceRpm: 30 })
    expect(parse(crank(3, 2048), 3000)).toBeUndefined()
    expect(parse(crank(3, 2048), 4000)).toBeUndefined()
    expect(parse(crank(3, 2048), 4999)).toBeUndefined()
    expect(parse(crank(3, 2048), 5000)).toStrictEqual({ cadenceRpm: 0 })
    expect(parse(packet(3, 1, 0, 0, 0, 0, 4, 3, 0, 0, 8), 5500)).toStrictEqual({ cadenceRpm: 0 })
    expect(parse(crank(4, 6144), 6000)).toBeUndefined()
    expect(parse(crank(5, 6912), 6750)).toStrictEqual({ cadenceRpm: 80 })
  })

  it('does not mistake packets queued during a radio gap for a stop', () => {
    const parse = createCscCadenceParser()
    parse(crank(0, 0), 0)
    expect(parse(crank(1, 1024), 1000)).toStrictEqual({ cadenceRpm: 60 })
    // Sent at 1.25 and 1.5 s, delivered together with newer turns after the gap.
    expect(parse(crank(1, 1024), 4300)).toBeUndefined()
    expect(parse(crank(1, 1024), 4300)).toBeUndefined()
    expect(parse(crank(2, 2048), 4300)).toStrictEqual({ cadenceRpm: 60 })
    expect(parse(crank(4, 4096), 4301)).toStrictEqual({ cadenceRpm: 60 })
    // A real stop is still confirmed by continued repeats.
    for (const at of [5300, 6300]) expect(parse(crank(4, 4096), at)).toBeUndefined()
    expect(parse(crank(4, 4096), 7301)).toStrictEqual({ cadenceRpm: 0 })
  })

  it('never bridges a stale crank interval, even if the wheel keeps reporting', () => {
    const parse = createCscCadenceParser()
    parse(crank(0, 0), 0)
    expect(parse(crank(1, 1024), 1000)).toStrictEqual({ cadenceRpm: 60 })
    expect(parse(packet(1, 2, 0, 0, 0, 0, 4), 4000)).toBeUndefined()
    expect(parse(crank(4, 5120), 5500)).toBeUndefined()
    expect(parse(crank(5, 6144), 6500)).toStrictEqual({ cadenceRpm: 60 })
    expect(parse(crank(6, 7168), 71_500)).toBeUndefined() // 64-second clock wrap during silence
    expect(parse(crank(8, 8192), 72_500)).toStrictEqual({ cadenceRpm: 120 })
  })

  it('does not treat a stale duplicate as a fresh stop or time a turn from it', () => {
    const parse = createCscCadenceParser()
    parse(crank(9, 0), 0)
    expect(parse(crank(9, 0), 64_000)).toBeUndefined()
    expect(parse(crank(10, 1024), 65_000)).toBeUndefined()
    expect(parse(crank(11, 2048), 66_000)).toStrictEqual({ cadenceRpm: 60 })
  })
})

describe('HRS / Heart Rate Measurement 0x2A37', () => {
  it('supports uint8 and uint16, contact status, energy and multiple RR intervals', () => {
    expect(parseHeartRateMeasurement(packet(0, 142))).toStrictEqual({ heartRateBpm: 142 })
    expect(parseHeartRateMeasurement(packet(0x1f, 0x01, 0x01, 6, 0, 10, 2, 13, 2))).toStrictEqual({
      heartRateBpm: 257,
    })
  })

  it('ignores no contact, sensor idle and truncated measurements', () => {
    for (const bytes of [[], [0], [1, 72], [4, 123], [0, 0], [8, 128, 1], [16, 120], [16, 120, 0]]) {
      expect(parseHeartRateMeasurement(packet(...bytes))).toBeUndefined()
    }
  })
})
