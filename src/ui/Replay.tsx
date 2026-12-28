import { t } from '../i18n'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { PlacePicker } from './PlacePicker'
import { replayLaps, replayPlaces } from './replayPlaces'
import type { Review } from '../training/replay'
import { circuits } from '../world/course'
import { elapsed, fixed, travelled, num } from './format'
import { IconButton } from './shared'
import { cameraText, cameraOrder } from './Settings'
import {
  ArrowLeft,
  ArrowsHorizontal,
  Lightning,
  Rewind,
  FastForward,
  Drop,
  Play,
  Pause,
  Camera,
  CameraRotate,
  Sun,
  SunHorizon,
  MoonStars,
  ArrowsInSimple,
  ArrowsOutSimple,
  Heart,
  ArrowCounterClockwise,
  MapPin,
  CaretDown,
} from './icons'
import './replay.css'

interface Props {
  review: Review
  change: (review: Review) => void
  close: () => void
  photo: () => void
  ready: boolean
  message: string
  full: boolean
  expand: () => void
}

export function Replay({ review, change, close, photo, ready, message, full, expand }: Props) {
  const { playback, options } = review
  const { camera, light } = options
  useSyncExternalStore(playback.subscribe, playback.snapshot)
  const { seconds, duration, playing, rate } = playback
  const { motion, along, powerW, heartRateBpm } = playback.point()
  const course = circuits[options.route]
  const end = seconds >= duration
  const picker = useRef<HTMLButtonElement>(null)
  const [placesOpen, setPlacesOpen] = useState(false)
  const resumeAfterPicker = useRef(false)
  const laps = replayLaps(course, playback)
  const lap = Math.min(laps - 1, Math.floor(along / course.length))
  const places = useMemo(() => replayPlaces(course, playback, lap), [course, playback, lap])
  const canJump = laps > 1 || places.length > 1
  const name = course.progress(motion.distanceM).segment
  const selected = places.find((p) => p.seconds > 0 && Math.abs(p.seconds - seconds) < 0.001)
  function showPlaces() {
    if (!canJump || placesOpen) return
    resumeAfterPicker.current = playback.playing
    if (playback.playing) playback.toggle()
    setPlacesOpen(true)
  }
  function finishPlaces(target?: number) {
    setPlacesOpen(false)
    if (target !== undefined) {
      if (playback.orbit) playback.resetView()
      playback.seek(target)
    } else if (resumeAfterPicker.current && !playback.playing) playback.toggle()
    requestAnimationFrame(() => picker.current?.focus({ preventScroll: true }))
  }
  const stage = useRef<HTMLElement>(null)
  const resume = useRef(false)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const nextCamera = () => {
    if (playback.orbit) return playback.resetView()
    const next = cameraOrder[(cameraOrder.indexOf(camera) + 1) % cameraOrder.length]
    change({ playback, options: { ...options, camera: next } })
  }
  const nextLight = () =>
    change({
      playback,
      options: { ...options, light: light === 'day' ? 'sunset' : light === 'sunset' ? 'dusk' : 'day' },
    })
  const toggle = () => playback.toggle()
  useEffect(() => {
    stage.current?.focus({ preventScroll: true })
    const pauseOnHide = () => playback.suspend()
    document.addEventListener('visibilitychange', pauseOnHide)
    return () => document.removeEventListener('visibilitychange', pauseOnHide)
  }, [playback])
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (placesOpen || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
      const key = e.key.toLowerCase()
      if (e.repeat && !['arrowleft', 'arrowright', 'w', 'a', 's', 'd', '+', '-', '='].includes(key))
        return
      switch (key) {
        case 'escape':
          close()
          break
        case 'm':
          if (!canJump) return
          showPlaces()
          break
        case 'p':
          if (ready) photo()
          break
        case 'f':
          expand()
          break
        case 'c':
          nextCamera()
          break
        case 'a':
        case 'd':
          playback.framePhoto(key === 'd' ? 0.125 : -0.125, 0)
          break
        case 'w':
        case 's':
          playback.framePhoto(0, key === 'w' ? 0.1 : -0.1)
          break
        case '+':
        case '=':
        case '-':
          playback.framePhoto(0, 0, key === '-' ? 1 / 1.1 : 1.1)
          break
        case 'arrowright':
          playback.seek(playback.seconds + (e.shiftKey ? 60 : 5))
          break
        case 'arrowleft':
          playback.seek(playback.seconds - (e.shiftKey ? 60 : 5))
          break
        case ' ':
          if (e.target instanceof HTMLButtonElement) return
          toggle()
          break
        case 'home':
          playback.seek(0)
          break
        case 'end':
          playback.seek(playback.duration)
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  function endScrub() {
    if (resume.current && !playback.playing && playback.seconds < duration) playback.toggle()
    resume.current = false
  }
  return (
    <section className="replay" ref={stage} tabIndex={-1} aria-label={t('3D-Rückblick', '3D replay')}>
      {ready && (
        <div
          className="replay-grab"
          aria-hidden="true"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
            stage.current?.focus({ preventScroll: true })
          }}
          onPointerMove={(e) => {
            const previous = drag.current
            if (!previous || previous.id !== e.pointerId) return
            const dx = e.clientX - previous.x,
              dy = e.clientY - previous.y
            if (!playback.orbit && Math.hypot(dx, dy) < 4) return
            previous.x = e.clientX
            previous.y = e.clientY
            playback.framePhoto(
              (dx * 2 * Math.PI) / Math.max(500, e.currentTarget.clientWidth),
              (-dy * 3) / e.currentTarget.clientHeight,
            )
          }}
          onLostPointerCapture={() => {
            drag.current = null
          }}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey || !e.deltaY || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return
            const dy = e.deltaY * (e.deltaMode === 0 ? 1 : 18)
            playback.framePhoto(0, 0, Math.exp(Math.max(-0.24, Math.min(0.24, -dy * 0.0019))))
          }}
        />
      )}
      <header>
        <button
          className="replay-back"
          onClick={close}
          aria-label={
            playback.open ? t('Zur Pause', 'To the pause') : t('Zur Auswertung', 'To the analysis')
          }
        >
          <ArrowLeft weight="bold" />{' '}
          <span>
            {playback.open ? t('Zur Pause', 'To the pause') : t('Zur Auswertung', 'To the analysis')}
          </span>
        </button>
        <div className="replay-title">
          <span>
            <ArrowCounterClockwise weight="bold" /> {t('Rückblick', 'Replay')}
          </span>
          <strong>{course.title}</strong>
        </div>
        <nav aria-label={t('Ansicht', 'View')}>
          {playback.hasBottle && (
            <IconButton
              label={t('Trinkszene abspielen', 'Play drinking scene')}
              title={t('Zur nächsten Trinkszene', 'To the next drinking scene')}
              onClick={() => playback.nextBottle()}
            >
              <Drop />
            </IconButton>
          )}
          <IconButton label={t('Tageszeit wechseln', 'Change time of day')} onClick={nextLight}>
            {light === 'day' ? <Sun /> : light === 'sunset' ? <SunHorizon /> : <MoonStars />}
          </IconButton>
          <IconButton
            label={
              playback.orbit
                ? t('Freie Kamera zurücksetzen (C)', 'Reset free camera (C)')
                : t('Kamera wechseln (C)', 'Switch camera (C)')
            }
            onClick={nextCamera}
            title={
              playback.orbit
                ? t('Freie Kamera zurücksetzen (C)', 'Reset free camera (C)')
                : cameraText[camera] + t(' · Kamera wechseln (C)', ' · switch camera (C)')
            }
          >
            {playback.orbit ? <ArrowCounterClockwise /> : <CameraRotate />}
          </IconButton>
          <IconButton
            label={
              full
                ? t('Vollbild beenden (F)', 'Exit full screen (F)')
                : t('Vollbild (F)', 'Full screen (F)')
            }
            onClick={expand}
          >
            {full ? <ArrowsInSimple /> : <ArrowsOutSimple />}
          </IconButton>
          {!playing && ready && !placesOpen && (
            <span className="replay-hint">
              <ArrowsHorizontal weight="bold" />
              {playback.orbit
                ? t('Scrollen zum Zoomen', 'Scroll to zoom')
                : t('Zum Drehen ziehen', 'Drag to turn')}
            </span>
          )}
        </nav>
      </header>
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      <footer>
        <div className="replay-readings">
          <div className="replay-location">
            {canJump ? (
              <button
                type="button"
                className="replay-where"
                ref={picker}
                aria-label={t('Orte der Fahrt', 'Places on the ride')}
                aria-keyshortcuts="M"
                title={t('Zu einem Ort springen (M)', 'Jump to a place (M)')}
                aria-haspopup="dialog"
                aria-expanded={placesOpen}
                onClick={showPlaces}
              >
                <MapPin weight="fill" />
                <strong>{selected?.name ?? name}</strong>
                <CaretDown weight="bold" />
              </button>
            ) : (
              <strong>{name}</strong>
            )}
            <span>{travelled(along)}</span>
          </div>
          <div className="replay-meters">
            <span>
              <Lightning weight="fill" />
              {num(powerW)} <small>W</small>
            </span>
            <span>
              {fixed(motion.speedMps * 3.6)} <small>km/h</small>
            </span>
            {heartRateBpm != null && (
              <span>
                <Heart weight="fill" />
                {num(heartRateBpm)} <small>bpm</small>
              </span>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={duration}
          step="any"
          className="replay-scrub"
          style={{ '--done': (seconds / duration) * 100 + '%' } as CSSProperties}
          value={seconds}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            resume.current = playback.playing
            if (resume.current) playback.toggle()
          }}
          onLostPointerCapture={endScrub}
          onChange={(event) => playback.seek(event.currentTarget.valueAsNumber)}
          aria-label={t('Zeit im Rückblick', 'Time in the replay')}
          aria-valuetext={elapsed(seconds) + t(' von ', ' of ') + elapsed(duration)}
        />
        <div className="replay-bar">
          <div className="replay-elapsed">
            <time>{elapsed(seconds)}</time> <span>/ {elapsed(duration)}</span>
          </div>
          <div className="replay-transport">
            <IconButton
              label={t('10 Sekunden zurück', '10 seconds back')}
              onClick={() => playback.seek(seconds - 10)}
            >
              <Rewind weight="fill" />
            </IconButton>
            <button
              type="button"
              className="replay-play"
              disabled={!ready}
              onClick={toggle}
              aria-label={
                end
                  ? t('Von vorn abspielen', 'Play from the start')
                  : playing
                    ? t('Wiedergabe pausieren', 'Pause playback')
                    : t('Wiedergabe starten', 'Start playback')
              }
            >
              {end ? (
                <ArrowCounterClockwise weight="bold" />
              ) : playing ? (
                <Pause weight="fill" />
              ) : (
                <Play weight="fill" />
              )}
            </button>
            <IconButton
              label={t('10 Sekunden vor', '10 seconds forward')}
              onClick={() => playback.seek(seconds + 10)}
            >
              <FastForward weight="fill" />
            </IconButton>
          </div>
          <div className="replay-actions">
            <button
              className="replay-rate"
              onClick={() => playback.nextRate()}
              title={t('Abspieltempo', 'Playback speed')}
              aria-label={t('Abspieltempo', 'Playback speed')}
            >
              {String(rate).replace('.', t(',', '.'))}×
            </button>
            <button
              type="button"
              onClick={photo}
              aria-label={t('Streckenfoto speichern (P)', 'Save photo (P)')}
              title={t('Streckenfoto speichern (P)', 'Save photo (P)')}
              disabled={!ready}
            >
              <Camera weight="bold" />
              <span>{t('Foto', 'Photo')}</span>
            </button>
          </div>
        </div>
      </footer>
      {placesOpen && (
        <PlacePicker course={course} playback={playback} initialLap={lap} close={finishPlaces} />
      )}
    </section>
  )
}
