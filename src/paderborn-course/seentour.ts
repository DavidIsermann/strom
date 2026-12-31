import { Path, type XYZ } from '../world/path'
import { unpack } from './deltas'
import survey from './seen.json' with { type: 'json' }

export const route = unpack(survey.deltas)
const path = new Path(route)

export const segments = [
  { name: 'Maspernplatz', index: 0 },
  { name: 'Stolbergallee', index: 255 },
  { name: 'Heinz Nixdorf MuseumsForum', index: 477 },
  { name: 'Fischteiche', index: 749 },
  { name: 'Kahnteich', index: 823 },
  { name: 'Tallesee Untersee', index: 1489 },
  { name: 'Tallesee Mittelsee', index: 1650 },
  { name: 'Tallesee Obersee', index: 1759 },
  { name: 'Waldsee', index: 2060 },
  { name: 'Habichtsee', index: 2497 },
  { name: 'Bielefelder Straße', index: 2836 },
  { name: 'Thuner See', index: 3024 },
  { name: 'Am Thunhof', index: 3644 },
  { name: 'Hermann-Löns-Stadion', index: 3709 },
  { name: 'Lippesee', index: 4013 },
  { name: 'Sande', index: 4178 },
  { name: 'Franz Dirksmeyer-Brücke', index: 4499 },
  { name: 'Lippe bei Sande', index: 4792 },
  { name: 'Zur Gartenschau', index: 5283 },
  { name: 'Schloß- und Auenpark', index: 5584 },
  { name: 'Schloss Neuhaus', index: 5684 },
  { name: 'Emilie-Rosenthal-Weg', index: 5873 },
  { name: 'Padersee', index: 6257 },
  { name: 'Fürstenweg', index: 6649 },
  { name: 'Stümpelsche Mühle', index: 6776 },
]
export const landmarks = segments.map(({ name, index }) => ({ name, point: route[index] }))

// Short spans have descriptive identifiers, not necessarily signposted names.
const names = [
  'Stolbergallee',
  'Dubelohstraße',
  'Bielefelder Straße',
  'Eschenweg',
  'Am Thunhof',
  'Sennelagerstraße',
  'Franz Dirksmeyer-Brücke',
  'Schloßpark',
  'Auenpark',
  'Emilie-Rosenthal-Weg I',
  'Emilie-Rosenthal-Weg II',
  'Emilie-Rosenthal-Weg III',
  'Emilie-Rosenthal-Weg IV',
  'Pader I',
  'Pader II',
  'Paderborn',
]
export const spans = survey.decks.map(([a, b], i) => ({
  name: names[i],
  from: path.distances[a],
  to: path.distances[b],
}))
export const bridges = survey.decks.map(([a, b], i) => ({
  name: names[i],
  points: route.slice(a, b + 1),
  pylons: [] as XYZ[],
}))

// No continuous river axis on this route. Audio only uses plan coordinates.
export const eastBank: XYZ[] = []
export const westBank: XYZ[] = []
export const basins = survey.basins.map((ring) => ring.map(([x, z]) => ({ x, z, y: 0 })))
const surfaces = survey.surfaces
  .map(([index, kind]) => ({
    from: path.distances[index],
    kind: (['asphalt', 'paving', 'gravel', 'wood'] as const)[kind],
  }))
  .reverse()
export const surfaceAt = (station: number) => surfaces.find(({ from }) => from <= station)!.kind
