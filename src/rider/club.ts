/** Keep a trailing space while typing the next word. */
export function printDraft(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw
    .normalize('NFC')
    .toUpperCase()
    .replace(/ẞ/g, 'SS')
    .replace(/[^A-ZÄÖÜ0-9. -]/g, '')
    .replace(/ +/g, ' ')
    .trimStart()
    .slice(0, 12)
}

/** Keep the atlas, profile and preview on the same twelve printable characters. */
export function callSign(raw: unknown): string {
  return printDraft(raw).trimEnd()
}

export function raceNumber(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\D/g, '').slice(0, 4) : ''
}
