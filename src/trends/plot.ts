import { t } from '../i18n'
import type { BucketSize, TrendBucket, TrendTotals } from './index'

export const metrics = {
  distanceM: { name: t('Distanz', 'Distance'), unit: 'km', factor: 0.001, digits: 2, add: true },
  seconds: { name: t('Fahrzeit', 'Ride time'), unit: 'min', factor: 1 / 60, digits: 0, add: true },
  avgPowerW: { name: t('Ø Leistung', 'Ø power'), unit: 'W', factor: 1, digits: 0, add: false },
  ascentM: {
    name: t('Höhenmeter', 'Elevation gain'),
    unit: t('hm', 'm'),
    factor: 1,
    digits: 0,
    add: true,
  },
  avgSpeedKmh: { name: t('Ø Tempo', 'Ø speed'), unit: 'km/h', factor: 1, digits: 1, add: false },
  avgHeartRateBpm: { name: t('Ø Puls', 'Ø heart rate'), unit: 'bpm', factor: 1, digits: 0, add: false },
  avgCadenceRpm: { name: t('Ø Kadenz', 'Ø cadence'), unit: 'rpm', factor: 1, digits: 0, add: false },
  zone2Seconds: { name: 'Zone 2', unit: 'min', factor: 1 / 60, digits: 0, add: true },
} as const satisfies Partial<
  Record<keyof TrendTotals, { name: string; unit: string; factor: number; digits: number; add: boolean }>
>

export type TrendMetric = keyof typeof metrics

/** "Zone 2" only while every period on display was judged by the global zone alone. */
export function metricName(key: TrendMetric, ...shown: (TrendTotals | undefined)[]) {
  if (key === 'zone2Seconds' && shown.some((totals) => totals?.sectionMeasuredSeconds))
    return t('Im Pulsziel', 'In heart rate goal')
  return metrics[key].name
}

export type Point = {
  x: number
  value: number | null
  total: number | null
  start: number
  end: number
  count: number
}
export type Series = { points: Point[]; running: boolean; unit: string; granularity: BucketSize }

function localDay(ms: number) {
  const d = new Date(ms)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
}

/** Two 365-day comparisons can have a different number of monthly buckets.
 * Locate each endpoint by local days elapsed, unaffected by daylight saving. */
export function series(
  buckets: readonly TrendBucket[],
  key: TrendMetric,
  granularity: BucketSize,
  accumulate: boolean,
): Series {
  const { factor, unit, add } = metrics[key]
  const running = accumulate && add
  const begin = localDay(buckets[0]?.start ?? 0)
  const days = Math.max(1, localDay(buckets.at(-1)?.end ?? 0) - begin)
  let sum = 0
  const points = buckets.map(({ start, end, totals }) => {
    const current = totals[key]
    const value = current === null ? null : current * factor
    sum += value ?? 0
    const at = running ? localDay(end) : (localDay(end) + localDay(start)) / 2
    return {
      start,
      end,
      x: (at - begin) / days,
      value,
      total: running ? sum : value,
      count: totals.count,
    }
  })
  return { points, running, granularity, unit }
}

/** Four equal, legible intervals with enough room above the maximum. */
export function axisTop(peak: number) {
  if (peak <= 0 || !Number.isFinite(peak)) return 4
  const estimate = peak / 4
  const factor = 10 ** Math.floor(Math.log10(estimate))
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find((s) => s * factor >= estimate) ?? 10
  return step * factor * 4
}

export function closestIndex(points: readonly { x: number }[], x: number) {
  if (!points.length) return -1
  let lo = 0,
    hi = points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].x < x) lo = mid + 1
    else hi = mid
  }
  return lo > 0 && x - points[lo - 1].x < points[lo].x - x ? lo - 1 : lo
}

export type Sample = { x: number; value: number | null }
