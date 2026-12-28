function checkFtp(ftp: number): void {
  if (!Number.isFinite(ftp) || ftp <= 0) throw new RangeError('Expected positive FTP')
}

/** Continuous intervals, inclusive upper bounds. Zero watts has its own bin. */
export function powerZone(watts: number, ftp: number): number {
  checkFtp(ftp)
  if (!Number.isFinite(watts) || watts < 0) throw new RangeError('Invalid power')
  if (watts === 0) return 0
  const fraction = watts / ftp
  if (fraction <= 0.55) return 1
  if (fraction <= 0.75) return 2
  if (fraction <= 0.90) return 3
  if (fraction <= 1.05) return 4
  if (fraction <= 1.20) return 5
  if (fraction <= 1.50) return 6
  return 7
}

/** Inclusive whole-watt limits for display. Multiply before dividing to avoid 0.55 rounding up. */
export function zone2(ftp: number): { min: number; max: number } {
  checkFtp(ftp)
  return { min: Math.floor(ftp * 55 / 100) + 1, max: Math.floor(ftp * 75 / 100) }
}
