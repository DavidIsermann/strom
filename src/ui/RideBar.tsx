import { t } from '../i18n'
import type { ReactNode } from 'react'
import type { Workout } from '../training/session'
import { elapsed, num, travelled } from './format'
import { X } from './icons'
import { IconButton, Logo } from './shared'
import './menu-bar.css'

/** Header of a page that opens over the start or over a ride. A ride keeps its values in view. */
export function RideBar({
  ride,
  close,
  title,
  children,
}: {
  ride: Workout
  close: () => void
  title: string
  children?: ReactNode
}) {
  return (
    <header className="menu-bar ride-bar">
      <Logo />
      <strong>{title}</strong>
      <div className="menu-tools">
        {ride.session && (
          <p className="ride-live">
            <b>{num(ride.watts)} W</b> {travelled(ride.frame.distanceM)}{' '}
            {elapsed(ride.frame.seconds, true)}
            {!ride.running && t(' · Pausiert', ' · paused')}
          </p>
        )}
        {children}
        <IconButton label={t('Schließen', 'Close')} onClick={close}>
          <X weight="bold" />
        </IconButton>
      </div>
    </header>
  )
}
