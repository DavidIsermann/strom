import { locale, t } from '../../i18n'
import type { DamagedRide } from './index'

const number = (n: number) => n.toLocaleString(locale)
const rides = (n: number) => (n === 1 ? t('1 Fahrt', '1 ride') : number(n) + t(' Fahrten', ' rides'))
const text = (...parts: (string | false)[]) => parts.filter(Boolean).join(' ')

export const damageLabel: Record<DamagedRide['damage'], string> = {
  samples: t('Messwerte unvollständig oder ungültig', 'Readings incomplete or invalid'),
  workout: t('Trainingsplan beschädigt', 'Training plan damaged'),
  'pulse-zone': t('Pulsbereich beschädigt', 'Heart rate range damaged'),
}

type Found = {
  readonly damaged: ReadonlyArray<Pick<DamagedRide, 'damage'>>
  readonly readableCount: number
}

/** What a person reads before and after agreeing to an incomplete archive. */
export function damageText({ damaged, readableCount }: Found) {
  const plans = damaged.filter((ride) => ride.damage === 'workout').length
  const zones = damaged.filter((ride) => ride.damage === 'pulse-zone').length
  // Both lose the plan and the pulse zone. Only a damaged zone makes that worth naming.
  const reduced = plans + zones
  const missing = damaged.length - reduced
  const lost = zones ? t(' und Pulsbereich', ' and heart rate range') : ''
  const untouched = t('In diesem Browser bleibt alles unverändert.', 'Nothing changes in this browser.')
  return {
    title:
      missing || (plans && zones)
        ? rides(damaged.length) +
          (damaged.length === 1
            ? t(' ist beschädigt', ' is damaged')
            : t(' sind beschädigt', ' are damaged'))
        : zones
          ? zones === 1
            ? t('1 Pulsbereich ist beschädigt', '1 heart rate range is damaged')
            : number(zones) + t(' Pulsbereiche sind beschädigt', ' heart rate ranges are damaged')
          : plans === 1
            ? t('1 Trainingsplan ist beschädigt', '1 training plan is damaged')
            : number(plans) + t(' Trainingspläne sind beschädigt', ' training plans are damaged'),
    problem: text(
      missing > 0 &&
        t(
          `Bei ${rides(missing)} sind die Messwerte unvollständig oder ungültig.`,
          `In ${rides(missing)}, the readings are incomplete or invalid.`,
        ),
      plans > 0 &&
        t(
          `Bei ${rides(plans)} ist nur der Trainingsplan beschädigt, die Messwerte sind vollständig.`,
          `In ${rides(plans)}, only the training plan is damaged. The readings are complete.`,
        ),
      zones > 0 &&
        t(
          `Bei ${rides(zones)} ist nur der Pulsbereich beschädigt, die Messwerte sind vollständig.`,
          `In ${rides(zones)}, only the heart rate range is damaged. The readings are complete.`,
        ),
      t('Es wurde keine Sicherung erstellt.', 'No backup was created.'),
    ),
    offer: readableCount
      ? text(
          t(
            'Du kannst eine unvollständige Sicherung herunterladen.',
            'You can download an incomplete backup.',
          ),
          missing > 0 &&
            t(
              'Fahrten mit beschädigten Messwerten fehlen darin.',
              'It leaves out rides with damaged readings.',
            ),
          plans > 0 &&
            t(
              'Fahrten mit beschädigtem Trainingsplan enthält sie mit allen Messwerten, aber ohne Plan. Auch ihre Zeit im Pulsbereich entfällt, weil sie sich ohne Plan nicht richtig zuordnen lässt.',
              'It includes rides with a damaged training plan with all readings, but without the plan. Their time in the heart rate range is dropped too, because it cannot be assigned correctly without the plan.',
            ),
          zones > 0 &&
            t(
              'Fahrten mit beschädigtem Pulsbereich enthält sie mit allen Messwerten, aber ohne Pulsbereich und ohne Trainingsplan. Die Zeit in den Pulszielen des Plans wäre allein unvollständig.',
              'It includes rides with a damaged heart rate range with all readings, but without the range and the training plan. The time in the plan’s heart rate goals alone would be incomplete.',
            ),
          untouched,
        )
      : text(
          t(
            'Es gibt keine Fahrten mit lesbaren Messwerten.',
            'There are no rides with usable readings.',
          ),
          untouched,
        ),
    /** The button is the consent, so it names what gets lost. */
    consent:
      reduced === 0
        ? readableCount === 1
          ? t('1 übrige Fahrt sichern', 'Back up 1 remaining ride')
          : t(
              number(readableCount) + ' übrige Fahrten sichern',
              'Back up ' + number(readableCount) + ' remaining rides',
            )
        : reduced === readableCount
          ? t(
              `${rides(reduced)} ohne Plan${lost} sichern`,
              `Back up ${rides(reduced)} without plan${lost}`,
            )
          : t(
              `${rides(readableCount)} sichern, davon ${number(reduced)} ohne Plan${lost}`,
              `Back up ${rides(readableCount)}, ${number(reduced)} of them without plan${lost}`,
            ),
    /** `count` is the number of rides in the finished file. */
    done: (count: number) =>
      [
        t('Unvollständige Sicherung gestartet · ', 'Incomplete backup started · ') + rides(count),
        reduced > 0 &&
          (reduced === count ? '' : `davon ${number(reduced)} `) +
            t('ohne Trainingsplan', 'without training plan') +
            lost,
        missing > 0 &&
          number(missing) + (missing === 1 ? t(' fehlt', ' is missing') : t(' fehlen', ' are missing')),
      ]
        .filter(Boolean)
        .join(', '),
  }
}
