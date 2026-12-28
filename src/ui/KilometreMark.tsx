import { t } from '../i18n'
import './kilometre-mark.css'

/** A full 5 km mark, as a strip in the type and the three lanes of the cockpit.
 * The note names the place, or a goal or lap reached at the same moment. */
export function KilometreMark({ km, note }: { km: number; note: string }) {
  return (
    <div className="kilometre-mark" role="status">
      <b>{km} km</b> <span>{t('gefahren', 'ridden')}</span> <small>{note}</small>
    </div>
  )
}
