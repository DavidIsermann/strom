import { t } from '../i18n'
import { memo, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { RideEngine, RideFrame } from '../ride'
import { sensorSummary } from '../training/analysis'
import type { Workout } from '../training/session'
import {
  closeAxis,
  columnAt,
  dataBands,
  gaps,
  leaning,
  strip,
  targetLimits,
  zeroAxis,
  type Axis,
  type Column,
  type Rows,
  type TargetBand,
} from './dataLanes'
import {
  elapsed,
  fixed,
  grade,
  num,
  pulseTime,
  rideDistance,
  rideTicks,
  travelled,
  work,
} from './format'
import { X } from './icons'
import { useLanePage, useLaneShape } from './lanePage'
import { clamp, ease, mix } from './lanes'
import { choiceTop, liveRows, liveSize, liveValues } from './liveLayout'
import { liveBands, targetReader } from './liveTargets'
import { IconButton, Logo } from './shared'
import './menu-bar.css'
import './data-page.css'
import './live-ride.css'

type Active = NonNullable<Workout['session']>
/** Everything this page reads. The type leaves out whatever steers the ride: pause, resume, tick and
 * checkpoint of the workout, and every method of its engine that rides on. */
export type LiveSource = Readonly<
  Pick<
    Workout,
    | 'subscribe'
    | 'getRevision'
    | 'phase'
    | 'frame'
    | 'source'
    | 'watts'
    | 'pulse'
    | 'signalsNow'
    | 'profile'
    | 'course'
    | 'distance'
    | 'warning'
    | 'pauseReason'
  > & {
    session: Readonly<
      Pick<Active, 'session' | 'zoneBefore' | 'discarding'> & {
        engine: Pick<RideEngine, 'samples' | 'snapshot'>
      }
    > | null
  }
>
const fields = ['powerW', 'heartRateBpm', 'speedMps'] as const
type Field = (typeof fields)[number]

const recentSeconds = 300
/** A ride grows into this much room before the curve starts to shrink. */
const firstSeconds = 120
const steps = [1, 2, 5, 10, 15, 20, 30, 60, 120, 300]

/** The stretch of the ride on the lanes, in complete seconds. Parts of a fixed length never change
 * once ridden, so a long ride neither flickers nor needs a new curve every second. */
export function liveSpan(seconds: number, recent: boolean) {
  const whole = Math.max(0, Math.floor(seconds))
  if (recent && whole > recentSeconds)
    return { from: whole - recentSeconds, to: whole, step: 1, length: recentSeconds }
  const step = steps.find((s) => whole / s <= 360) ?? Math.ceil(whole / 360)
  const to = Math.floor(whole / step) * step
  return { from: 0, to, step, length: Math.max(firstSeconds, to) }
}
export type Span = ReturnType<typeof liveSpan>

/** Mean of the measured seconds in each part. A part without a measurement stays empty. */
export function liveColumns(samples: readonly RideFrame[], key: Field, { from, to, step }: Span) {
  const parts: Column[] = []
  for (let at = from; at < to; at += step) {
    let sum = 0,
      count = 0
    for (let i = at; i < at + step; i++) {
      const value = samples[i]?.[key]
      if (value === undefined) continue
      sum += value
      count++
    }
    parts.push(count ? (sum / count) * (key === 'speedMps' ? 3.6 : 1) : null)
  }
  return parts
}

/** Marks below the lanes. The recent minutes count riding time, a pause in between is not in them. */
export function liveTicks({ from, length }: Span, narrow: boolean) {
  if (!from) return rideTicks(length)
  return [0, 1, 2, 3, 4, 5].map((n) => ({
    x: n / 5,
    text:
      n === 5
        ? t('jetzt', 'now')
        : '−' + (5 - n) + ' min' + (n || narrow ? '' : t(' Fahrzeit', ' ride time')),
  }))
}

const openMs = 850,
  morphMs = 550
export type View = { rows: Rows; recent: boolean; until: number }
/** Until when the lanes may still move. Only a new layout or period starts a movement. A curve that
 * merely grew keeps the previous view and with it whatever is left of a running movement. */
export const viewAt = (last: View | null, rows: Rows, recent: boolean, now: number): View =>
  last && last.rows === rows && last.recent === recent
    ? last
    : { rows, recent, until: now + (last ? morphMs : openMs) }

type Chart = { rows: Rows; span: Span; columns: Column[][]; axes: Axis[] }

const heightOf = ({ rows, axes }: Chart, u: number, lane: number, value: number) =>
  clamp((value - axes[lane].bottom) / axes[lane].range, 0, 1) *
  (rows.heights[lane] - strip(rows, lane, u))

/** Scale, target bands, pauses and time. Redrawn with the curve, not with every reading. */
const Marks = memo(function Marks({
  chart,
  u,
  height,
  narrow,
  targets,
  pauses,
}: {
  chart: Chart
  u: number
  height: number
  narrow: boolean
  targets: readonly TargetBand[]
  pauses: readonly { at: number; duration: number }[]
}) {
  const { rows, span, columns, axes } = chart
  const wide = rows.to - rows.from
  const across = (seconds: number) => rows.from + (wide * (seconds - span.from)) / span.length
  const foot = (lane: number) => rows.bases[lane] - strip(rows, lane, u)
  const ticks = liveTicks(span, narrow)
  // Several pauses can share one second of the ride. They are one line.
  const stops = new Set(
    pauses.filter((p) => p.duration > 0 && p.at > span.from && p.at <= span.to).map((p) => p.at),
  )
  return (
    <div className="lane-marks" aria-hidden="true">
      {axes.map(({ ticks }, lane) =>
        columns[lane].every((value) => value === null)
          ? null
          : ticks
              // Every other line, counted from the top, keeps the numbers readable from the bike.
              .filter((_, i) => i > 0 && (ticks.length - 1 - i) % 2 === 0)
              .map(({ y, text }) => {
                const h = foot(lane) - y * (rows.heights[lane] - strip(rows, lane, u))
                return (
                  <i
                    key={lane + text}
                    className="lane-grid"
                    style={{ left: leaning(rows, rows.from, h), top: h, width: wide }}
                  >
                    <b>{text}</b>
                  </i>
                )
              }),
      )}
      {targets.map(({ from, to, min, max }) => (
        <i
          key={from}
          className="lane-band"
          style={{
            left: leaning(
              rows,
              rows.from + wide * from,
              foot(1) - heightOf(chart, u, 1, (min + max) / 2),
            ),
            width: wide * (to - from),
            top: foot(1) - heightOf(chart, u, 1, max),
            height: heightOf(chart, u, 1, max) - heightOf(chart, u, 1, min),
          }}
        />
      ))}
      {gaps(columns[1]).map(({ from, to }) => {
        const h = strip(rows, 1, u)
        const seconds = span.to - span.from
        return (
          <i
            key={from}
            className="lane-gap"
            style={{
              left: leaning(rows, across(span.from + from * seconds), rows.bases[1]),
              width: ((to - from) * seconds * wide) / span.length,
              top: rows.bases[1] - h,
              height: h,
            }}
          />
        )
      })}
      {[...stops].map((at) => (
        <i
          key={at}
          className="lane-pause"
          style={{ left: across(at), top: rows.top, bottom: height - rows.base }}
        />
      ))}
      {ticks.map(({ x, text }) => (
        <span key={x} style={{ left: mix(rows.from, rows.to, x), top: rows.base + 12 * u }}>
          {text}
        </span>
      ))}
    </div>
  )
})

function stateOf(ride: LiveSource) {
  switch (ride.phase) {
    case 'waiting':
      return ride.frame.seconds > 0
        ? t('Zum Fortsetzen treten', 'Pedal to continue')
        : t('Zum Start lostreten', 'Pedal to start')
    case 'paused':
      return t('Pausiert', 'Paused')
    case 'saving':
      return ride.session?.discarding ? t('Verwerfen…', 'Discard…') : t('Speichern…', 'Saving…')
    default:
      return t('Aufzeichnung läuft', 'Recording')
  }
}
const list = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', ') || undefined
const noPauses: readonly { at: number; duration: number }[] = []
const noBands: readonly TargetBand[] = []

/** The current ride on the three lanes: power, pulse and speed. It observes the workout and
 * leaves it running. Shows nothing without a ride. */
export function LiveRide({ ride, close }: { ride: LiveSource; close: () => void }) {
  useSyncExternalStore(ride.subscribe, ride.getRevision, ride.getRevision)
  const active = ride.session
  return active ? <LivePage key={active.session.id} ride={ride} active={active} close={close} /> : null
}

function LivePage({
  ride,
  active,
  close,
}: {
  ride: LiveSource
  active: NonNullable<LiveSource['session']>
  close: () => void
}) {
  const { page, canvas, painter, size } = useLanePage(liveSize)
  const { u, width, height, narrow } = size
  // The page is higher than the window and scrolls. Its header stays, so the way back does too.
  const short = height > innerHeight
  const backInBar = short && width >= 600
  const [recent, zoom] = useState(false)
  const { session, engine } = active
  const demo = session.source === 'demo'
  const f = ride.frame
  // Append-only, one entry for each complete second.
  const { samples } = engine
  const { from, to, step, length } = liveSpan(samples.length, recent)

  // A demo has no sensors. Its samples carry an estimated cadence that must not look measured.
  // Over every second so far. The curve ends at its last full part, up to a minute earlier.
  const seconds = samples.length
  const heart = useMemo(
    () => (demo ? undefined : sensorSummary(samples, 'heartRateBpm')),
    [demo, samples, seconds],
  )
  const pulse = heart?.mean
  const hasCadence = useMemo(
    () => !demo && samples.some((s) => s.cadenceRpm !== undefined),
    [demo, samples, seconds],
  )
  // From its start on a workout alone decides, even if it is unreadable or has no pulse goal. The
  // zone from before it stays in its time and bands, but is no longer a target.
  const guide = ride.profile.zoneGuide,
    planned = session.workout !== undefined
  const [readTargets] = useState(targetReader)
  const targets = guide ? readTargets(active) : undefined
  const sections = targets?.kind === 'sections' ? targets : undefined
  const zone = guide && !planned ? session.pulseZone : undefined
  const target = zone?.target ?? sections?.current
  const drawn = zone
    ? [{ from: 0, to: 1, min: zone.target.min, max: zone.target.max }]
    : sections
      ? liveBands(sections.spans, { from, to, length })
      : noBands
  // The running section grows with every reading, its band only with the curve.
  const drawnKey = JSON.stringify(drawn)
  const aims = useMemo(() => drawn, [drawnKey])
  const measured = (planned ? undefined : session.pulseZone?.measuredSeconds) ?? heart?.seconds ?? 0
  const withPulse = measured > 0 || pulse !== undefined || ride.pulse !== undefined
  const rows = useMemo(() => liveRows(size, withPulse), [size, withPulse])
  const chart = useMemo((): Chart => {
    const span = { from, to, step, length }
    const columns = fields.map((key) =>
      demo && key === 'heartRateBpm'
        ? Array<Column>(Math.ceil((to - from) / step)).fill(null)
        : liveColumns(samples, key, span),
    )
    const axes = columns.map(
      (values, lane) => (lane === 1 && closeAxis(values, 40, targetLimits(aims))) || zeroAxis(values),
    )
    return { rows, span, columns, axes }
  }, [demo, samples, rows, aims, from, to, step, length])
  const bands = useMemo(() => {
    const seconds = to - from
    const end = mix(rows.from, rows.to, seconds / length)
    const slope = 6 * u
    return dataBands(size, rows, (lane, x) => {
      if (!seconds || x < rows.from - slope || x > end + slope) return 0
      const value = columnAt(chart.columns[lane], (x - rows.from) / (end - rows.from))
      if (value === null) return 0
      return (
        heightOf(chart, u, lane, value) *
        ease((x - rows.from + slope) / slope) *
        ease((end + slope - x) / slope)
      )
    })
  }, [chart, rows, size, u, from, to, length])
  const view = useRef<View | null>(null)
  const now = performance.now()
  view.current = viewAt(view.current, rows, recent, now)
  const shapeMs = Math.max(0, view.current.until - now)
  useLaneShape(painter, size, bands, null, shapeMs)

  const { targetMinutes, targetKm } = ride.profile
  const secondsLeft = targetMinutes * 60 - f.seconds,
    metresLeft = targetKm * 1000 - f.distanceM
  const place = () => {
    const bpm = ride.pulse
    if (!target) return t('Gerade ohne Pulsziel', 'No heart rate goal right now')
    if (bpm === undefined) return t('Gerade kein Pulswert', 'No heart rate right now')
    if (bpm < target.min) return num(target.min - bpm) + t(' bpm darunter', ' bpm below')
    return bpm > target.max
      ? num(bpm - target.max) + t(' bpm darüber', ' bpm above')
      : t('Im Bereich', 'In range')
  }
  // Seconds without a pulse count neither inside nor outside, so say how much was measured.
  const partly =
    measured > 0 && f.seconds - measured > 10 && t('gemessen ', 'measured ') + pulseTime(measured)
  const stops = (session.pauses ?? noPauses).filter(({ duration }) => duration > 0).length
  const main: { name: string; value: string; unit?: string; note?: string }[] = [
    {
      name: t('Fahrzeit', 'Ride time'),
      value: elapsed(f.seconds, true),
      note: list(
        targetMinutes > 0 &&
          (secondsLeft > 0
            ? t('noch ', '') + elapsed(Math.ceil(secondsLeft)) + t('', ' left')
            : t('Zeitziel erreicht', 'Time goal reached')),
        stops > 0 && (stops === 1 ? '1 Pause' : stops + t(' Pausen', ' pauses')),
      ),
    },
    {
      name: t('Distanz', 'Distance'),
      ...rideDistance(f.distanceM),
      note:
        targetKm > 0
          ? metresLeft > 0
            ? t('noch ', '') + travelled(Math.ceil(metresLeft)) + t('', ' left')
            : t('Distanzziel erreicht', 'Distance goal reached')
          : undefined,
    },
  ]
  if (zone)
    main.push({
      name: t('In deiner Zone 2', 'In your zone 2'),
      value: zone.measuredSeconds > 0 ? pulseTime(zone.inZoneSeconds) : '–',
      note: list(place(), partly && t('Puls ', 'Heart rate ') + partly),
    })
  // Not before the first target. A workout can also have none at all.
  const reached = sections?.time
  const aimed = sections?.spans.reduce((sum, { from, to }) => sum + to - from, 0) ?? 0
  const partlyAimed =
    reached &&
    aimed - reached.measuredSeconds > 10 &&
    t('mit Puls und Ziel ', 'with heart rate and goal ') + pulseTime(reached.measuredSeconds)
  if (aimed > 0 || (sections && target))
    main.push({
      name: t('Im Pulsziel', 'In heart rate goal'),
      value: reached ? pulseTime(reached.insideSeconds) : '–',
      note: list(place(), partlyAimed),
    })
  if (targets?.kind === 'invalid')
    main.push({
      name: t('Im Pulsziel', 'In heart rate goal'),
      value: '–',
      note: t('Pulsziel nicht lesbar', 'Heart rate goal not readable'),
    })
  const rpm = demo ? undefined : ride.signalsNow.cadenceRpm
  const more: [name: string, value: string][] = [
    [t('Anstieg', 'Climb'), num(f.ascentM) + t(' hm', ' m')],
    [t('Arbeit', 'Work'), work(f.workKj)],
  ]
  if (rpm !== undefined || hasCadence) more.push([t('Kadenz', 'Cadence'), num(rpm) + ' rpm'])
  // Without riding, the last speed and the power set for a demo are no current values.
  // Trainer, strap and cadence sensor keep reporting, and their readings expire by themselves.
  const riding = ride.phase === 'riding'
  const lanes = [
    {
      name: demo ? t('Simulierte Leistung', 'Simulated power') : t('Leistung', 'Power'),
      value: num(demo && !riding ? undefined : ride.watts),
      unit: 'W',
      note: list(
        f.seconds > 0 && 'Ø ' + num(f.avgPowerW) + ' W',
        f.seconds > 0 && t('Spitze ', 'peak ') + num(f.maxPowerW) + ' W',
      ),
    },
    {
      name: t('Puls', 'Heart rate'),
      value: num(ride.pulse),
      unit: 'bpm',
      note: withPulse
        ? list(
            pulse !== undefined && 'Ø ' + num(pulse) + ' bpm',
            target &&
              (zone ? 'Zone 2 ' : t('Pulsziel ', 'Heart rate goal ')) + target.min + '–' + target.max,
            // The time in the zone or in the targets above already says so.
            !zone && !partlyAimed && partly,
          )
        : undefined,
    },
    {
      name: t('Tempo', 'Speed'),
      value: riding ? fixed(f.speedMps * 3.6) : '–',
      unit: 'km/h',
      note: list(
        f.seconds > 0 && 'Ø ' + fixed((f.distanceM * 3.6) / f.seconds) + ' km/h',
        t('Steigung ', 'Gradient ') + grade(f.gradePercent),
      ),
    },
  ]
  const boxes = liveValues(size, rows)
  const lap = Math.floor(f.distanceM / ride.course.length) + 1
  // Pausing saves the ride, so this is exactly when a failed save must stay visible.
  const notices = [ride.phase === 'paused' && ride.pauseReason, ride.warning].filter(Boolean)
  const back = (
    <button type="button" className="lane-button" onClick={close}>
      {t('Zurück zur Fahrt', 'Back to the ride')}
    </button>
  )
  return (
    <dialog
      ref={page}
      className="data-page live-ride"
      aria-label={
        demo ? t('Laufende Probefahrt', 'Current demo ride') : t('Laufende Fahrt', 'Current ride')
      }
      data-narrow={narrow || undefined}
      data-short={short || undefined}
      data-still={ride.phase !== 'riding' || undefined}
      style={{ '--u': u + 'px' } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <div className="live-veil" aria-hidden="true" />
      <header className="menu-bar ride-bar">
        <Logo />
        {backInBar && back}
        <div className="menu-tools">
          <IconButton label={t('Schließen', 'Close')} onClick={close}>
            <X weight="bold" />
          </IconButton>
        </div>
      </header>
      <div className="live-sheet" style={{ height }}>
        <canvas ref={canvas} className="data-lanes" aria-hidden="true" />
        <div className="live-head">
          <div className="live-title">
            <h1>{demo ? t('Probefahrt', 'Demo ride') : t('Deine Fahrt', 'Your ride')}</h1>
            <p>
              <b role="status">{stateOf(ride)}</b>
              {ride.course.title}
              {t(', Runde', ', lap')} {lap}, {ride.course.progress(ride.distance).segment}
            </p>
            {/* Always there, because screen readers miss a status that arrives with its text. */}
            <div className="live-notice" role="status">
              {notices.map((notice, i) => (
                <p key={i}>{notice}</p>
              ))}
            </div>
          </div>
          {!backInBar && back}
          <dl className="live-main">
            {main.map(({ name, value, unit, note }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {value}
                  {unit && <small> {unit}</small>}
                </dd>
                {note && <dd className="live-note">{note}</dd>}
              </div>
            ))}
          </dl>
          <dl className="live-more">
            {more.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Marks
          chart={chart}
          u={u}
          height={height}
          narrow={narrow}
          targets={pulse === undefined ? noBands : aims}
          pauses={session.pauses ?? noPauses}
        />
        <div className="live-lanes">
          {lanes.map(({ name, value, unit, note }, lane) => (
            <div
              key={fields[lane]}
              className="lane-value"
              role="group"
              aria-label={name}
              style={boxes[lane]}
            >
              <span>{name}</span>
              {lane === 1 && !withPulse ? (
                <em>
                  {demo
                    ? t('In der Probefahrt nicht gemessen', 'Not measured in the demo ride')
                    : t('Noch kein Pulswert', 'No heart rate yet')}
                </em>
              ) : (
                <strong>
                  {value}
                  <small> {unit}</small>
                </strong>
              )}
              {note && <em>{note}</em>}
            </div>
          ))}
        </div>
        {samples.length > recentSeconds && (
          <div
            className="data-choice"
            role="group"
            aria-label={t('Zeitraum', 'Period')}
            style={{ top: choiceTop(size, rows) }}
          >
            <button type="button" aria-pressed={!recent} onClick={() => zoom(false)}>
              {t('Ganze Fahrt', 'Whole ride')}
            </button>
            <button type="button" aria-pressed={recent} onClick={() => zoom(true)}>
              {t('Letzte 5 Minuten', 'Last 5 minutes')}
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
