import { t } from '../i18n'
import type { Workout } from '../training/session'

/** Pairing must run synchronously inside the initiating click in Chrome. */
export function StartActions({
  ride,
  ready,
  pair,
}: {
  ride: Workout
  ready: boolean
  pair: () => void
}) {
  const connected = !!ride.devices.trainer
  const searching = !connected && ride.pairing.trainer
  return (
    <div className="start-ride">
      <button
        type="button"
        className="lane-button"
        disabled={connected ? !ready : searching}
        onClick={connected ? () => ride.start('trainer') : pair}
      >
        {connected
          ? t('Losfahren', 'Start riding')
          : searching
            ? t('Suche…', 'Searching…')
            : t('Hardware verbinden', 'Connect hardware')}
      </button>
    </div>
  )
}
