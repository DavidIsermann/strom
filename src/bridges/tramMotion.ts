import { wrap } from '../world/path'

export type Service = { line: string; destination: string }

/** Public stop names from OSM. Eastbound first, then the way back. */
export const lines: readonly { east: Service; west: Service; cars: number }[] = [
  {
    east: { line: 'U77', destination: 'Lierenfeld Btf' },
    west: { line: 'U77', destination: 'Am Seestern' },
    cars: 1,
  },
  {
    east: { line: 'U75', destination: 'Vennhauser Allee' },
    west: { line: 'U75', destination: 'Neuss Hbf' },
    cars: 2,
  },
  {
    east: { line: 'U76', destination: 'Holthausen' },
    west: { line: 'U76', destination: 'Krefeld Rheinstr.' },
    cars: 2,
  },
]

/** Düwag B80D, over couplers. Sources and estimates are listed in tram.md. */
export const car = { length: 28, half: 1.325, roof: 3.36, pivot: 10, wire: 5.29 }
export const tramSpeed = 12.6
export const track = 3.22

// One train every (bridge + 670 m) / 12.6 m/s, alternating between the
// tracks. The timetable is based on the ride clock, even without WebGL.
export function tramAt(length: number, seconds: number) {
  const period = length + 670
  const lead = 60
  const travelled = seconds * tramSpeed + 181 + lead
  const run = wrap(Math.floor(travelled / period), 2 * lines.length)
  const direction = run % 2 ? -1 : 1
  const { east, west, cars } = lines[run >> 1]
  return {
    service: direction > 0 ? east : west,
    direction,
    cars,
    distance: wrap(travelled, period) - lead,
  }
}

/** Clip both the rendered car and the audible length at the abutments.
 * The bridge's plan station always grows from west to east. */
export function carAt(length: number, tram: ReturnType<typeof tramAt>, i: number) {
  const head = tram.distance - i * car.length + car.length / 2
  const from = Math.max(1, head - car.length)
  const to = Math.min(length - 1, head)
  if (to - from < 0.5) return
  const centre = (from + to) / 2
  return {
    station: tram.direction > 0 ? centre : length - centre,
    scale: (to - from) / car.length,
  }
}
