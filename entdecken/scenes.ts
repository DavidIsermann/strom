// Keep the survey data out of the web entry. Tests compare these values to the ride.
const rhine = { city: 'Düsseldorf', name: 'Rheinrunde', distance: '9,15 km', ascent: '32 m Aufstieg' }
const havel = { city: 'Berlin', name: 'Havelrunde', distance: '22,13 km', ascent: '153 m Aufstieg' }
export const scenes = [
  { ...rhine, id: 'rhein', light: 'day', place: 'Rheinuferpromenade' },
  { ...havel, id: 'grunewald', light: 'day', place: 'Bahnhof Grunewald' },
  { ...rhine, id: 'bruecke', light: 'dusk', place: 'Oberkasseler Brücke' },
  { ...havel, id: 'messedamm', light: 'dusk', place: 'Messedamm' },
]
