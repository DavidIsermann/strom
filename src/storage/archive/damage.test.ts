import { expect, it } from 'vitest'
import { damageText } from './damage'

const found = (samples: number, workouts: number, readableCount: number, zones = 0) =>
  damageText({
    damaged: [
      ...Array.from({ length: samples }, () => ({ damage: 'samples' as const })),
      ...Array.from({ length: workouts }, () => ({ damage: 'workout' as const })),
      ...Array.from({ length: zones }, () => ({ damage: 'pulse-zone' as const })),
    ],
    readableCount,
  })

it('does not blame the measurements for a damaged workout', () => {
  const text = found(0, 1, 3)
  expect(text.title).toBe('1 Trainingsplan ist beschädigt')
  expect(text.problem).toBe(
    'Bei 1 Fahrt ist nur der Trainingsplan beschädigt, die Messwerte sind vollständig. Es wurde keine Sicherung erstellt.',
  )
  expect(text.offer).toContain('mit allen Messwerten, aber ohne Plan')
  expect(text.offer).toContain('Auch ihre Zeit im Pulsbereich entfällt')
  expect(text.offer).toContain('In diesem Browser bleibt alles unverändert.')
  expect(text.offer).not.toContain('fehlen')
  expect(text.consent).toBe('3 Fahrten sichern, davon 1 ohne Plan')
  expect(text.done(3)).toBe('Unvollständige Sicherung gestartet · 3 Fahrten, davon 1 ohne Trainingsplan')
})

it.each([
  [1, '1 Fahrt ohne Plan sichern', '1 Fahrt, ohne Trainingsplan'],
  [2, '2 Fahrten ohne Plan sichern', '2 Fahrten, ohne Trainingsplan'],
])('names the loss if every ride loses its workout (%i)', (n, consent, done) => {
  const text = found(0, n, n)
  expect(text.consent).toBe(consent)
  expect(text.done(n)).toBe('Unvollständige Sicherung gestartet · ' + done)
})

it('keeps missing rides and missing workouts apart', () => {
  const text = found(2, 1, 4)
  expect(text.title).toBe('3 Fahrten sind beschädigt')
  expect(text.problem).toMatch(
    /^Bei 2 Fahrten sind die Messwerte .* Bei 1 Fahrt ist nur der Trainingsplan/,
  )
  expect(text.offer).toMatch(/Messwerten fehlen darin\. .* ohne Plan\./)
  expect(text.done(4)).toBe(
    'Unvollständige Sicherung gestartet · 4 Fahrten, davon 1 ohne Trainingsplan, 2 fehlen',
  )
})

it('does not mention workouts if only measurements are damaged', () => {
  const text = found(1, 0, 1)
  expect(text.title).toBe('1 Fahrt ist beschädigt')
  expect(text.consent).toBe('1 übrige Fahrt sichern')
  expect(text.done(1)).toBe('Unvollständige Sicherung gestartet · 1 Fahrt, 1 fehlt')
  expect(text.problem + text.offer).not.toMatch(/[Pp]lan|Pulsbereich/)
  expect(found(1, 0, 0).offer).toMatch(/^Es gibt keine Fahrten mit lesbaren Messwerten/)
})

it('names a damaged pulse zone and everything the copy loses with it', () => {
  const text = found(0, 0, 3, 1)
  expect(text.title).toBe('1 Pulsbereich ist beschädigt')
  expect(text.problem).toMatch(
    /^Bei 1 Fahrt ist nur der Pulsbereich beschädigt, die Messwerte sind voll/,
  )
  expect(text.offer).toContain('mit allen Messwerten, aber ohne Pulsbereich und ohne Trainingsplan')
  expect(text.consent).toBe('3 Fahrten sichern, davon 1 ohne Plan und Pulsbereich')
  const mixed = found(0, 1, 2, 1)
  expect(mixed.title).toBe('2 Fahrten sind beschädigt')
  expect(mixed.consent).toBe('2 Fahrten ohne Plan und Pulsbereich sichern')
  expect(mixed.done(2)).toBe(
    'Unvollständige Sicherung gestartet · 2 Fahrten, ohne Trainingsplan und Pulsbereich',
  )
})
