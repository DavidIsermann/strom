import { plausibleCadence } from '../rider/halt'
import type { SensorReading } from '../sensors'

/** Actual chainring and selected sprocket, not a resistance command. */
export interface Gearing {
  frontTeeth: number
  rearTeeth: number
  wheelMm: number
}
export const standardGearing: Gearing = { frontTeeth: 50, rearTeeth: 17, wheelMm: 2105 }

/** The trainer reports a wheel-equivalent speed. Development is metres per crank revolution. */
export function development(gear: Gearing) {
  return ((gear.wheelMm / 1000) * gear.frontTeeth) / gear.rearTeeth
}

/**
 * For display of the *moving model* only. The ride engine, exports and instrument
 * panel must not interpret a freewheel speed as a cadence measurement.
 */
export function pedalSpeed(input: SensorReading, worldMps: number, gear: Gearing) {
  if (input.cadenceRpm !== undefined) return input.cadenceRpm
  if (!(input.powerW && input.powerW > 0)) return 0
  if (input.speedKmh !== undefined) {
    const rpm = Math.min(165, Math.max(0, ((input.speedKmh / 3.6) * 60) / development(gear)))
    // Any power moves the virtual bike. At exactly 0 there is no ride to compare with,
    // as in the sensor check before the start.
    return worldMps > 0 ? plausibleCadence(rpm, worldMps, input.powerW) : rpm
  }
  // CPS power alone cannot reveal the physical gear. At low power the virtual
  // rider freewheels on descents instead of matching a fast-spinning wheel.
  return Math.min(165, (Math.max(0, worldMps) * 60) / development(gear), 8.5 * Math.sqrt(input.powerW))
}
