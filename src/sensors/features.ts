/** FTMS 1.0.1 §4.3. The declaration is not evidence that a reading was sent.
 * In particular, grade simulation is independent of inclination as a sensor. */
export type TrainerFeatures = {
  cadence: boolean
  power: boolean
  powerTarget: boolean
  bikeSimulation: boolean
}

export function parseFeatures(data: DataView): TrainerFeatures | undefined {
  if (data.byteLength !== 8) return
  const measurements = data.getUint32(0, true)
  const controls = data.getUint32(4, true)
  return {
    cadence: Boolean(measurements & (1 << 1)),
    power: Boolean(measurements & (1 << 14)),
    powerTarget: Boolean(controls & (1 << 3)),
    bikeSimulation: Boolean(controls & (1 << 13)),
  }
}

/** On-demand, read-only metadata, never a prerequisite for sensor data.
 * Keep at most one lookup per connection and dispose the UI wait on disconnect.
 * A stuck optional read must not hold subsequent notification setup hostage. */
export function featureReader(server: BluetoothRemoteGATTServer, signal: AbortSignal) {
  let cached: Promise<TrainerFeatures | undefined> | undefined
  // A step that settles after the wait must not start another one next to later GATT accesses.
  let over = false
  const proceed = () => {
    signal.throwIfAborted()
    if (over) throw new Error('Given up.')
  }
  async function read() {
    proceed()
    const service = await server.getPrimaryService(0x1826)
    proceed()
    const characteristic = await service.getCharacteristic(0x2acc)
    proceed()
    const value = await characteristic.readValue()
    signal.throwIfAborted()
    return parseFeatures(value)
  }
  return () => {
    if (signal.aborted || !server.connected) return Promise.resolve(undefined)
    return (cached ??= new Promise<TrainerFeatures | undefined>((resolve) => {
      const cancel = () => finish(undefined)
      const timer = setTimeout(cancel, 2400)
      function finish(result: TrainerFeatures | undefined) {
        over = true
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        resolve(result)
      }
      signal.addEventListener('abort', cancel, { once: true })
      void read().then(finish, cancel)
    }))
  }
}
