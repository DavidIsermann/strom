const MAX_PIXELS = 4_000_000
const AUTO_SCALE = 1.24
const MIN_SCALE = 0.72

/** The drawing buffer and the controller must agree on what the current display can show. */
export function displayLimit(width: number, height: number, density: number) {
  return Math.min(density, Math.sqrt(MAX_PIXELS / (width * height)))
}

export function autoLimit(width: number, height: number, density: number) {
  return Math.min(AUTO_SCALE, displayLimit(width, height, density))
}

/** Every change reallocates the canvas and all film targets and can itself drop
 * frames. Cross the range above CSS resolution in two raises, not four. Below
 * it, weaker GPUs keep the finer steps. */
const RAISE = 0.12
const FINE_RAISE = 0.06
const REDUCE = 0.09
/** A smaller last reduction rarely shows in the frame times. It would be rejected
 * and repeated without end. Go to the lowest level in one step instead. */
const MIN_REDUCE = 0.06
/** A remainder this small does not justify a change of its own. */
const SLIVER = 0.02
/** Wait after a reduction. Above the proven level it doubles each time a raised
 * level soon proves too costly. */
const RETRY_MS = 22000
/** A raise that misses the next few windows failed immediately. Skip its first short retry. */
const QUICK_FAILURE_MS = 10000
const MAX_RETRY_MS = 16 * RETRY_MS
/** Smooth riding time after which a raised level counts as affordable. Losing it
 * later is down to one heavy stretch and does not lengthen the wait. A level
 * that is too costly fails within seconds of the raise. */
const HOLD_MS = 60000
/** Below CSS resolution blur is visible, and smooth frames do not show whether a
 * heavy stretch is over. Only another raise can tell. Keep that wait short. */
const FINE_RETRY_GROWTH = 1.5
const MAX_FINE_RETRY_MS = 4 * RETRY_MS
/** Wait after a reduction without effect. It doubles while the load stays alike. */
const FUTILE_MS = 30000
// The bottleneck can change while frame times stay identical. Even in that
// case give the GPU a fresh trial within four minutes, including its settle time.
const MAX_FUTILE_MS = 7 * FUTILE_MS
/** Frames this much longer than in the last reduction without effect are a new load. */
const HEAVIER = 1.2

/** Adjust the render resolution on sustained frame cost. Keep recording real
 * gaps even when the ride clock has to clamp physics after a long frame. */
export class FramePacing {
  scale = 1
  readonly stats = { fps: 0, p95: 0, maxMs: 0, over50: 0 }
  private readonly intervals: number[] = []
  private elapsed = 0
  private submitted = 0
  private fast = 0
  private slow = 0
  /** Blocks every raise. */
  private waitUp = 0
  /** Blocks only raises above `safe`. Lasts longer after repeated failures. */
  private waitAbove = 0
  /** The proven level below the last one that was too costly. */
  private safe = Infinity
  /** Time since the last reduction without effect, and how long it blocks the next. */
  private sinceFutile = Infinity
  private waitDown = FUTILE_MS
  /** At 60 Hz p90 stays at 33 ms from the first missed tenth of frames down
   * to a steady 30 fps. The mean distinguishes a new heavy stretch in that range. */
  private futileP90 = Infinity
  private futileMean = Infinity
  private retry = RETRY_MS
  /** The same wait for raises that fail below CSS resolution. */
  private fineRetry = RETRY_MS
  /** Smooth riding time at the current raised level. */
  private held = 0
  /** The level before the last raise. It had passed the headroom check. */
  private proven?: number
  private trial?: {
    scale: number
    proven?: number
    held: number
    mean: number
    p90: number
    /** Only takes back a raise below CSS resolution that failed at once. */
    failed: boolean
    remaining: number
  }

  /** The last measured level and its window. A drag resizes many times without a
   * measurement in between. Convert from here, not from one guess to the next. */
  private measured?: { scale: number; area: number; limit: number }
  private display?: { area: number; limit: number }

  /** A different viewport changes the cost of every scale. Don't carry a failed
   * trial, its lockout or the cap of a huge viewport to another screen. Up to CSS
   * resolution keep the number of pixels that the GPU has just drawn: a menu never
   * raises the scale, and a weak GPU must not start over at every resize. A pause
   * alone preserves the history. */
  changeDisplay(width: number, height: number, density: number) {
    this.restart()
    const area = width * height
    const limit = displayLimit(width, height, density)
    if (this.display) this.measured ??= { scale: this.scale, ...this.display }
    this.display = { area, limit }
    if (this.measured) {
      const { scale, area: drawnArea, limit: drawnLimit } = this.measured
      const alike = Math.min(scale, drawnLimit) * Math.sqrt(drawnArea / area)
      this.scale = Math.max(scale, alike > Math.min(1, limit) - SLIVER ? 1 : alike)
    }
    this.proven = undefined
    this.held = this.waitUp = this.waitAbove = 0
    this.retry = this.fineRetry = RETRY_MS
    this.sinceFutile = this.futileP90 = this.futileMean = Infinity
    this.waitDown = FUTILE_MS
  }

  restart() {
    // A pause cut the check short, so nothing shows that the reduction helped.
    // Do not hold the lower level for longer than the first wait.
    if (this.trial) this.waitAbove = Math.min(this.waitAbove, RETRY_MS)
    this.intervals.length = 0
    this.elapsed = this.submitted = this.fast = this.slow = 0
    this.trial = undefined
  }

  /** A zero ceiling means a non-riding view or an explicitly chosen quality.
   * The returned change is applied immediately before the NEXT draw. */
  record(ms: number, submitted: number, ceiling: number): boolean {
    if (!Number.isFinite(ms) || ms <= 0) return false
    this.intervals.push(ms)
    this.elapsed += ms
    this.submitted += Number.isFinite(submitted) ? Math.min(ms, Math.max(0, submitted)) : 0
    if (this.elapsed < 1400) return false

    const list = this.intervals.sort((a, b) => a - b)
    const n = list.length
    const p90 = list[Math.ceil(0.9 * n) - 1]
    const mean = this.elapsed / n
    // Keep stalls in measured FPS. A single stall should not end a long wait
    // for a load that has already proved insensitive to the pixel count.
    const typical = list.reduce((sum, gap) => sum + Math.min(gap, p90), 0) / n
    const cpu = this.submitted / n
    this.stats.fps = Math.round(1000 / mean)
    this.stats.p95 = Math.round(list[Math.ceil(0.95 * n) - 1] * 10) / 10
    this.stats.maxMs = Math.round(list[n - 1] * 10) / 10
    this.stats.over50 = list.reduce((count, gap) => count + (gap > 50.5 ? 1 : 0), 0)
    this.waitUp = Math.max(0, this.waitUp - this.elapsed)
    this.waitAbove = Math.max(0, this.waitAbove - this.elapsed)
    this.sinceFutile += this.elapsed
    const span = this.elapsed
    list.length = 0
    this.elapsed = this.submitted = 0
    if (!ceiling) {
      this.restart()
      return false
    }
    this.measured = undefined

    if (this.scale > ceiling) {
      this.scale = ceiling
      this.proven = undefined
      this.restart()
      return true
    }
    // A native 4K viewport is capped below one pixel per CSS pixel even at full detail.
    const floor = MIN_SCALE * Math.min(ceiling, 1)
    const previous = this.trial
    if (previous && --previous.remaining === 0) {
      this.trial = undefined
      // Display throttling, main-thread work and fixed 30 Hz modes often
      // survive a resolution cut unchanged. Give the detail back in that case.
      // Taking back a failed raise is a small step. Without effect it means that the
      // load has grown as well. Stay at the lower level and go on from there.
      const helped = mean < previous.mean * 0.95 || p90 < previous.p90 * 0.95
      if (!helped && !previous.failed) {
        this.scale = Math.min(ceiling, previous.scale)
        this.proven = previous.proven
        this.held = previous.held
        if (this.futileP90 < Infinity) this.waitDown = Math.min(MAX_FUTILE_MS, this.waitDown * 2)
        this.sinceFutile = 0
        this.futileP90 = p90
        this.futileMean = typical
        this.slow = this.fast = 0
        return true
      }
      if (previous.proven !== undefined && previous.proven < 1) {
        if (helped && previous.failed)
          this.fineRetry = Math.min(MAX_FINE_RETRY_MS, this.fineRetry * FINE_RETRY_GROWTH)
      } else if (previous.proven !== undefined && previous.held < HOLD_MS) {
        const nextRetry = Math.min(MAX_RETRY_MS, this.retry * 2)
        // Do this only once we know the reduction has helped. A rejected
        // downscale on a capped display must not delay the next attempt.
        if (previous.held < QUICK_FAILURE_MS) this.waitAbove += nextRetry - this.retry
        this.retry = nextRetry
      }
    }
    if (this.proven !== undefined && p90 <= 18.6) {
      this.held += span
      if (this.held >= HOLD_MS) {
        if (this.proven >= 1) this.retry = RETRY_MS
        this.fineRetry = RETRY_MS
      }
    }
    const gpuCandidate = cpu < Math.max(14.5, mean * 0.76)
    this.slow = p90 > 18.6 && gpuCandidate ? this.slow + 1 : 0
    this.fast = p90 < 17.8 && mean < 17.4 && cpu < 13 ? this.fast + 1 : 0
    // Relief or a clearly heavier load: the long wait no longer applies.
    const heavier = p90 > this.futileP90 * HEAVIER || typical > this.futileMean * HEAVIER
    if (this.fast >= 3 || (this.slow >= 2 && heavier)) {
      this.waitDown = FUTILE_MS
      this.futileP90 = this.futileMean = Infinity
    }
    if (
      !this.trial &&
      this.sinceFutile >= this.waitDown &&
      this.slow >= 2 &&
      this.scale > floor + SLIVER
    ) {
      // A cap just above the proven scale may be only a fraction of a percent away.
      // Make the trial large enough to have a measurable effect on the drawing buffer.
      let next = this.scale - REDUCE
      // A raise below CSS resolution that fails at once goes back to where it started.
      // Later, a heavy stretch is the likely reason, and the way back must stay short.
      const failed = this.proven !== undefined && this.proven < 1 && this.held < QUICK_FAILURE_MS
      this.trial = {
        scale: this.scale,
        proven: this.proven,
        held: this.held,
        mean,
        p90,
        failed,
        remaining: 2,
      }
      if (this.proven !== undefined && (failed || next > this.proven - SLIVER)) next = this.proven
      this.scale = !failed && next - floor < MIN_REDUCE ? floor : next
      // Back off only for another attempt at the expensive high level. The way back
      // to the proven level and a second drop below it must not inherit several
      // minutes of waiting.
      this.waitUp = RETRY_MS
      this.waitAbove = failed ? this.fineRetry : (this.proven ?? 0) >= 1 ? this.retry : 0
      this.safe = this.proven ?? Infinity
      this.proven = undefined
      this.held = 0
      this.slow = this.fast = 0
      return true
    }
    const target = this.waitAbove ? Math.min(ceiling, this.safe) : ceiling
    if (!this.waitUp && this.fast >= 3 && this.scale < target) {
      const coarse = this.scale >= 1
      // Always stop at CSS resolution. It is the level to return to when the next
      // one is too costly.
      const limit = coarse ? target : Math.min(1, target)
      const next = this.scale + (coarse ? RAISE : FINE_RAISE)
      if (coarse) this.fineRetry = RETRY_MS
      // Returning to the proven level is no new attempt at a higher one.
      this.proven = this.waitAbove ? undefined : this.scale
      this.held = 0
      this.scale = next > limit - SLIVER ? limit : next
      this.slow = this.fast = 0
      return true
    }
    return false
  }
}
