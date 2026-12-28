/**
 * Technical bounds for numbers from sensors, trainers and stored data. They describe what the
 * radio formats and the app can carry, not what a person can or should ride.
 */
export const signalBounds = Object.freeze({
  /** Highest power reading the app accepts from a sensor, as in `Telemetry`. Above it counts as missing. */
  maxPowerW: 4500,
  /** Highest value of the heart rate channel, as in `Telemetry`. */
  maxHeartRateBpm: 255,
  /**
   * Below this the controller decides as without a pulse. It stays a reading for display and
   * recording. Only a guard against sensor faults, it says nothing about anybody's health.
   */
  minControlBpm: 35,
  /** FTMS carries targets and the supported power range as sint16. */
  maxTargetWatts: 32_767,
  /** FTMS carries the power increment in whole watts. */
  minDeviceStepWatts: 1,
  /** Riding time of one workout, a year. Far from where adding seconds loses precision or overflows. */
  maxRideSeconds: 365 * 86_400,
  /** Highest request number in stored data, so that counting on stays exact. */
  maxSeq: 1e9,
})
