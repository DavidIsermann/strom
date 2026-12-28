import { t } from '../i18n'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { UsersIcon } from '@phosphor-icons/react/dist/csr/Users'
import { workoutPosition, type CompanionMarker } from '../ausfahrt'
import { RideRoom, type RoomState } from '../ausfahrt/room'
import type { Workout } from '../training/session'
import { distance } from './format'
import './together.css'

const Room = createContext<RideRoom | null>(null)

/** One opt-in connection per window. It never follows the user into the next workout. */
export function RoomProvider({ ride, children }: { ride: Workout; children: ReactNode }) {
  const room = useMemo(() => new RideRoom(workoutPosition(ride)), [ride])
  const active = !!ride.session
  const wasRiding = useRef(active)
  useEffect(() => {
    if (wasRiding.current && !active) room.leave()
    wasRiding.current = active
  }, [active, room])
  useEffect(() => {
    window.addEventListener('pagehide', room.leave)
    return () => {
      window.removeEventListener('pagehide', room.leave)
      room.leave()
    }
  }, [room])
  return <Room.Provider value={room}>{children}</Room.Provider>
}

export function useRoom() {
  const room = useContext(Room)
  if (!room) throw Error('Missing RideRoom')
  return room
}

// Standalone map and server renders have no connection.
const idle: RoomState = { step: 'idle', joint: { status: 'off' } }
const offline = () => idle
const noop = () => () => {}
export function useRoomState() {
  const room = useContext(Room)
  return useSyncExternalStore(room?.subscribe ?? noop, room?.getState ?? offline, offline)
}

/** A map still moves when we are standing at the side of the road.
 * Only redraw its own layer. An unpaired ride never installs an interval. */
export function useCompanion(active = true) {
  const room = useContext(Room)
  const { joint } = useRoomState()
  const companion = joint.companion
  const tracking = active && companion?.course === 'same' && joint.status === 'together'
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!tracking) return
    const id = window.setInterval(() => refresh((n) => n + 1), 250)
    return () => window.clearInterval(id)
  }, [tracking])
  const point = active && companion && room?.joint.marker()
  return point ? { ...point, alias: companion.alias } : null
}
export type PartnerPin = CompanionMarker & { alias: string }

export function separation(marker: CompanionMarker) {
  if (marker.stale) return t('Letzter Standort', 'Last location')
  const { gapM } = marker
  if (Math.abs(gapM) < 2) return t('Auf gleicher Höhe', 'Level with you')
  return distance(Math.abs(gapM)) + (gapM > 0 ? t(' voraus', ' ahead') : t(' zurück', ' behind'))
}

export function statusText({ joint, step }: RoomState) {
  if (joint.status === 'interrupted') return t('Signal fehlt', 'No signal')
  if (joint.status === 'full') return t('Bereits zu zweit', 'Already riding together')
  if (joint.status === 'ended') return t('Wieder allein', 'Alone again')
  if (joint.status === 'disconnected') return t('Verbindung beendet', 'Connection ended')
  if (joint.status === 'unanswered') return t('Keine Antwort', 'No answer')
  if (joint.companion?.course === 'other-version')
    return t('Andere Streckenversion', 'Different route version')
  if (joint.companion?.course === 'other-route') return t('Andere Strecke', 'Different route')
  if (joint.companion?.phase === 'paused') return t('Pausiert', 'Paused')
  if (joint.companion?.phase === 'ready') return t('Am Start', 'At the start')
  if (joint.companion?.phase === 'riding') return t('Unterwegs', 'Riding')
  if (step === 'accepting' || step === 'connecting' || step === 'preparing')
    return t('Verbinde …', 'Connecting …')
  return t('Warte auf Antwort', 'Waiting for an answer')
}

export function RoomButton({
  open,
  place,
}: {
  open: () => void
  place: 'home' | 'welcome' | 'ride' | 'minimal' | 'map'
}) {
  const state = useRoomState()
  const { joint, step } = state
  const partner = joint.companion
  const active = step !== 'idle'
  const pin = useCompanion(place === 'ride' || place === 'minimal')
  if (!active && place !== 'home' && place !== 'map') return null
  const detail = pin && !pin.stale && partner?.phase === 'riding' ? separation(pin) : statusText(state)
  const name = partner?.alias ?? (active ? detail : t('Zu zweit', 'Together'))
  return (
    <button
      type="button"
      className={'joint-link joint-' + place}
      aria-label={t('Gemeinsam fahren', 'Ride together')}
      aria-description={partner ? name + ' · ' + detail : name}
      title={active ? (partner ? name + ' · ' + detail : name) : t('Gemeinsam fahren', 'Ride together')}
      data-state={partner && joint.status === 'together' ? 'together' : active ? 'waiting' : undefined}
      onClick={open}
    >
      <UsersIcon weight={active ? 'fill' : 'bold'} />
      <span>
        {name}
        {partner && (place === 'ride' || place === 'minimal') && <small>{detail}</small>}
      </span>
    </button>
  )
}
