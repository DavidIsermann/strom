/** Only fields measured in the current notification. Zero is a measurement. */
export type SensorReading = {
  powerW?: number
  cadenceRpm?: number
  speedKmh?: number
  heartRateBpm?: number
}

// Bluetooth GATT Specification Supplement, Indoor Bike Data (0x2AD2).
export function parseIndoorBikeData(data: DataView, deviceName?: string): SensorReading | undefined {
  if (data.byteLength < 2) return
  const flags = data.getUint16(0, true)
  if (flags & 0xe000) return

  // Observed on this VANRYSEL-HT: 0x0040 declares speed and instantaneous
  // power only. Ten undeclared vendor bytes follow the 6-byte FTMS payload.
  // Never interpret that trailer as crank cadence, distance or pulse.
  if (
    flags === 0x0040 &&
    data.byteLength === 16 &&
    /^VAN[ -]?RYSEL-HT(?:-|$)/i.test(deviceName?.trim() ?? '')
  ) {
    data = new DataView(data.buffer, data.byteOffset, 6)
  }

  // More Data (bit 0) inverts the presence test for instantaneous speed.
  const hasSpeed = !(flags & 0x01)
  const cadenceOffset = 2 + (hasSpeed ? 2 : 0) + (flags & 0x02 ? 2 : 0)
  const resistanceOffset =
    cadenceOffset +
    (flags & 0x04 ? 2 : 0) + // Instantaneous cadence
    (flags & 0x08 ? 2 : 0) + // Average cadence
    (flags & 0x10 ? 3 : 0) // Total distance (uint24)

  // Count back from the end. Resistance is uint8 in the GSS and sint16
  // in the older GATT XML. No other variable-width fields intervene.
  const heartRateOffset =
    data.byteLength -
    (flags & 0x1000 ? 2 : 0) - // Remaining time
    (flags & 0x0800 ? 2 : 0) - // Elapsed time
    (flags & 0x0400 ? 1 : 0) - // Metabolic equivalent
    (flags & 0x0200 ? 1 : 0) // Heart rate
  const powerOffset =
    heartRateOffset -
    (flags & 0x0100 ? 5 : 0) - // Expended energy
    (flags & 0x80 ? 2 : 0) - // Average power
    (flags & 0x40 ? 2 : 0) // Instantaneous power
  const resistanceBytes = powerOffset - resistanceOffset
  if (flags & 0x20) {
    if (resistanceBytes !== 1 && resistanceBytes !== 2) return
  } else if (resistanceBytes !== 0) return

  const reading: SensorReading = {}
  if (hasSpeed) {
    const speed = data.getUint16(2, true)
    if (speed !== 0xffff) reading.speedKmh = speed / 100
  }
  if (flags & 0x04) {
    const cadence = data.getUint16(cadenceOffset, true)
    if (cadence !== 0xffff) reading.cadenceRpm = cadence / 2
  }
  if (flags & 0x40) {
    const power = data.getInt16(powerOffset, true)
    if (power !== 0x7fff) reading.powerW = power
  }
  if (flags & 0x0200) {
    const bpm = data.getUint8(heartRateOffset)
    if (bpm > 0 && bpm !== 0xff) reading.heartRateBpm = bpm
  }
  return Object.keys(reading).length ? reading : undefined
}

type CrankEvent = {
  revolutions: number
  ticks: number
  receivedAt: number
  canTimeNextTurn: boolean // False if the counters did not mark a new turn.
}

// CPS and CSC use the same two wrapping uint16 counters and a 1024 Hz crank clock.
function crankCadence(last: CrankEvent, current: CrankEvent): number | undefined {
  const elapsed = (current.ticks - last.ticks) & 0xffff
  const turns = (current.revolutions - last.revolutions) & 0xffff
  if (!turns || !elapsed || elapsed > 5 * 1024) return
  const rpm = (turns * 60 * 1024) / elapsed
  if (rpm <= 300) return rpm
}

// Cycling Power Measurement (0x2A63). Crank counters belong to one connection.
export function createCyclingPowerParser() {
  let previous: CrankEvent | undefined

  return (data: DataView, receivedAt = performance.now()): SensorReading | undefined => {
    if (data.byteLength < 4) return
    const flags = data.getUint16(0, true)
    if (flags & 0xe000) return
    const crankOffset =
      4 +
      (flags & 0x01 ? 1 : 0) + // Pedal power balance
      (flags & 0x04 ? 2 : 0) + // Accumulated torque
      (flags & 0x10 ? 6 : 0) // Wheel revolutions and event time
    const length =
      crankOffset +
      (flags & 0x20 ? 4 : 0) + // Crank revolutions and event time
      (flags & 0x40 ? 4 : 0) + // Extreme force magnitudes
      (flags & 0x80 ? 4 : 0) + // Extreme torque magnitudes
      (flags & 0x0100 ? 3 : 0) + // Extreme angles
      (flags & 0x0200 ? 2 : 0) + // Top dead spot
      (flags & 0x0400 ? 2 : 0) + // Bottom dead spot
      (flags & 0x0800 ? 2 : 0) // Accumulated energy
    if (length !== data.byteLength) return

    const powerW = data.getInt16(2, true)
    if (powerW === 0x7fff) return
    const reading: SensorReading = { powerW }
    if (!(flags & 0x20)) return reading
    const revolutions = data.getUint16(crankOffset, true)
    const ticks = data.getUint16(crankOffset + 2, true)
    const last = previous
    if (last && last.ticks === ticks && last.revolutions === revolutions) return reading
    const fresh = last && receivedAt - last.receivedAt <= 5000
    // Both counters must advance together. A partial update would skew the next interval.
    if (fresh && last.canTimeNextTurn && (last.revolutions === revolutions || last.ticks === ticks))
      return reading
    previous = { revolutions, ticks, receivedAt, canTimeNextTurn: last?.revolutions !== revolutions }
    if (!fresh || !last.canTimeNextTurn) return reading

    const rpm = crankCadence(last, previous)
    if (rpm !== undefined) reading.cadenceRpm = rpm
    return reading
  }
}

const CSC_STOP_MS = 3000
// A radio gap is no evidence of a stop. The first packets afterwards can be old repeats,
// so one interval adds little more than the usual 1 Hz notification period.
const CSC_REPEAT_MS = 1200
const CSC_STALE_MS = 4500 // Match the cadence lifetime in training/telemetry.

// CSC Measurement (0x2A5B). Only the crank pair can establish a cadence.
export function createCscCadenceParser() {
  let previous: (CrankEvent & { lastPacketAt: number; stillMs: number }) | undefined

  return (data: DataView, receivedAt = performance.now()): SensorReading | undefined => {
    if (!data.byteLength) return
    const flags = data.getUint8(0)
    if (flags !== 0x02 && flags !== 0x03) return
    const offset = flags & 0x01 ? 7 : 1 // Skip wheel count (uint32) and wheel time (uint16).
    if (data.byteLength !== offset + 4) return

    const revolutions = data.getUint16(offset, true)
    const ticks = data.getUint16(offset + 2, true)
    const last = previous
    const repeated = last?.revolutions === revolutions && last.ticks === ticks
    if (repeated && receivedAt - last.lastPacketAt < CSC_STALE_MS) {
      // Only a live sensor repeating the same crank event can confirm a stop.
      last.stillMs += Math.min(receivedAt - last.lastPacketAt, CSC_REPEAT_MS)
      last.lastPacketAt = receivedAt
      if (last.stillMs < CSC_STOP_MS) return
      last.canTimeNextTurn = false
      return { cadenceRpm: 0 }
    }

    // Both counters must advance together. A partial update would skew the next interval.
    const hasBaseline = last?.canTimeNextTurn && receivedAt - last.receivedAt < CSC_STALE_MS
    if (hasBaseline && (last.revolutions === revolutions || last.ticks === ticks)) return

    // An unchanged count after a gap still refers to an old turn, even if the clock moved on.
    const canTimeNextTurn = last?.revolutions !== revolutions
    previous = { revolutions, ticks, receivedAt, lastPacketAt: receivedAt, stillMs: 0, canTimeNextTurn }
    if (!hasBaseline) return
    const cadenceRpm = crankCadence(last, previous)
    if (cadenceRpm !== undefined) return { cadenceRpm }
  }
}

// Heart Rate Measurement (0x2A37). Validate optional fields without retaining them.
export function parseHeartRateMeasurement(data: DataView): SensorReading | undefined {
  if (data.byteLength < 2) return
  const flags = data.getUint8(0)
  if (flags & 0xe0 || (flags & 0x06) === 0x04) return // No skin contact
  const wide = flags & 0x01
  const length = (wide ? 3 : 2) + (flags & 0x08 ? 2 : 0) // Optional energy
  const rrBytes = data.byteLength - length
  if (flags & 0x10) {
    if (rrBytes < 2 || rrBytes % 2 !== 0) return
  } else if (rrBytes !== 0) return

  const bpm = wide ? data.getUint16(1, true) : data.getUint8(1)
  return bpm > 0 && bpm !== 0xffff ? { heartRateBpm: bpm } : undefined
}
