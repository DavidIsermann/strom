/** The three lanes of the Strom mark. Every menu page draws the same bands, so one page's shape can
 * flow into the next. A band is a pair of edges with a fixed number of points. */
export const angle = (14.574 * Math.PI) / 180
export const lean = Math.tan(angle)
export const colors = ['#c0fb5e', '#5fd070', '#17857f'] as const
const muted = ['#49632c', '#2b5a3f', '#16504e'] as const
export const bandPoints = 960
const count = bandPoints

export type Point = readonly [number, number]
export type Band = { left: Float32Array; right: Float32Array }
/** Slanted window of full colour. Outside it the lanes are muted. Heights refer to `base`. */
export type Light = { from: number; to: number; base: number }
export type Size = { width: number; height: number; u: number; narrow: boolean }

export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => {
  const v = clamp(t, 0, 1)
  return v * v * (3 - 2 * v)
}
export const stillMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Design pixels: the pages are drawn at 1600 × 900. Phones and upright windows get their own scale. */
export function measure(width: number, height: number): Size {
  const narrow = width < 680 || width / height < 0.87
  const u = narrow
    ? clamp(Math.min(width / 540, height / 900), 0.6, 1.5)
    : Math.max(0.7, Math.min(width / 1600, height / 900))
  return { width, height, u, narrow }
}

/** A band of constant thickness along a line, resampled to equal steps. */
export function along(points: readonly Point[], thickness: number, closed = false): Band {
  const at = [0]
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const xs = new Float64Array(count),
    ys = new Float64Array(count)
  for (let i = 0, k = 0; i < count; i++) {
    const d = (at[at.length - 1] * i) / (count - 1)
    while (k < at.length - 2 && at[k + 1] < d) k++
    const t = (d - at[k]) / (at[k + 1] - at[k] || 1)
    xs[i] = mix(points[k][0], points[k + 1][0], t)
    ys[i] = mix(points[k][1], points[k + 1][1], t)
  }
  const left = new Float32Array(count * 2),
    right = new Float32Array(count * 2)
  const reach = closed ? 3 : 1
  for (let i = 0; i < count; i++) {
    const a = closed ? (i - reach + count - 1) % (count - 1) : Math.max(0, i - reach)
    const b = closed ? (i + reach) % (count - 1) : Math.min(count - 1, i + reach)
    const dx = xs[b] - xs[a],
      dy = ys[b] - ys[a]
    const half = thickness / 2 / (Math.hypot(dx, dy) || 1)
    left[2 * i] = xs[i] + dy * half
    left[2 * i + 1] = ys[i] - dx * half
    right[2 * i] = xs[i] - dy * half
    right[2 * i + 1] = ys[i] + dx * half
  }
  return { left, right }
}

/** Where the goal lanes of the start page run. */
export function track({ width, height, u, narrow }: Size) {
  const pitch = (narrow ? 50 : 62) * u,
    thick = (narrow ? 38 : 46) * u
  const top = height - (narrow ? 18 : 26) * u - 2 * pitch - thick
  return {
    pitch,
    thick,
    top,
    middle: top + pitch + thick / 2,
    from: (narrow ? 190 : 250) * u,
    // The top tick is shifted by the slant. Leave room for "120 min"
    // at its centre so the unit is not clipped in narrow windows.
    to: narrow ? width - 62 * u : 570 * u,
  }
}
/** Resting place of the edge between this route and the next one, measured at half height. */
export const curtainRest = ({ width, height, u, narrow }: Size) =>
  narrow ? width + (height * lean) / 2 + 420 * u : width - 150 * u

/** The lanes run in from the left, turn upwards and leave along the edge of the next route. */
export function startLanes(size: Size, edge: number): { bands: Band[]; turn: number } {
  const { height, u } = size
  const { pitch, thick, top } = track(size)
  const inner = 150 * u,
    centre = top + thick / 2 - inner
  const outer = inner + 2 * pitch
  const s = (centre + outer * Math.sin(angle) - height / 2) / Math.cos(angle)
  const turn = edge - (thick * 0.55 + 10 * u) - s * Math.sin(angle) - outer * Math.cos(angle)
  const bands = [0, 1, 2].map((lane) => {
    const radius = inner + lane * pitch
    const points: Point[] = [[Math.min(-80, turn - 40), centre + radius]]
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI / 2 - ((Math.PI / 2 - angle) * i) / 40
      points.push([turn + radius * Math.cos(a), centre + radius * Math.sin(a)])
    }
    const [x, y] = points[points.length - 1]
    const rest = (y + 80) / Math.cos(angle)
    points.push([x + rest * Math.sin(angle), y - rest * Math.cos(angle)])
    return along(points, thick)
  })
  return { bands, turn }
}

/** Bands and how many of their points to draw. A fraction ends between two points. */
export type Drawn = readonly [bands: readonly Band[], points: number]
const whole = (bands: readonly Band[]): Drawn => [bands, count]
/** The first `t` of each lane. Used to draw them in and to let the next set grow. */
export const partly = (bands: readonly Band[], t: number): Drawn => [
  bands,
  Math.max(2, count * clamp(t, 0, 1)),
]
/** Fraction of a lane that lies left of `x`. */
export function reached(bands: readonly Band[], x: number) {
  const { left } = bands[1]
  let i = 0
  while (i < count && left[2 * i] < x) i++
  if (!i || i === count) return i / count
  const before = left[2 * i - 2]
  return (i + (x - before) / (left[2 * i] - before)) / count
}

/** Largest distance in CSS pixels between a drawn edge and the points it skips. */
const slack = 0.01
type Pen = Pick<Path2D, 'moveTo' | 'lineTo' | 'closePath'>
/** Draws the first `n` points of a band. Points on a straight stretch are skipped, because the
 * lanes are mostly straight and every point costs the canvas an edge to fill. */
export function trace(pen: Pen, { left, right }: Band, n: number) {
  const last = Math.min(count, Math.floor(n)) - 1
  const over = last < count - 1 ? n - 1 - last : 0
  const tip = (side: Float32Array) => {
    const i = 2 * last
    return [mix(side[i], side[i + 2], over), mix(side[i + 1], side[i + 3], over)] as const
  }
  pen.moveTo(left[0], left[1])
  thin(pen, left, 0, last)
  if (over) {
    pen.lineTo(...tip(left))
    pen.lineTo(...tip(right))
  }
  pen.lineTo(right[2 * last], right[2 * last + 1])
  thin(pen, right, last, 0)
  pen.closePath()
}
/** Continues a line from one point of an edge to another. From the last corner, all skipped points
 * leave a wedge of directions that pass them within `slack`. A point outside starts a new corner. */
function thin(pen: Pen, side: Float32Array, from: number, to: number) {
  const step = Math.sign(to - from)
  let x = side[2 * from],
    y = side[2 * from + 1]
  let open = true,
    far = 0
  let lowX = 0,
    lowY = 0,
    highX = 0,
    highY = 0
  for (let i = from; i !== to;) {
    i += step
    let dx = side[2 * i] - x,
      dy = side[2 * i + 1] - y,
      d = Math.sqrt(dx * dx + dy * dy)
    if (d < far || (!open && (lowX * dy - lowY * dx < 0 || highX * dy - highY * dx > 0))) {
      x = side[2 * (i - step)]
      y = side[2 * (i - step) + 1]
      pen.lineTo(x, y)
      dx = side[2 * i] - x
      dy = side[2 * i + 1] - y
      d = Math.sqrt(dx * dx + dy * dy)
      open = true
    }
    far = d
    if (d <= slack) continue
    // The two directions that pass this point on either side, `slack` away.
    const nx = (-dy / d) * slack,
      ny = (dx / d) * slack
    if (open || lowX * (dy - ny) - lowY * (dx - nx) > 0) {
      lowX = dx - nx
      lowY = dy - ny
    }
    if (open || highX * (dy + ny) - highY * (dx + nx) < 0) {
      highX = dx + nx
      highY = dy + ny
    }
    open = false
  }
  pen.lineTo(side[2 * to], side[2 * to + 1])
}

/** Shape left behind by the page that was open last. */
let lastShape: Band[] | null = null

/** Paints the lanes and morphs between shapes. It only runs while something changes. */
export class LanePainter {
  private pen: CanvasRenderingContext2D | null
  private ratio = 1
  private size = { width: 0, height: 0 }
  private frame = 0
  private now: Band[] | null = lastShape
  private from: Band[] | null = null
  private to: Band[] = []
  /** Time of the first frame of a morph. Building a page must not use up its beginning. */
  private begun: number | null = null
  private duration = 0
  private light: Light | null = null
  /** Overrides the resting shape, for the curtain between two routes. */
  live: ((now: number) => { sets: Drawn[]; more: boolean } | null) | null = null

  constructor(private canvas: HTMLCanvasElement) {
    this.pen = canvas.getContext('2d')
  }
  resize(width: number, height: number) {
    this.ratio = Math.min(2, devicePixelRatio || 1)
    this.size = { width, height }
    const w = Math.round(width * this.ratio),
      h = Math.round(height * this.ratio)
    // Even the same value throws the pixels away and allocates them again.
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
  }
  refitDensity() {
    this.resize(this.size.width, this.size.height)
    this.wake()
  }
  get morphing() {
    return !!this.from
  }
  show(bands: Band[], light: Light | null = null, ms = 800) {
    this.light = light
    this.to = bands
    if (!this.now || !ms || stillMotion()) {
      this.from = null
      this.now = bands
    } else {
      this.from = this.now
      this.now = bands.map(({ left, right }) => ({ left: left.slice(), right: right.slice() }))
      this.begun = null
      this.duration = ms
    }
    // The label layer follows the actual animation, including a slow first frame,
    // a change of destination and reduced motion. A timeout cannot track those.
    if (this.from) this.canvas.toggleAttribute?.('data-morphing', true)
    this.wake()
  }
  shine(light: Light | null) {
    this.light = light
    this.wake()
  }
  wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }
  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    if (this.now) lastShape = this.now
  }
  private tick = (now: number) => {
    this.frame = 0
    let more = false
    if (this.from && this.now) {
      this.begun ??= now
      const p = clamp((now - this.begun) / this.duration, 0, 1)
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
      this.now.forEach((band, i) => {
        for (const side of ['left', 'right'] as const) {
          const a = this.from![i][side],
            b = this.to[i][side],
            out = band[side]
          for (let k = 0; k < out.length; k++) out[k] = a[k] + (b[k] - a[k]) * e
        }
      })
      if (p < 1) more = true
      else {
        this.from = null
        this.now = this.to
      }
    }
    const live = this.from ? null : this.live?.(now)
    this.paint(live?.sets ?? (this.now ? [whole(this.now)] : []))
    if (!this.from && this.canvas.hasAttribute?.('data-morphing'))
      this.canvas.removeAttribute('data-morphing')
    if (more || live?.more) this.wake()
  }
  private paint(sets: readonly Drawn[]) {
    const g = this.pen
    if (!g) return
    const { width, height } = this.size
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    g.clearRect(0, 0, width, height)
    const light = this.from ? null : this.light
    const shapes = sets.flatMap(([bands, n]) =>
      bands.map((band, lane) => {
        const path = new Path2D()
        trace(path, band, n)
        return { path, lane }
      }),
    )
    const fill = (tones: readonly string[]) => {
      for (const { path, lane } of shapes) {
        g.fillStyle = tones[lane]
        g.fill(path)
      }
    }
    fill(light ? muted : colors)
    if (!light) return
    const slant = (y: number) => (light.base - y) * lean
    g.save()
    g.beginPath()
    g.moveTo(light.from + slant(0), 0)
    g.lineTo(light.to + slant(0), 0)
    g.lineTo(light.to + slant(height), height)
    g.lineTo(light.from + slant(height), height)
    g.clip()
    fill(colors)
    g.restore()
  }
}
