import type { Surface } from '../world/geometry'
import type { Side, Survey } from './profile'
import {
  basalt,
  block,
  facade,
  flight,
  floodWall,
  granite,
  steps,
  type Opening,
  type Track,
} from './stonework'

/** Double stair below Bäckerstraße, stations read from the orthophoto. */
export const deck = { from: 515.5, to: 520.8, face: -8.4 }
export const piers = [
  [513.95, deck.from],
  [deck.to, 522.6],
] as const
const niche: Opening = { from: 517.97, to: 518.33, sill: 1.05, spring: 1.6, rise: 0.18 }
export const parapet = { height: 0.95, posts: [515.5, 517.9, 520.3], width: 0.5 }

export function doubleStair(survey: Survey) {
  const rise = survey.top(518) + 0.018
  const treads = steps(rise, 19, 8, 0.29, 1)
  const run = treads.at(-1)!.to
  const back = survey.wall(518) - 0.1
  const pitch = (at: number) => {
    let above = rise
    for (const { from, to, height } of treads) {
      if (at <= to) return above + ((height - above) * (at - from)) / (to - from)
      above = height
    }
    return 0
  }
  // `at` runs downhill from the deck, `right` is the lateral offset.
  const arms = [-1, 1].map((sign): Track => {
    const edge = sign < 0 ? deck.from : deck.to
    return (at, right, h) => survey.frame(edge + sign * at, right, h)
  })
  return { rise, treads, run, back, pitch, arms, landing: treads[7] }
}

export function baeckertreppe(
  { survey, span }: NonNullable<Side['site']>,
  stone: Surface,
  cap: Surface,
) {
  const { rise, treads, run, back, arms, landing } = doubleStair(survey)
  const front: Track = (s, out, h) => survey.frame(s, deck.face + out, h)
  facade(stone, front, deck.from, deck.to, rise, [niche], basalt * 1.1)
  // Pilasters, foot and cornice stand proud of the darker panels.
  for (const from of [515.5, 517.3, 518.55, 520.3])
    block(stone, front, [from, from + 0.5], [0, 0.1], 0.4, 2.62, basalt * 1.35)
  block(stone, front, [deck.from, deck.to], [0, 0.14], -0.05, 0.42, basalt * 1.15)
  block(stone, front, [deck.from - 0.08, deck.to + 0.08], [-0.3, 0.15], 2.62, rise + 0.02, basalt)
  const middle = (deck.from + deck.to) / 2
  for (const [from, to] of [
    [deck.from, middle],
    [middle, deck.to],
  ])
    stone.quad(
      survey.frame(from, back - 0.3, rise),
      survey.frame(from, deck.face, rise),
      survey.frame(to, deck.face, rise),
      survey.frame(to, back - 0.3, rise),
      0,
      from,
      deck.face - back + 0.3,
      to - from,
      0.95,
    )
  for (const from of parapet.posts)
    block(cap, front, [from, from + parapet.width], [-0.32, 0.03], rise, rise + 0.95, granite * 0.93)
  block(cap, front, [deck.from - 0.04, deck.to + 0.04], [-0.38, 0.09], rise + 0.95, rise + 1.1, granite)

  for (const arm of arms) {
    flight(stone, arm, treads, rise, () => [back, deck.face], [deck.face])
    const cheek: Track = (at, out, h) => arm(at, deck.face + out, h)
    const high = treads.filter((step) => step.height > 0.5).at(-1)!
    block(stone, cheek, [0, high.to], [0, 0.14], -0.05, 0.42, basalt * 1.15)
    // Granite posts frame the landing, a lower one ends the balustrade.
    for (const [from, to, foot, head] of [
      [landing.from + 0.03, landing.from + 0.38, landing.height, landing.height + 1.02],
      [landing.to - 0.38, landing.to - 0.03, landing.height, landing.height + 1.02],
      [run - 0.02, run + 0.42, -0.05, 1.2],
    ]) {
      block(cap, cheek, [from, to], [-0.33, 0.03], foot, head, granite * 0.95)
      block(cap, cheek, [from - 0.05, to + 0.05], [-0.38, 0.08], head, head + 0.11, granite * 1.05)
    }
    block(
      cap,
      cheek,
      [landing.from + 0.38, landing.to - 0.38],
      [-0.33, 0.03],
      landing.height + 0.86,
      landing.height + 1.02,
      granite,
    )
    // Rounded guard stone in front of the last post.
    for (const [r, low, top] of [
      [0.17, -0.05, 0.42],
      [0.12, 0.42, 0.52],
    ])
      block(
        cap,
        cheek,
        [run + 0.68 - r, run + 0.68 + r],
        [-0.15 - r, -0.15 + r],
        low,
        top,
        granite * 0.9,
      )
  }

  const post: Track = (s, out, h) => survey.frame(s, survey.wall(s) + out, h)
  for (const [from, to] of piers) {
    block(cap, post, [from, to], [-0.6, 0.2], rise - 0.02, rise + 1.08, granite)
    block(cap, post, [from - 0.06, to + 0.06], [-0.66, 0.26], rise + 1.08, rise + 1.22, granite * 1.06)
  }
  floodWall(survey, span[0], deck.from, stone, cap)
  floodWall(survey, deck.to, span[1], stone, cap)
}
