import { t } from '../i18n'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Playback } from '../training/replay'
import type { Circuit } from '../world/course'
import { CaretLeft, CaretRight, MapPin, X } from './icons'
import { IconButton } from './shared'
import { elapsed, travelled } from './format'
import { replayLaps, replayPlaces } from './replayPlaces'

interface Props {
  course: Circuit
  playback: Playback
  initialLap: number
  close: (selected?: number) => void
}

export function PlacePicker({ course, playback, initialLap, close }: Props) {
  const panel = useRef<HTMLDialogElement>(null)
  const [lap, setLap] = useState(initialLap)
  const places = useMemo(() => replayPlaces(course, playback, lap), [course, playback, lap])
  const laps = replayLaps(course, playback)
  const current = places.reduce((at, p, i) => (p.seconds <= playback.seconds ? i : at), -1)
  useLayoutEffect(() => {
    const dialog = panel.current!
    if (!dialog.open) dialog.showModal()
    const active =
      dialog.querySelector<HTMLButtonElement>('[aria-current="location"]') ??
      dialog.querySelector<HTMLButtonElement>('ol button')
    active?.focus({ preventScroll: true })
    active?.scrollIntoView({ block: 'center' })
    const list = dialog.querySelector('ol')!
    const observer = new ResizeObserver(() => {
      // Retain a keyboard selection when rotating or resizing the window.
      // Scrolling the list by hand must remain independent of focus.
      const current = document.activeElement
      if (current && list.contains(current)) current.scrollIntoView({ block: 'center' })
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [lap])
  return (
    <dialog
      className="replay-places"
      ref={panel}
      aria-label={t('Orte der Fahrt', 'Places on the ride')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <div className="places-head">
          <h2>{t('Orte der Fahrt', 'Places on the ride')}</h2>
          {laps > 1 && (
            <div>
              <IconButton
                label={t('Vorherige Runde', 'Previous lap')}
                onClick={() => setLap(lap - 1)}
                disabled={lap === 0}
              >
                <CaretLeft weight="bold" />
              </IconButton>
              <span>
                {t('Runde', 'Lap')} {lap + 1} / {laps}
              </span>
              <IconButton
                label={t('Nächste Runde', 'Next lap')}
                onClick={() => setLap(lap + 1)}
                disabled={lap === laps - 1}
              >
                <CaretRight weight="bold" />
              </IconButton>
            </div>
          )}
          <IconButton label={t('Orte schließen', 'Close places')} onClick={() => close()}>
            <X />
          </IconButton>
        </div>
        <ol
          onKeyDown={(e) => {
            const buttons = e.currentTarget.querySelectorAll('button')
            const i = Array.from(buttons).indexOf(e.target as HTMLButtonElement)
            if (i === -1) return
            const target =
              e.key === 'ArrowDown'
                ? i + 1
                : e.key === 'ArrowUp'
                  ? i - 1
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? buttons.length - 1
                      : -1
            if (target < 0 || target >= buttons.length) return
            e.preventDefault()
            buttons[target].focus()
          }}
        >
          {places.map(({ along, seconds, name }, i) => (
            <li key={along}>
              <button
                type="button"
                onClick={() => close(seconds)}
                aria-current={lap === initialLap && i === current ? 'location' : undefined}
              >
                <time>{elapsed(seconds, playback.duration >= 3600)}</time>
                <span>{name}</span>
                <small>{travelled(along)}</small>
              </button>
            </li>
          ))}
        </ol>
        <p>
          <MapPin weight="fill" />{' '}
          {t('Zum Ort springen und die Kamera ausrichten.', 'Jump to the place and align the camera.')}
        </p>
      </div>
    </dialog>
  )
}
