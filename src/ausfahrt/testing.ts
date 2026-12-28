import { vi } from 'vitest'
import { standardBike } from '../training/profile'
import { JointRide, type LinkEvents, type OpenLink, type OwnPosition } from './index'

/** A fixed clock, a timer that follows it and a wire that delivers at once and in order. */
export function bench() {
  let ms = 0
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const ends = new Set<{ on: LinkEvents; cut: boolean }>()
  const sent: string[] = []

  function wire() {
    const end = {
      on: undefined as unknown as LinkEvents,
      cut: false,
      closed: 0,
      opened: 0,
      texts: [] as string[],
    }
    const open: OpenLink = (on) => {
      end.on = on
      end.opened++
      ends.add(end)
      return {
        send(text) {
          sent.push(text)
          end.texts.push(text)
          if (!end.cut)
            for (const other of [...ends]) if (other !== end && !other.cut) other.on.message(text)
        },
        close() {
          end.closed++
          ends.delete(end)
        },
      }
    }
    return { open, end }
  }

  function rider(alias: string, start: Partial<OwnPosition> = {}) {
    const own: OwnPosition = {
      route: 'city',
      distanceM: 0,
      speedMps: 0,
      phase: 'ready',
      leg: 0,
      ...start,
    }
    const joint = new JointRide(
      () => ({ ...own }),
      () => ms,
    )
    const { open, end } = wire()
    const me = { alias, rider: standardBike }
    return {
      own,
      joint,
      end,
      host: () => {
        joint.host(open, me)
        end.on.open()
      },
      join: () => {
        joint.join(open, me)
        end.on.open()
      },
      get status() {
        return joint.getState().status
      },
    }
  }
  type Rider = ReturnType<typeof rider>

  return {
    sent,
    rider,
    now: () => ms,
    /** Moves everyone who rides, then the clock. */
    pass(milliseconds: number, ...riders: Rider[]) {
      for (let left = milliseconds; left > 0; left -= 50) {
        const step = Math.min(50, left)
        ms += step
        for (const { own } of riders)
          if (own.phase === 'riding') own.distanceM += (own.speedMps * step) / 1000
        vi.advanceTimersByTime(step)
      }
    },
  }
}
