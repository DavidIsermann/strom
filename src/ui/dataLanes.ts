import { locale } from '../i18n'
import { axisTop, type Sample } from '../trends/plot'
import { bandPoints, clamp, ease, lean, mix, type Band, type Size } from './lanes'

/** Three lanes on top of each other. One is tall, its neighbours stay readable as strips.
 * Positions run along the lowest edge. Everything above it leans with the lanes. */
export type Rows = {
  heights: number[]
  bases: number[]
  from: number
  to: number
  top: number
  base: number
}

export function laneRows(size: Size, big: number, top: number, base: number): Rows {
  const { width, u, narrow } = size
  // On phones the labels stand in the gaps above the lanes.
  const small = (narrow ? 36 : 58) * u,
    gap = (narrow ? 66 : 26) * u,
    head = narrow ? 112 * u : 0
  const tall = base - top - 2 * small - 2 * gap - head
  const heights = [0, 1, 2].map((lane) => (lane === big ? tall : small))
  const bases: number[] = []
  let y = top + (big === 0 ? head : narrow ? 40 * u : 0)
  heights.forEach((h, lane) => {
    if (lane) y += lane === big && narrow ? head : gap
    y += h
    bases.push(y)
  })
  const down = base - bases[2]
  return {
    heights,
    bases: bases.map((b) => b + down),
    from: narrow ? 28 * u : 430 * u,
    to: narrow ? width - 64 * u : width - 190 * u,
    top,
    base,
  }
}

/** Where a position along the lowest edge lies at height `y`. */
export const leaning = (rows: Rows, x: number, y: number) => x + (rows.base - y) * lean

/** The strip every lane keeps, even where nothing was ridden. */
export const strip = (rows: Rows, lane: number, u: number) => (rows.heights[lane] > 60 * u ? 9 : 6) * u

/** Lanes whose upper edges follow the data and whose lower edges stay straight. */
export function dataBands(size: Size, rows: Rows, height: (lane: number, x: number) => number) {
  return [0, 1, 2].map((lane): Band => {
    const left = new Float32Array(bandPoints * 2),
      right = new Float32Array(bandPoints * 2)
    const base = rows.bases[lane],
      foot = strip(rows, lane, size.u)
    for (let i = 0; i < bandPoints; i++) {
      const x = mix(-260, size.width + 60, i / (bandPoints - 1))
      const y = base - foot - height(lane, x)
      left[2 * i] = leaning(rows, x, y)
      left[2 * i + 1] = y
      right[2 * i] = leaning(rows, x, base)
      right[2 * i + 1] = base
    }
    return { left, right }
  })
}

export type Bar = { from: number; to: number }
/** Bars with short slopes, so that the lane stays one continuous band. */
export function barHeight(bars: readonly Bar[], heights: readonly number[], x: number, slope: number) {
  let height = 0
  bars.forEach(({ from, to }, i) => {
    if (x <= from - slope || x >= to + slope) return
    const rise = ease((x - from + slope / 2) / slope) * ease((to + slope / 2 - x) / slope)
    height = Math.max(height, heights[i] * rise)
  })
  return height
}

export type Column = number | null
/** Mean of all measurements in each of `count` equal parts. A part without any stays empty. */
export function columns(values: readonly Sample[], count: number): Column[] {
  const sums = new Float64Array(count),
    hits = new Uint32Array(count)
  let last = -1
  const seen: number[] = []
  values.forEach(({ x, value }) => {
    const i = clamp(Math.ceil(x * count) - 1, 0, count - 1)
    // Short rides have fewer samples than columns. Each sample covers the time since the previous one.
    for (let k = Math.min(last + 1, i); k <= i; k++) {
      seen[k] = 1
      if (value === null) continue
      sums[k] += value
      hits[k]++
    }
    last = i
  })
  return Array.from({ length: count }, (_, i) => (hits[i] ? sums[i] / hits[i] : null))
}

export function columnAt(data: readonly Column[], t: number) {
  const at = clamp(t, 0, 1) * data.length - 0.5
  const i = clamp(Math.floor(at), 0, data.length - 1)
  const a = data[i],
    b = data[Math.min(data.length - 1, i + 1)]
  if (a === null || b === null)
    return data[Math.min(data.length - 1, Math.floor(clamp(t, 0, 1) * data.length))]
  return mix(a, b, clamp(at - i, 0, 1))
}

/** Parts without measurements, as fractions of the ride. */
export function gaps(data: readonly Column[]) {
  const found: Bar[] = []
  data.forEach((value, i) => {
    if (value !== null) return
    const last = found.at(-1)
    if (last && last.to === i / data.length) last.to = (i + 1) / data.length
    else found.push({ from: i / data.length, to: (i + 1) / data.length })
  })
  return found
}

type Limits = { min: number; max: number }
export type TargetBand = Bar & Limits
/** Where on the curve which target applied, as fractions of the ride. Parts without a target stay
 * free. The same target continued in the next section is one band without a seam. */
export function targetBands(
  spans: readonly { from: number; to: number; target: Limits }[],
  total: number,
) {
  const found: TargetBand[] = []
  for (const { from, to, target } of spans) {
    const { min, max } = target
    const start = clamp(from / total, 0, 1),
      end = clamp(to / total, 0, 1)
    if (!(end > start)) continue
    const last = found.at(-1)
    if (last && last.to === start && last.min === min && last.max === max) last.to = end
    else found.push({ from: start, to: end, min, max })
  }
  return found
}
/** The lowest and highest limit, so that every band fits on one axis. */
export const targetLimits = (bands: readonly Limits[]): Limits | undefined =>
  bands.length
    ? {
        min: Math.min(...bands.map(({ min }) => min)),
        max: Math.max(...bands.map(({ max }) => max)),
      }
    : undefined

export type Axis = { bottom: number; range: number; ticks: { y: number; text: string }[] }
const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 })
const axis = (bottom: number, step: number, count: number): Axis => ({
  bottom,
  range: count * step,
  ticks: Array.from({ length: count + 1 }, (_, i) => ({
    y: i / count,
    text: number.format(bottom + i * step),
  })),
})

function extent(series: readonly (readonly Column[] | undefined)[], low: number, high: number) {
  for (const rows of series)
    for (const value of rows ?? []) {
      if (value === null) continue
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  return [low, high]
}

/** Round ticks around the measurements and the band, without inflating small changes. */
export function closeAxis(
  values: readonly Column[],
  minSpan: number,
  band?: { min: number; max: number },
): Axis | undefined {
  const [low, high] = extent([values], band?.min ?? Infinity, band?.max ?? -Infinity)
  if (!Number.isFinite(high - low)) return
  // At most five intervals keep the labels apart in the lowest chart.
  for (let scale = 10; ; scale *= 10)
    for (const step of [scale, 2 * scale, 2.5 * scale, 5 * scale]) {
      let bottom = Math.floor(low / step) * step,
        top = Math.ceil(high / step) * step
      while (top - bottom < minSpan || top === bottom) {
        if (bottom > 0 && low - bottom <= top - high) bottom -= step
        else top += step
      }
      const count = Math.round((top - bottom) / step)
      if (count <= 5) return axis(bottom, step, count)
    }
}

/** An axis that always includes zero. */
export function zeroAxis(...series: (readonly Column[] | undefined)[]): Axis {
  const [low, high] = extent(series, 0, 0)
  const ceiling = axisTop(high - low)
  const step = ceiling / 4
  const bottom = Math.floor(low / step) * step
  return axis(bottom, step, bottom + ceiling < high ? 5 : 4)
}
