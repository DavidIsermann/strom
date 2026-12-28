import type { RouteId } from '../world/course'
import type { OwnPosition } from './protocol'

/** The few getters of `Workout` that a joint ride may see. */
export interface RideView {
  readonly course: { readonly id: RouteId }
  readonly distance: number
  readonly frame: { readonly speedMps: number; readonly seconds: number }
  readonly phase: 'ready' | 'waiting' | 'riding' | 'paused' | 'saving'
  readonly session: object | null
}

/** Reads the position without moving the clock of the ride. Create it once per `Workout`. */
export function workoutPosition(ride: RideView): () => OwnPosition {
  let session = ride.session
  let leg = 0
  return () => {
    // Every start, recovery and end replaces the session object.
    if (ride.session !== session) {
      session = ride.session
      leg++
    }
    const riding = ride.phase === 'riding'
    // Waiting for the first watts is a start, waiting after a pause is still a break.
    const ready = ride.phase === 'ready' || (ride.phase === 'waiting' && !ride.frame.seconds)
    return {
      route: ride.course.id,
      distanceM: ride.distance,
      speedMps: riding ? ride.frame.speedMps : 0,
      phase: riding ? 'riding' : ready ? 'ready' : 'paused',
      leg,
    }
  }
}
