import { offset, Path, tangent, type XYZ } from '../world/path'
import survey from './data.json' with { type: 'json' }

const { alme, decks, deltas } = survey

// East and south of Maspernplatz in metres. The same datum is used for
// the town, the airfield and the Alme valley, independently of water level.
export const datum = 100
export const project = (lat: number, lon: number, y = 0): XYZ => ({
  x: (lon - 8.751818) * 69130,
  z: (51.723106 - lat) * 111260,
  y,
})

function unpack() {
  let x = 0,
    z = 0,
    y = 0
  return deltas.map(([east, south, rise]) => {
    x += east
    z += south
    y += rise
    return { x: x / 1000, z: z / 1000, y: y / 1000 }
  })
}
export const route = unpack()
const path = new Path(route)
export const segments = [
  { name: 'Maspernplatz', index: 0 },
  { name: 'Michaelstraße', index: 97 },
  { name: 'Markt', index: 149 },
  { name: 'Liboristraße', index: 228 },
  { name: 'Rosentor', index: 356 },
  { name: 'Querweg', index: 542 },
  { name: 'Flugplatz Haxterberg', index: 1362 },
  { name: 'Haxterberg', index: 1602 },
  { name: 'Haxtergrund', index: 1970 },
  { name: 'Anstieg Schloß Hamborn', index: 2295 },
  { name: 'Schloß Hamborn', index: 2439 },
  { name: 'Ellerbachtal', index: 2782 },
  { name: 'Dahlbergweg', index: 3316 },
  { name: 'Borchen', index: 3946 },
  { name: 'Mallinckrodthof', index: 4143 },
  { name: 'Almetal', index: 4346 },
  { name: 'Wewer', index: 4992 },
  { name: 'Barkhauser Straße', index: 5819 },
  { name: 'Westfriedhof', index: 6212 },
  { name: 'Riemekepark', index: 6612 },
  { name: 'Westernmauer', index: 6822 },
]

// Keep each carriageway on its own OSM alignment, with the DOM1 heights in decimetres.
export const overpasses = survey.overpasses.map(({ at, axes }) => ({
  at,
  axes: axes.map(
    (points) =>
      new Path(
        points.map(([x, z, y]) => ({ x: x / 10, z: z / 10, y: y / 10 })),
        false,
      ),
  ),
}))
const deckNames = [
  'Mühlenstraße Süd',
  'Mühlenstraße Nord',
  'Querweg',
  'Altenau',
  'Almebrücke',
  'Almetalbrücke',
  'Heinz-Nixdorf-Ring',
  'Paderbrücke',
]
export const spans = decks.map(([a, b], i) => ({
  name: deckNames[i],
  from: path.distances[a],
  to: path.distances[b],
}))
export const bridges = decks.map(([a, b], i) => ({
  name: deckNames[i],
  points: route.slice(a, b + 1),
  pylons: [] as XYZ[],
}))

// The Alme flows north. Positive offsets are on its east bank.
const river = alme.map(([x, z, y]) => ({ x: x / 10, z: z / 10, y: y / 10 }))
function bank(side: number) {
  return river.map((p, i) => {
    const dir = tangent(river[i - 1] ?? p, river[i + 1] ?? p)
    return offset({ ...p, ...dir, distance: 0 }, side * 4.5)
  })
}
export const eastBank = bank(1)
export const westBank = bank(-1)
export const basins: XYZ[][] = []
export const landmarks = segments.map(({ name, index }) => ({ name, point: route[index] }))
