import { t } from '../i18n'
import type { Reading, RideFrame } from '../ride'
import type { Activity } from '../storage/journal'

// Half a microsecond, the finest step of utc(). Summed clock differences can miss a full
// second by picoseconds. Such a remainder has no instant of its own in either format.
const sameInstant = 5e-7

// The journal stores complete seconds separately from the live frame. Its last
// instantaneous reading may include channels missing from the partial mean.
function* intervals({ entry, samples }: Activity) {
  for (const frame of samples) yield { frame, reading: frame, duration: 1 }
  const { frame, partial } = entry.state
  if (partial && (partial.seconds >= sameInstant || !samples.length)) {
    yield { frame, reading: partial.mean, duration: partial.seconds }
  }
}

// Merge the two chronological sequences once. A sample ending at the instant of
// pause.at belongs to the track before that pause.
function* timeline(activity: Activity) {
  const { pauses } = activity.entry
  const recording = intervals(activity)
  let next = recording.next()
  let index = 0
  let pausedMs = 0
  let last = 0
  while (!next.done || index < pauses.length) {
    const pause = pauses[index]
    if (!next.done && (!pause || next.value.frame.seconds < pause.at + sameInstant)) {
      const { frame, reading, duration } = next.value
      const active = frame.seconds
      yield {
        event: 'sample' as const,
        active,
        elapsed: active + pausedMs / 1000,
        duration,
        frame,
        reading,
      }
      last = active
      next = recording.next()
    } else {
      index++
      if (pause.duration <= 0) continue
      const { at, duration } = pause
      const active = at < last + sameInstant ? last : at
      yield { event: 'pause' as const, active, elapsed: active + pausedMs / 1000, duration }
      // Workout records the difference of two Date.now() values in seconds.
      pausedMs += Math.round(duration * 1000)
    }
  }
}

function utc(startMs: number, elapsed: number): string {
  // Keep the fractional part separate from the large Unix timestamp.
  const us = Math.round(elapsed * 1e6)
  const iso = new Date(startMs + Math.floor(us / 1000)).toISOString()
  const extra = us % 1000
  return extra ? iso.slice(0, -1) + String(extra).padStart(3, '0') + 'Z' : iso
}

const header =
  'source,event,timestamp_utc,active_s,elapsed_s,duration_s,power_w,cadence_rpm,heart_rate_bpm,' +
  'virtual_distance_m,virtual_speed_mps,virtual_grade_pct,virtual_ascent_m,work_kj'

export function toCsv(activity: Activity): string {
  const { startedAt, source } = activity.entry
  // Preserve the original columns for archives and sensors without speed.
  const includeTrainerSpeed =
    activity.entry.state.partial?.mean.trainerSpeedKmh !== undefined ||
    activity.samples.some((row) => row.trainerSpeedKmh !== undefined)
  const rows = [header + (includeTrainerSpeed ? ',trainer_speed_kmh' : '')]
  for (const { event, active, elapsed, duration, reading, frame } of timeline(activity)) {
    // Only fixed tokens, ISO times and numbers. Undefined channels stay empty.
    rows.push(
      [
        source,
        event,
        utc(startedAt, elapsed),
        active,
        elapsed,
        duration,
        reading?.powerW,
        reading?.cadenceRpm,
        reading?.heartRateBpm,
        frame?.distanceM,
        frame?.speedMps,
        frame?.gradePercent,
        frame?.ascentM,
        frame?.workKj,
        ...(includeTrainerSpeed ? [reading?.trainerSpeedKmh] : []),
      ].join(','),
    )
  }
  return rows.join('\r\n') + '\r\n'
}

// Integer fields defined by TrainingCenterDatabase v2 and ActivityExtension v2.
// Omit unrepresentable readings instead of inventing a value at the limit.
function integer(tag: string, value: number | undefined, max: number, min = 0): string {
  if (typeof value !== 'number') return ''
  const n = Math.round(value)
  return n >= min && n <= max ? `<${tag}>${n}</${tag}>` : ''
}

function distance(meters: number | undefined): string {
  return meters === undefined ? '' : `<DistanceMeters>${meters}</DistanceMeters>`
}

function marker(time: string, meters?: number): string {
  return `<Trackpoint><Time>${time}</Time>${distance(meters)}</Trackpoint>`
}

function trackpoint(time: string, frame: RideFrame, reading: Reading): string {
  const pulse = integer('Value', reading.heartRateBpm, 255, 1)
  const cadence = integer('Cadence', reading.cadenceRpm, 254)
  const watts = integer('ns3:Watts', reading.powerW, 65535)
  return (
    `<Trackpoint><Time>${time}</Time>${distance(frame.distanceM)}` +
    (pulse && `<HeartRateBpm>${pulse}</HeartRateBpm>`) +
    cadence +
    `<Extensions><ns3:TPX><ns3:Speed>${frame.speedMps}</ns3:Speed>${watts}</ns3:TPX></Extensions>` +
    '</Trackpoint>'
  )
}

export function toTcx(activity: Activity): string {
  const { startedAt, source, state } = activity.entry
  const { frame } = state
  const start = utc(startedAt, 0)
  const mode = source === 'demo' ? t('Demo (simulierte Werte)', 'Demo (simulated values)') : 'Trainer'
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" ' +
      'xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">',
    '<Activities><Activity Sport="Biking">',
    `<Id>${start}</Id>`,
    `<Lap StartTime="${start}">`,
    `<TotalTimeSeconds>${frame.seconds}</TotalTimeSeconds>`,
    distance(frame.distanceM),
    '<Calories>0</Calories>',
    '<Intensity>Active</Intensity>',
    '<TriggerMethod>Manual</TriggerMethod>',
  ]

  if (frame.seconds > 0) {
    xml.push('<Track>', marker(start, 0))
    let active = 0
    let meters: number | undefined = 0
    for (const point of timeline(activity)) {
      const time = utc(startedAt, point.elapsed)
      if (point.event === 'sample') {
        xml.push(trackpoint(time, point.frame, point.reading))
        meters = point.frame.distanceM
      } else {
        if (point.active !== active) {
          // A pause inside an interval has a known time but no recorded distance.
          meters = undefined
          xml.push(marker(time))
        }
        xml.push('</Track>', '<Track>', marker(utc(startedAt, point.elapsed + point.duration), meters))
      }
      active = point.active
    }
    xml.push('</Track>')
    const summary =
      integer('ns3:AvgWatts', frame.avgPowerW, 65535) + integer('ns3:MaxWatts', frame.maxPowerW, 65535)
    if (summary) xml.push(`<Extensions><ns3:LX>${summary}</ns3:LX></Extensions>`)
  }

  xml.push(
    '</Lap>',
    `<Notes>Strom Urban Cycling – ${mode}. Virtuelle Distanz und Geschwindigkeit. Kalorien nicht erfasst (Pflichtfeld 0).</Notes>`,
    '</Activity></Activities>',
    '</TrainingCenterDatabase>',
  )
  return xml.join('\n')
}
