import { t } from '../i18n'
import { useEffect, useState } from 'react'
import type { SensorConnection } from '../sensors'
import type { Workout } from '../training/session'
import { signalWindowMs } from '../training/signal'
import { fixed, num } from './format'
import { trainerClaims, type FeatureAnswer } from './trainerClaims'

function SignalChart({ ride }: { ride: Workout }) {
  const { dots, max, lastMs, limited } = ride.trainerTrace
  const top = Math.max(10, Math.ceil(max / 5) * 5)
  const missing = ride.deviceReading('trainer').powerW === undefined
  return (
    <div className="trace-live">
      <div className="trace-caption">
        <span>{t('Leistung · letzte 15 s', 'Power · last 15 s')}</span>
        <b>{dots.length ? 'Max. ' + num(max) + ' W' : '–'}</b>
      </div>
      <svg
        viewBox="0 0 300 52"
        role="img"
        aria-label={
          dots.length
            ? (limited ? t('Mindestens ', 'At least ') : '') +
              dots.length +
              t(
                ' Leistungsmesswerte in den letzten 15 Sekunden, maximal ',
                ' power readings in the last 15 seconds, at most ',
              ) +
              num(max) +
              t(' Watt', ' watts')
            : t(
                'Keine Leistungsmesswerte in den letzten 15 Sekunden',
                'No power readings in the last 15 seconds',
              )
        }
      >
        <path d="M0 3H300M0 26H300M0 49H300" stroke="currentColor" opacity=".23" fill="none" />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={'M' + (i + 1) * 20 + ' 45v4'} stroke="currentColor" opacity=".55" />
        ))}
        {dots.map(({ age, watts }, i) => {
          const x = 298 - (296 * age) / signalWindowMs
          const y = 49 - (46 * watts) / top
          return (
            <path
              key={i}
              d={'M' + x + ' 49V' + y + 'm0 1.25v-2.5'}
              stroke="var(--lime)"
              opacity={i === 0 && !missing ? 1 : 0.67}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
          )
        })}
      </svg>
      <div className="trace-caption">
        <span>
          {dots.length
            ? (limited ? '≥ ' : '') +
              dots.length +
              (dots.length === 1 ? t(' Messwert', ' reading') : t(' Messwerte', ' readings'))
            : t('Kein Wattwert', 'No power reading')}
        </span>
        <span>
          {lastMs === undefined
            ? t('Warte auf die Rolle', 'Waiting for the trainer')
            : lastMs < 1000
              ? t('Gerade empfangen', 'Just received')
              : lastMs > 60_000
                ? t('Seit über 1 min still', 'Silent for over 1 min')
                : t('Zuletzt vor ', 'Last reading ago: ') + fixed(lastMs / 1000) + ' s'}
        </span>
      </div>
    </div>
  )
}

function Details({ ride, device }: { ride: Workout; device: SensorConnection }) {
  const [answer, setAnswer] = useState<FeatureAnswer>()
  const features = answer?.device === device ? answer.features : undefined
  const { cadenceRpm } = ride.deviceReading('trainer')
  useEffect(() => {
    let active = true
    const read = device.readFeatures
    if (read)
      void read().then(
        (features) => {
          if (active) setAnswer({ device, features })
        },
        () => {
          if (active) setAnswer({ device })
        },
      )
    return () => {
      active = false
    }
  }, [device])
  return (
    <>
      <SignalChart ride={ride} />
      <p>
        {cadenceRpm !== undefined
          ? t('Die Rolle sendet eine Trittfrequenz.', 'The trainer sends a cadence.')
          : features?.cadence
            ? t(
                'Die Rolle unterstützt laut Geräteangabe die Trittfrequenz. Aktuell kommt kein Kurbelwert an.',
                'According to the device, the trainer supports cadence. No crank reading is arriving right now.',
              )
            : t(
                'Aktuell kommt keine Trittfrequenz von der Rolle.',
                'No cadence is coming from the trainer right now.',
              )}
        {ride.deviceReading('cadence').cadenceRpm !== undefined
          ? t(' Strom verwendet den separaten Kurbelsensor.', ' Strom uses the separate crank sensor.')
          : cadenceRpm === undefined
            ? t(
                ' Strom schätzt nur die Pedalbewegung im Bild.',
                ' Strom only estimates the pedalling on screen.',
              )
            : ''}
      </p>
      <p className="trainer-claims" role="status">
        {trainerClaims(device, answer)}
      </p>
    </>
  )
}

export function SignalCheck({ ride, device }: { ride: Workout; device: SensorConnection }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="signal-check" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t('Signal prüfen', 'Check signal')}</summary>
      {open && <Details ride={ride} device={device} />}
    </details>
  )
}
