import type { RouteId } from '../world/course'

/** One partial second plus a minute of complete seconds. The chart counts
 * draws, not physics packets, and never needs to read a pixel from WebGL. */
const history = 60
const clockEpsilon = 0.0001

export class RideTiming {
  private bins = new Uint16Array(history + 1)
  private lastTime: number | undefined
  private elapsed = 0
  private frames = 0
  private slot = 0
  private longest = 0
  private distance = 0
  private slow = 0

  constructor(
    readonly id: string,
    readonly route: RouteId,
    readonly startM: number,
  ) {}

  suspend() {
    this.lastTime = undefined
  }

  draw(now: number, riddenM: number) {
    if (!Number.isFinite(now)) return
    const prev = this.lastTime
    if (prev !== undefined && prev >= now) return
    this.lastTime = now
    if (prev === undefined) return
    const gap = now - prev
    this.elapsed += gap
    this.frames++
    if (gap > this.longest) {
      this.longest = gap
      this.distance = riddenM
    }
    // Same rounding boundary as the renderer and the offline ride report.
    if (gap > 50.5) this.slow++
    // (0, 1000], (1000, 2000], ... . Keep empty seconds on a stalled tab
    // but cap the work even for a very long break in animation callbacks.
    const sec = Math.max(0, Math.ceil((this.elapsed - clockEpsilon) / 1000) - 1)
    if (sec > this.slot) {
      if (sec - this.slot >= this.bins.length) this.bins.fill(0)
      else for (let b = this.slot + 1; b <= sec; b++) this.bins[b % this.bins.length] = 0
      this.slot = sec
    }
    this.bins[this.slot % this.bins.length]++
  }

  snapshot() {
    const seconds = Math.floor((this.elapsed + clockEpsilon) / 1000)
    if (seconds === 0) return
    const recent: number[] = []
    for (let n = Math.max(0, seconds - history); n < seconds; n++)
      recent.push(this.bins[n % this.bins.length])
    return {
      id: this.id,
      route: this.route,
      seconds,
      fps: (this.frames * 1000) / this.elapsed,
      maxMs: this.longest,
      over50: this.slow,
      distanceM: this.distance,
      positionM: this.startM + this.distance,
      recent,
    }
  }
}

export type RideTimingReport = NonNullable<ReturnType<RideTiming['snapshot']>>
