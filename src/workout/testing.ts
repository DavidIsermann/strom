import {
  createWorkout,
  dispatch,
  restoreWorkout,
  slowPacing,
  storeWorkout,
  view,
  type Event,
  type Limits,
  type Plan,
  type PulseGoal,
  type SectionRef,
  type Tick,
} from '.'

/** Shared by the tests only. */
// Invented numbers for the tests, no training advice.
export const limits: Limits = {
  acceptedMaxWatts: 180,
  device: { minWatts: 30, maxWatts: 600, stepWatts: 1 },
}
export const zone: PulseGoal = { kind: 'pulse', min: 120, max: 130, startWatts: 120, pacing: slowPacing }
export const watts = (n: number) => ({ kind: 'power', watts: n }) as const
export const free = { kind: 'free' } as const

export function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(freeze)
  }
  return value
}

/** Commands are meant for the running section, unless a test says otherwise. */
export type Command<E = Event> = E extends { at: SectionRef } ? Omit<E, 'at'> & { at?: SectionRef } : E
type Live = Partial<Omit<Tick, 'atMs' | 'activeSeconds'>>
/** Trainer that answers and follows at once, unless a test says otherwise. */
export function rig(plan: Plan, live: Live = {}) {
  let state = freeze(createWorkout(freeze(plan)))
  let atMs = 5_000
  let activeSeconds = 0
  let answering = true
  let now: Live = {
    riding: true,
    connected: true,
    heartRateBpm: 125,
    heartRateAgeSeconds: 0,
    ...live,
  }
  const send = (event: Command) => {
    const { state: next, refused } = dispatch(state, { at: view(state).section, ...event } as Event)
    state = freeze(next)
    return refused
  }
  const tick = () => {
    const powerW = 'powerW' in now ? now.powerW : (view(state).requested.watts ?? 100)
    send({ type: 'tick', riding: true, connected: true, ...now, powerW, atMs, activeSeconds })
    const { seq, answer } = view(state).requested
    if (answering && answer === 'pending') send({ type: 'answer', seq, ok: true })
  }
  tick()
  return {
    send,
    tick,
    set: (next: Live) => void (now = { ...now, ...next }),
    /** Return to a trainer that delivers exactly the request. */
    follow: () => void delete now.powerW,
    mute: () => void (answering = false),
    ride(seconds: number, step = 0.5) {
      for (let t = 0; t < seconds; t += step) {
        atMs += step * 1000
        if (now.riding) activeSeconds += step
        tick()
      }
    },
    /** One late tick. */
    jump(wall: number, active = wall) {
      atMs += wall * 1000
      activeSeconds += active
      tick()
    },
    /** `lateMs` after the last tick. */
    engage: (next: Partial<Limits> = {}, lateMs = 0) =>
      send({ type: 'engage', atMs: atMs + lateMs, ...limits, ...next }),
    /** The connection to the trainer breaks and comes back. */
    reconnect() {
      now.connected = false
      tick()
      now.connected = true
      tick()
    },
    reload() {
      const restored = restoreWorkout(JSON.parse(JSON.stringify(storeWorkout(state))), activeSeconds)
      if (!restored.ok) throw new Error(restored.problem)
      state = freeze(restored.state)
    },
    get atMs() {
      return atMs
    },
    get state() {
      return state
    },
    get view() {
      return view(state)
    },
    get watts() {
      return view(state).requested.watts
    },
  }
}
