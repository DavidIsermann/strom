import { toCsv, toTcx } from '../exports'
import type { Activity } from '../storage/journal'

export function download(activity: Activity, type: 'csv' | 'tcx') {
  const file = type === 'csv' ? toCsv(activity) : toTcx(activity)
  const filename =
    'Strom-' +
    (activity.entry.source === 'demo' ? 'Probe-' : '') +
    new Date(activity.entry.startedAt).toISOString().slice(0, 19).replaceAll(':', '-') +
    '.' +
    type
  downloadBlob(
    new Blob([file], {
      type: type === 'csv' ? 'text/csv;charset=utf-8' : 'application/vnd.garmin.tcx+xml',
    }),
    filename,
  )
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = filename
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
