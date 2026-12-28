import { BOTTLE_GAP_MS, drinkPhase } from '../rider/timing'
import type { Circuit } from '../world/course'

/** Only animates the avatar. Visual timing is independent of targets, HR, resistance and recording. */
export class DrinkSequence {
  private start = -Infinity
  private next = Infinity
  private number = 0

  reset(elapsed: number, demo: boolean, recorded?: readonly number[]) {
    this.number = recorded?.length ?? 0
    this.start = (recorded?.at(-1) ?? -Infinity) / 1000
    this.next = this.number ? this.nextPickup() : elapsed + (demo ? 24 : 150)
  }
  private nextPickup() {
    return this.start + 325 + ((113 * this.number) % 147)
  }
  phase(seconds: number) {
    return drinkPhase(seconds, this.start)
  }
  manual(seconds: number, speedMps: number) {
    if (speedMps < 1 || seconds - this.start < BOTTLE_GAP_MS / 1000) return false
    this.start = seconds
    this.number++
    this.next = this.nextPickup()
    return true
  }
  advance(seconds: number, speed: number, effort: number, distance: number, course: Circuit) {
    if (seconds < this.next) return
    this.next = seconds + 2
    if (speed < 3 || speed > 14 || effort > 1.05) return
    // Look ahead through the entire action, keeping both hands on the hoods
    // for hairpins, steep descents and bridge ramps.
    const current = course.at(distance, 4)
    for (let t = 0; t <= 7; t++) {
      const d = distance + speed * t
      const ahead = course.at(d, 4)
      if (current.dx * ahead.dx + current.dz * ahead.dz < 0.96 || Math.abs(course.grade(d)) > 3.2) return
    }
    return this.manual(seconds, speed)
  }
}
