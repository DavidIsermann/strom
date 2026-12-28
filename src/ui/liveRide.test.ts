import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { RideFrame } from '../ride'
import { defaults, type Profile } from '../training/profile'
import { Workout } from '../training/session'
import { LiveRide, liveColumns, liveSpan, liveTicks, viewAt } from './LiveRide'

vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)

const target = { min: 121, max: 139 }
type Input = { powerW?: number; cadenceRpm?: number; bpm?: number }

function start(patch: Partial<Profile> = {}, source: 'trainer' | 'demo' = 'trainer') {
  let ms = 0
  const append = vi.fn(async () => ({ revision: 1 }))
  const ride = new Workout({ append } as never, { ...defaults, ...patch }, () => ms)
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  if (source === 'trainer') ride.receive('trainer', { powerW: 150 })
  ride.start(source)
  const go = (seconds: number, { powerW = 150, cadenceRpm, bpm }: Input = {}, each?: () => void) => {
    for (let i = 0; i < seconds * 2; i++) {
      if (source === 'trainer') ride.receive('trainer', { powerW, cadenceRpm })
      if (bpm) ride.receive('heart', { heartRateBpm: bpm })
      ms += 500
      ride.tick()
      each?.()
    }
  }
  return { ride, go, append }
}
const html = (ride: Workout) => renderToStaticMarkup(createElement(LiveRide, { ride, close: () => {} }))
const text = (ride: Workout) =>
  html(ride)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')

it('shows nothing outside a ride, so that the history keeps its place', () => {
  expect(html(new Workout(undefined, defaults, () => 0))).toBe('')
})

it('reads the running ride with the exact time in the pulse zone', () => {
  const { ride, go } = start({ pulseTarget: target })
  go(20, { cadenceRpm: 84, bpm: 110 })
  go(40, { cadenceRpm: 84, bpm: 130 })
  expect(ride.session!.session.pulseZone!.inZoneSeconds).toBeCloseTo(40, 6)
  const shown = text(ride)
  expect(shown).toContain('Aufzeichnung läuft')
  expect(shown).toContain('Fahrzeit 00:01:00')
  expect(shown).toContain('In deiner Zone 2 00:40 Im Bereich')
  expect(shown).toContain('Leistung 150 W Ø 150 W, Spitze 150 W')
  expect(shown).toMatch(/Puls 130 bpm Ø 12\d bpm, Zone 2 121–139/)
  expect(shown).toContain('Kadenz 84 rpm')
  expect(html(ride)).toContain('lane-band')
})

it('says how much of the ride has a pulse and never carries a lost value on', () => {
  const { ride, go } = start({ pulseTarget: target })
  go(10, { cadenceRpm: 80, bpm: 130 })
  go(30)
  const shown = text(ride)
  expect(shown).toMatch(/Gerade kein Pulswert, Puls gemessen 00:1\d/)
  expect(shown).toContain('Puls – bpm')
  // Measured earlier in this ride, but not at the moment.
  expect(shown).toContain('Kadenz – rpm')
  expect(html(ride).match(/lane-gap/g)).toHaveLength(1)
})

it('invents neither cadence nor pulse nor a target', () => {
  const { ride, go } = start()
  go(20)
  expect(text(ride)).toContain('Noch kein Pulswert')
  expect(text(ride)).not.toMatch(/Kadenz|rpm|bpm|Zone/)
  const demo = start({ pulseTarget: target }, 'demo')
  demo.go(20, { bpm: 130 })
  expect(demo.ride.session!.engine.samples.at(-1)!.cadenceRpm).toBeGreaterThan(0)
  const shown = text(demo.ride)
  expect(shown).toContain('Simulierte Leistung 130 W')
  expect(shown).toContain('In der Probefahrt nicht gemessen')
  expect(shown).not.toMatch(/Kadenz|rpm|bpm|Zone/)
})

it('respects a hidden zone guide and shows the goals of this ride only', () => {
  const { ride, go } = start({ pulseTarget: target, zoneGuide: false, targetMinutes: 10 })
  go(30, { bpm: 130 })
  const shown = text(ride)
  expect(shown).not.toContain('Zone')
  expect(shown).toContain('noch 09:30')
  expect(shown).not.toContain('bis zum Ziel')
})

it('keeps one way back in the fixed header of a low window, next to the cross', () => {
  const { ride, go } = start()
  go(3)
  const back = 'Zurück zur Fahrt</button>',
    cross = 'aria-label="Schließen"'
  const header = () => html(ride).match(/<header.*?<\/header>/)![0]
  expect(html(ride)).not.toContain('data-short')
  expect(header()).toContain(cross)
  expect(header()).not.toContain(back)
  try {
    vi.stubGlobal('innerWidth', 844)
    vi.stubGlobal('innerHeight', 390)
    expect(html(ride)).toContain('data-short="true"')
    expect(html(ride).split(back)).toHaveLength(2)
    expect(header()).toContain(back)
    expect(header()).toContain(cross)
    // Too narrow for both. The cross stays.
    vi.stubGlobal('innerWidth', 375)
    expect(header()).not.toContain(back)
    expect(header()).toContain(cross)
  } finally {
    vi.stubGlobal('innerWidth', 1600)
    vi.stubGlobal('innerHeight', 900)
  }
})

it('names a pause and its reason', () => {
  const { ride, go } = start()
  go(10)
  ride.pause()
  expect(text(ride)).toContain('Pausiert')
  expect(text(ride)).toContain('Manuell pausiert')
})

it('keeps a short pulse and cadence after an hour, also between two parts of the curve', () => {
  const { ride, go } = start()
  go(3600)
  go(2, { cadenceRpm: 80, bpm: 130 })
  const lane = () => html(ride).match(/aria-label="Puls" style="[^"]*"/)![0]
  const height = lane()
  // The curve ends at 3600 until second 3615 is complete. By 3611 both sensors are silent.
  for (let second = 3602; second < 3620; second++) {
    const shown = text(ride)
    expect(shown).not.toContain('Noch kein Pulswert')
    expect(shown).toContain('Ø 130 bpm')
    expect(shown).toMatch(/Kadenz (80|–) rpm/)
    expect(lane()).toBe(height)
    go(1)
  }
  expect(text(ride)).toMatch(/Puls – bpm Ø 130 bpm, gemessen 00:0\d/)
}, 20_000)

it('counts the measured pulse time once, next to the zone or else next to the pulse', () => {
  const guided = start({ pulseTarget: target }),
    plain = start()
  for (const { go } of [guided, plain]) {
    go(20, { bpm: 130 })
    go(40)
  }
  expect(text(guided.ride).match(/gemessen 00:2\d/g)).toHaveLength(1)
  expect(text(plain.ride)).toMatch(/Ø 130 bpm, gemessen 00:2\d/)
  const full = start()
  full.go(40, { bpm: 130 })
  expect(text(full.ride)).not.toContain('gemessen')
})

it('shows no speed and no simulated power as current while the ride rests', () => {
  for (const source of ['trainer', 'demo'] as const) {
    const { ride, go } = start({}, source)
    go(20)
    expect(text(ride)).toMatch(/Tempo \d+,\d km\/h Ø/)
    ride.pause()
    expect(ride.frame.speedMps).toBeGreaterThan(0)
    expect(text(ride)).toMatch(/Tempo – km\/h Ø \d+,\d km\/h/)
    // The trainer is still connected and really reports this power.
    expect(text(ride)).toContain(source === 'demo' ? 'Leistung – W Ø 130 W' : 'Leistung 150 W Ø 150 W')
  }
})

it('shows a failed save together with the reason for the pause', async () => {
  const { ride, go, append } = start()
  go(3)
  expect(html(ride)).toContain('<div class="live-notice" role="status"></div>')
  append.mockRejectedValue(new Error('Speicher voll'))
  ride.pause()
  await vi.waitFor(() => expect(ride.warning).not.toBe(''))
  expect(html(ride)).toContain(
    'role="status"><p>Manuell pausiert</p><p>Zwischenspeichern fehlgeschlagen. Speicher voll</p></div>',
  )
})

it('counts pauses in words and draws one line for two in the same second', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const { ride, go } = start({ targetMinutes: 10 }, 'demo')
    go(20)
    expect(text(ride)).not.toContain('Pause')
    // The simulated clock above left the wall clock behind.
    vi.setSystemTime(Date.now() + 20_000)
    for (const count of ['1 Pause', '2 Pausen']) {
      ride.pause()
      vi.setSystemTime(Date.now() + 2000)
      ride.resume()
      expect(text(ride)).toContain('noch 09:40, ' + count)
    }
    expect(ride.session!.session.pauses.map(({ at }) => at)).toEqual([20, 20])
    expect(html(ride).match(/lane-pause/g)).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

it('claims no mean and no peak before the first turn of the pedals', () => {
  const ride = new Workout({ append: vi.fn() } as never, defaults, () => 0)
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.start('trainer')
  expect(text(ride)).toContain('Zum Start lostreten')
  expect(text(ride)).not.toMatch(/Ø|Spitze/)
})

it('labels the recent minutes as riding time', () => {
  const texts = (narrow: boolean) => liveTicks(liveSpan(7200, true), narrow).map((tick) => tick.text)
  expect(texts(false)).toEqual(['−5 min Fahrzeit', '−4 min', '−3 min', '−2 min', '−1 min', 'jetzt'])
  expect(texts(true)[0]).toBe('−5 min')
})

it('moves the lanes for a new layout or period, not for a curve that only grew', () => {
  const rows = { heights: [], bases: [], from: 0, to: 1, top: 0, base: 1 }
  const opened = viewAt(null, rows, false, 1000)
  expect(opened.until).toBe(1850)
  expect(viewAt(opened, rows, false, 5000)).toBe(opened)
  const recent = viewAt(opened, rows, true, 5000)
  expect(recent.until).toBe(5550)
  // A second completed during the movement lets it finish.
  expect(viewAt(recent, rows, true, 5200).until - 5200).toBe(350)
  expect(viewAt(recent, { ...rows }, true, 9000).until).toBe(9550)
})

it('leaves recording, clock and checkpoints exactly as without the page', () => {
  const plain = start({ pulseTarget: target }),
    watched = start({ pulseTarget: target })
  const input = { powerW: 180, cadenceRpm: 90, bpm: 128 }
  plain.go(40, input)
  watched.go(40, input, () => html(watched.ride))
  expect(watched.ride.phase).toBe('riding')
  expect(watched.ride.session!.engine.snapshot()).toEqual(plain.ride.session!.engine.snapshot())
  expect(watched.ride.session!.session.pulseZone).toEqual(plain.ride.session!.session.pulseZone)
  expect(watched.ride.getRevision()).toBe(plain.ride.getRevision())
  expect(watched.append).toHaveBeenCalledTimes(plain.append.mock.calls.length)
})

it('keeps ridden parts fixed while a long ride grows', () => {
  const samples = Array.from(
    { length: 7200 },
    (_, i) => ({ seconds: i + 1, powerW: (i * 37) % 300, speedMps: 10 }) as RideFrame,
  )
  const early = liveColumns(samples, 'powerW', liveSpan(3605, false))
  const later = liveColumns(samples, 'powerW', liveSpan(3999, false))
  expect(liveSpan(3605, false)).toEqual({ from: 0, to: 3600, step: 15, length: 3600 })
  expect(later.slice(0, early.length)).toEqual(early)
  expect(liveSpan(7200, false).to / liveSpan(7200, false).step).toBeLessThanOrEqual(360)
  expect(liveSpan(7200, true)).toEqual({ from: 6900, to: 7200, step: 1, length: 300 })
  expect(liveSpan(40, true)).toEqual({ from: 0, to: 40, step: 1, length: 120 })
  expect(liveColumns(samples, 'speedMps', liveSpan(2, false))).toEqual([36, 36])
  expect(liveColumns(samples, 'heartRateBpm', liveSpan(2, false))).toEqual([null, null])
})
