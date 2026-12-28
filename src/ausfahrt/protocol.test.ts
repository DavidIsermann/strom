import { describe, expect, it } from 'vitest'
import { standardBike } from '../training/profile'
import { circuits } from '../world/course'
import { companionStyle, courseLength, encode, MAX_MESSAGE_CHARS, parse, type Message } from './protocol'

const from = 'a3f1c2d4-0000-4000-8000-000000000001'
const to = 'a3f1c2d4-0000-4000-8000-000000000002'
const hello: Message = { v: 1, from, type: 'hello', alias: 'EISVOGEL 27', rider: standardBike }
const position: Message = {
  v: 1,
  from,
  type: 'position',
  seq: 4,
  courseM: courseLength('havel'),
  route: 'havel',
  distanceM: 31234.56,
  speedMps: 8.25,
  phase: 'riding',
  leg: 2,
}
const altered = (message: Message, patch: object) =>
  JSON.stringify({ ...JSON.parse(encode(message)), ...patch })

describe('what leaves the browser', () => {
  it('names every field, even if the app hands over a whole profile and motion', () => {
    const secrets = {
      callsign: 'GEHEIM',
      raceNumber: '7319',
      heartRateBpm: 173,
      powerW: 287,
      cadenceRpm: 91,
      weightKg: 68.4,
      ftp: 266,
      effort: 0.71,
      device: 'KICKR 5EB2',
      id: 'journal-session-id',
      samples: [1, 2, 3],
    }
    const rider = { ...standardBike, ...secrets, gloves: '#123456' }
    const texts = [
      encode({ ...hello, ...secrets, rider } as Message),
      encode({ ...position, ...secrets, rider } as Message),
      encode({ v: 1, from, type: 'full', to, ...secrets } as Message),
      encode({ v: 1, from, type: 'bye', ...secrets } as Message),
    ]
    const [first, second, full, bye] = texts.map((text) => JSON.parse(text))
    expect(Object.keys(first)).toEqual(['v', 'from', 'type', 'alias', 'rider'])
    expect(Object.keys(first.rider).sort()).toEqual(
      ['athlete', 'bike', 'build', 'gloves', 'helmet', 'jersey', 'kit', 'skin', 'wheels'].sort(),
    )
    expect(Object.keys(second)).toEqual([
      'v',
      'from',
      'type',
      'seq',
      'courseM',
      'route',
      'distanceM',
      'speedMps',
      'phase',
      'leg',
    ])
    expect(Object.keys(full)).toEqual(['v', 'from', 'type', 'to'])
    expect(Object.keys(bye)).toEqual(['v', 'from', 'type'])
    for (const secret of [
      'GEHEIM',
      '7319',
      '173',
      '287',
      '68.4',
      '266',
      '0.71',
      'KICKR',
      'journal-session',
    ])
      expect(texts.join()).not.toContain(secret)
  })

  it('stays within the size limit with every colour chosen', () => {
    const colour = '#abcdef'
    const rider = Object.fromEntries(
      [
        'jersey',
        'bike',
        'skin',
        'helmet',
        'clubColor',
        'trimColor',
        'bib',
        'socks',
        'shoes',
        'gloves',
        'tape',
        'bottle',
      ].map((part) => [part, colour]),
    )
    const text = encode({ ...hello, to, rider: companionStyle(rider) })
    expect(text.length).toBeLessThan(MAX_MESSAGE_CHARS / 2)
    expect(parse(text)).toMatchObject({ to, rider })
  })

  it('reports no speed while standing', () => {
    expect(JSON.parse(encode({ ...position, phase: 'paused' })).speedMps).toBe(0)
  })
})

describe('what comes in', () => {
  it('reads its own messages back', () => {
    for (const message of [
      position,
      { v: 1, from, type: 'full', to },
      { v: 1, from, type: 'bye' },
    ] as Message[])
      expect(parse(encode(message))).toEqual(message)
    expect(parse(encode(hello))).toMatchObject({ type: 'hello', from, alias: 'EISVOGEL 27' })
  })

  it('knows every course at its current length', () => {
    for (const { id, length } of Object.values(circuits)) {
      expect(courseLength(id)).toBeCloseTo(length, 2)
      expect(parse(altered(position, { route: id }))).toMatchObject({ route: id })
    }
  })

  it.each([
    ['no JSON', '{'],
    ['null', 'null'],
    ['a list', '[]'],
    ['no text', { v: 1 }],
    ['too much', altered(hello, { padding: 'x'.repeat(MAX_MESSAGE_CHARS) })],
    ['another version', altered(hello, { v: 2 })],
    ['no sender', altered(hello, { from: undefined })],
    ['a sender that is no id', altered(hello, { from: '<b>hallo</b>' })],
    ['an unknown type', altered(hello, { type: 'pause' })],
    ['an empty alias', altered(hello, { alias: '***' })],
    ['a broken recipient', altered(hello, { to: 7 })],
    ['a rejection for nobody', altered({ v: 1, from, type: 'full', to }, { to: undefined })],
    ['a course name that cannot be one', altered(position, { route: '<b>alps</b>' })],
    ['an endless course name', altered(position, { route: 'a'.repeat(33) })],
    ['an unknown course at a negative place', altered(position, { route: 'alps', distanceM: -1 })],
    ['an unknown course without a sequence', altered(position, { route: 'alps', seq: undefined })],
    ['a made-up elsewhere', altered(position, { type: 'elsewhere' })],
    ['an unknown phase', altered(position, { phase: 'saving' })],
    ['a missing distance', altered(position, { distanceM: null })],
    ['a distance as text', altered(position, { distanceM: '12' })],
    ['an infinite distance', encode(position).replace('31234.56', '1e999')],
    ['a negative distance', altered(position, { distanceM: -1 })],
    ['an absurd speed', altered(position, { speedMps: 101 })],
    ['a fractional sequence', altered(position, { seq: 1.5 })],
    ['a negative leg', altered(position, { leg: -1 })],
    ['no course length', altered(position, { courseM: undefined })],
  ])('drops %s', (_, text) => {
    expect(parse(text)).toBeUndefined()
  })

  it.each(['alps', 'constructor'])('keeps only the sign of life from the unknown course %s', (route) => {
    expect(parse(altered(position, { route }))).toEqual({
      v: 1,
      from,
      type: 'elsewhere',
      seq: 4,
      phase: 'riding',
    })
  })

  it('cleans alias and appearance and forgets unknown fields', () => {
    const rider = {
      jersey: 'url(https://example.org)',
      kit: 'club',
      callsign: 'X',
      raceNumber: '1',
      powerW: 200,
    }
    const message = parse(
      altered(hello, { alias: '<i>milan</i> und noch viel mehr', rider, powerW: 200 }),
    )!
    expect(message).not.toHaveProperty('powerW')
    if (message.type !== 'hello') throw new Error()
    expect(message.alias).toMatch(/^[A-Z ]{1,12}$/)
    expect(message.rider).toMatchObject({ jersey: standardBike.jersey, kit: 'club' })
    for (const key of ['callsign', 'raceNumber', 'powerW']) expect(message.rider).not.toHaveProperty(key)
    for (const broken of [null, 'red', 4, []])
      expect(parse(altered(hello, { rider: broken }))).toMatchObject({
        rider: { bike: standardBike.bike },
      })
  })
})
