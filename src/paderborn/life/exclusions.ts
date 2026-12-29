import data from './life.json'

/** Vegetation adds 1.2 m around the measured trunks. Subtract it, minus the gap that
 * `life.py` leaves between an object and a trunk, so no measured tree gives way. */
const MARGIN = 1.2 - 0.4
const discs: { x: number; z: number; radius: number }[] = []

/** Discs along one axis of an object, `u` to its right or `v` to its rear, in metres. */
function reserve([x, z, yaw = 0]: readonly unknown[], radius: number, axis: 'u' | 'v' = 'u', at = [0]) {
  const a = (Number(yaw) * Math.PI) / 180
  const [dx, dz] = axis === 'u' ? [Math.cos(a), -Math.sin(a)] : [Math.sin(a), Math.cos(a)]
  for (const d of at)
    discs.push({
      x: Number(x) / 10 + d * dx,
      z: Number(z) / 10 + d * dz,
      radius: Math.max(0.05, radius - MARGIN),
    })
}
for (const car of data.cars) reserve(car, 0.95, 'v', [-1.4, 0, 1.4])
for (const bench of data.bench) reserve(bench, 0.45, 'u', [-0.6, 0.6])
for (const picnic of data.picnic) reserve(picnic, 0.9, 'u', [-0.5, 0.5])
for (const table of data.tables) reserve(table, 0.6, 'v', [-0.6, 0.6])
for (const stop of data.stop) if (stop[3]) reserve(stop, 0.8, 'u', [-1.4, 0, 1.4])
for (const stand of data.stands)
  reserve(
    stand,
    0.8,
    'u',
    Array.from({ length: stand[3] }, (_, i) => (i - (stand[3] - 1) / 2) * 0.9),
  )
for (const thing of [...data.board, ...data.bin, ...data.post]) reserve(thing, 0.4)

export const exclusions: readonly { x: number; z: number; radius: number }[] = discs
