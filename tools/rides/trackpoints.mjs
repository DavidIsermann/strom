// Runs in the disposable test tab, after saving and downloading both exports.
// Compare readings in order, not counts. TCX has extra time-only markers at
// the start and at pauses. Every actual sample contains a speed extension.
export function checkTrackpoints({ xml, samples }) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const tcx = 'http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2'
  const ext = 'http://www.garmin.com/xmlschemas/ActivityExtension/v2'
  if (doc.documentElement.namespaceURI !== tcx || doc.querySelector('parsererror')) {
    throw Error('Invalid TCX document')
  }
  const points = doc.getElementsByTagNameNS(tcx, 'Trackpoint')
  let matched = 0
  let pulse = 0
  const rounded = (value) => (value === '' ? '' : String(Math.round(Number(value))))
  for (const point of points) {
    const read = (field, ns = tcx) => point.getElementsByTagNameNS(ns, field)[0]?.textContent ?? ''
    const speed = read('Speed', ext)
    const power = read('Watts', ext)
    const cadence = read('Cadence')
    const bpm = point.getElementsByTagNameNS(tcx, 'HeartRateBpm')
    if (!speed) {
      if (power || cadence || bpm.length) throw Error('Readings on TCX start or pause marker')
      continue
    }
    const row = samples[matched++]
    if (!row) throw Error('Extra TCX reading')
    const same = (name, value, expected) => {
      if (value !== expected) throw Error('TCX sample ' + matched + ' differs from CSV in ' + name)
    }
    same('timestamp', read('Time'), row[2])
    same('distance', read('DistanceMeters'), row[9])
    same('speed', speed, row[10])
    same('power', power, rounded(row[6]))
    same('cadence', cadence, rounded(row[7]))
    same('pulse coverage', bpm.length, row[8] ? 1 : 0)
    if (bpm.length) {
      same('pulse', bpm[0].getElementsByTagNameNS(tcx, 'Value')[0]?.textContent, rounded(row[8]))
      pulse++
    }
  }
  if (!matched || matched !== samples.length) throw Error('Missing TCX reading')
  return { tcx: points.length, matched, pulse }
}
