import { t } from '../i18n'
import type { SensorConnection, TrainerFeatures } from '../sensors'

/** What one connection said about itself. No `features` means it was asked but gave no usable answer. */
export type FeatureAnswer = { device: SensorConnection; features?: TrainerFeatures }

/** One sentence on grade simulation for the current connection. An answer from another one counts as none. */
export function trainerClaims(device: SensorConnection, answer?: FeatureAnswer) {
  if (!device.readFeatures) {
    const unknown = t(
      'Ob die Rolle Steigungen simulieren kann, ist unbekannt. ',
      'It is unknown whether the trainer can simulate gradients. ',
    )
    return device.protocol.endsWith('Mac')
      ? unknown +
          t(
            'Zum Prüfen trenne die Rolle und wähle in Chrome „Verbinden“.',
            'To check, disconnect the trainer and choose “Connect” in Chrome.',
          )
      : unknown +
          t('Diese Verbindung (', 'This connection (') +
          device.protocol +
          t(') liefert nur Messwerte.', ') only sends readings.')
  }
  if (answer?.device !== device)
    return t(
      'Strom liest gerade, ob die Rolle Steigungen simulieren kann …',
      'Strom is reading whether the trainer can simulate gradients …',
    )
  const { features } = answer
  if (!features)
    return t(
      'Ob die Rolle Steigungen simulieren kann, ist unbekannt. Keine Antwort vom Gerät. Du kannst die Verbindung zum Prüfen neu aufbauen.',
      'It is unknown whether the trainer can simulate gradients. No answer from the device. You can reconnect to check.',
    )
  return (
    t('Laut Gerät ', 'According to the device, ') +
    (features.bikeSimulation && features.powerTarget
      ? t('sind Steigung und Zielleistung steuerbar.', 'gradient and target power can be controlled.')
      : features.bikeSimulation
        ? t(
            'ist die Steigung steuerbar, die Zielleistung nicht.',
            'gradient can be controlled, target power cannot.',
          )
        : features.powerTarget
          ? t(
              'ist nur die Zielleistung steuerbar, die Steigung nicht.',
              'only target power can be controlled, gradient cannot.',
            )
          : t(
              'sind weder Steigung noch Zielleistung steuerbar.',
              'neither gradient nor target power can be controlled.',
            ))
  )
}
