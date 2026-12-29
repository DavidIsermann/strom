import { locale, t } from '../i18n'
// Keep the conjunction with the following place on multi-line headings.
export const routeLines = (title: string) => title.split(/(?<!\bund) /)
export const fixed = (n: number, digits = 1) => n.toFixed(digits).replace('.', t(',', '.'))
export const distance = (m: number) => (m < 999.5 ? Math.round(m) + ' m' : fixed(m / 1000) + ' km')
export const km = (m: number) => fixed(m / 1000, 2)
/** Keep short test rides legible without rounding a moving rider down to 0,00 km. */
export function rideDistance(m: number) {
  if (m >= 999.5) return { value: km(m), unit: 'km' }
  const value =
    m > 0 && m < 0.05 ? t('< 0,1', '< 0.1') : m > 0 && m < 9.95 ? fixed(m) : String(Math.round(m))
  return { value, unit: 'm' }
}

export function travelled(m: number) {
  const { value, unit } = rideDistance(m)
  return value + ' ' + unit
}

export function work(kj: number) {
  if (kj >= 0.9995) return fixed(kj) + ' kJ'
  return kj > 0 && kj < 0.0005 ? '< 1 J' : Math.round(kj * 1000) + ' J'
}

export const elapsed = (s: number, full = false) => {
  const t = Math.floor(Math.max(0, s))
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    (full || t >= 3600 ? pad(Math.floor(t / 3600)) + ':' : '') +
    pad(Math.floor(t / 60) % 60) +
    ':' +
    pad(t % 60)
  )
}
/** Bind inner labels to exact times and reserve room for the actual finish. */
export function rideTicks(seconds: number) {
  const hours = seconds >= 3600
  const ticks = [{ x: 0, text: elapsed(0, hours) }]
  if (seconds <= 0) return ticks
  const steps = [
    1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 3600, 5400, 7200, 10800, 14400,
    21600,
  ]
  const step = steps.find((s) => s >= seconds / 5) ?? Math.ceil(seconds / 5)
  for (let at = step; at < Math.floor(seconds) && at <= seconds * 0.83; at += step) {
    ticks.push({ x: at / seconds, text: elapsed(at, hours) })
  }
  ticks.push({ x: 1, text: seconds < 1 ? '< 1 s' : elapsed(seconds, hours) })
  return ticks
}

export const duration = (seconds: number) => {
  if (seconds > 0 && seconds < 1) return '< 1 s'
  if (seconds < 60) return Math.floor(seconds) + ' s'
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60
  return h ? h + ' h ' + m + ' min' : m + ' min'
}
export const num = (n: number | undefined) => (n === undefined ? '–' : String(Math.round(n)))
export const grade = (n: number) => (n > 0.0499 ? '+' : '') + fixed(Math.abs(n) < 0.05 ? 0 : n) + ' %'
export const dateOf = (ts: number) =>
  new Date(ts).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' })
export const clockTime = (ts: number) =>
  new Date(ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

export const pulseTime = (seconds: number) => (seconds > 0 && seconds < 1 ? '< 1 s' : elapsed(seconds))
