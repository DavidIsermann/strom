import { t } from '../i18n'
import { useState } from 'react'
import type { Workout } from '../training/session'
import './pulse-setup.css'

const guide = 'https://support.whoop.com/s/article/Heart-Rate-Broadcast'

/** First setup of a WHOOP band. It pairs like any other sensor with the Heart Rate Service. */
export function WhoopSetup({ ride, mac }: { ride: Workout; mac: boolean }) {
  return (
    <details className="whoop-setup">
      <summary>{t('WHOOP verwenden', 'Use WHOOP')}</summary>
      <ol>
        <li>
          {t(
            'Lege das Band an. Tippe in der WHOOP-App oben rechts auf dein Gerät und schalte',
            'Put on the band. In the WHOOP app, tap your device at the top right and turn on',
          )}{' '}
          <b>HR Broadcast</b> {t('ein.', '.')}
        </li>
        <li>
          {t(
            'Trenne bei Bedarf andere Empfänger wie Radcomputer oder Trainings-Apps.',
            'Disconnect other receivers such as bike computers or training apps if needed.',
          )}
        </li>
        <li>
          {t(
            'Klicke beim Pulssensor auf „Verbinden“ und wähle dein WHOOP oder seine Seriennummer.',
            'Click “Connect” next to the heart rate sensor and choose your WHOOP or its serial number.',
          )}
        </li>
        <li>
          {t(
            'Sobald „Live“ und dein Puls in bpm erscheinen, kannst du losfahren.',
            'Once “Live” and your heart rate in bpm appear, you can start riding.',
          )}
        </li>
      </ol>
      <p>
        {t(
          'Band nicht in der Liste? Schalte die Übertragung in der App aus und wieder ein',
          'Band not in the list? Turn the broadcast in the app off and on again',
        )}
        {mac && t(' oder probiere die Mac-Suche', ' or try the Mac search')}.{' '}
        <button
          type="button"
          className="scan-all"
          disabled={ride.pairing.heart}
          onClick={() => void ride.pair('heart', 'all')}
        >
          {t('Alle Bluetooth-Geräte anzeigen', 'Show all Bluetooth devices')}
        </button>
      </p>
      <p>
        {t(
          'Strom empfängt den Puls direkt vom Band. Ein WHOOP-Login ist nicht nötig.',
          'Strom receives the heart rate directly from the band. No WHOOP login is needed.',
        )}{' '}
        <a href={guide} target="_blank" rel="noreferrer">
          {t('Anleitung des Herstellers', 'Manufacturer’s guide')}
        </a>
      </p>
    </details>
  )
}

/** Mounted once per connection. A link without a fresh reading is not a working pulse. */
export function PulseCheck({ live }: { live: boolean }) {
  const [seen, setSeen] = useState(live)
  if (live && !seen) setSeen(true)
  if (live) return null
  return (
    <p className="pulse-check">
      {seen
        ? t('Der Puls kommt gerade nicht mehr an.', 'Your heart rate has stopped arriving.')
        : t('Es ist noch kein Puls angekommen.', 'No heart rate has arrived yet.')}{' '}
      {t(
        'Prüfe den Hautkontakt und bei WHOOP die Einstellung „HR Broadcast“.',
        'Check the skin contact and, for WHOOP, the “HR Broadcast” setting.',
      )}
    </p>
  )
}
