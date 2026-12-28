import type { Surface } from '../world/geometry'
import type { XYZ } from '../world/path'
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

/** Stations and lateral offsets read from the orthophoto, heights from DOM1. */
export const plan = {
  north: 343.6,
  bend: 358.6,
  face: -6.25,
  bay: { from: 348, to: 354, face: -5.2 },
  apse: 3.7,
  south: 366.2,
  cheek: 366.6,
}
export const level = { cornice: 2.95, base: 3.42, deck: 3.8, coping: 4.55, top: 4.72 }
/** The Umweltinfozentrum: arched windows either side of the corbelled bay. */
export const windows = {
  arches: [
    { from: 344.7, to: 347.1, sill: 0.45, spring: 1.2, rise: 1.2 },
    { from: 354.5, to: 356.9, sill: 0.45, spring: 1.2, rise: 1.2 },
  ],
  wide: { from: 348.95, to: 350.95, sill: 0.45, spring: 2.35, rise: 0 },
  door: { from: 351.95, to: 352.95, sill: 0.03, spring: 2.35, rise: 0 },
  niche: { from: 357.75, to: 358.15, sill: 0.35, spring: 1.25, rise: 0.2 },
} satisfies Record<string, Opening | Opening[]>

export function tracks({ frame, wall }: Survey) {
  const back = wall(plan.bend)
  const half = (plan.face - back) / 2,
    middle = (plan.face + back) / 2
  // Half ellipse around the south end, parametrised by arc length.
  const arc = (a: number) => [plan.apse * Math.sin(a), half * Math.cos(a)]
  const lengths = [0]
  const n = 48
  for (let i = 1; i <= n; i++) {
    const [s, r] = arc((i * Math.PI) / n),
      [t, q] = arc(((i - 1) * Math.PI) / n)
    lengths.push(lengths[i - 1] + Math.hypot(s - t, r - q))
  }
  const front: Track = (s, out, h) => frame(s, plan.face + out, h)
  const bay: Track = (s, out, h) => frame(s, plan.bay.face + out, h)
  const gable: Track = (u, out, h) => frame(plan.north - out, plan.face - u, h)
  const bayEnd =
    (south: boolean): Track =>
    (u, out, h) =>
      frame(south ? plan.bay.to + out : plan.bay.from - out, plan.face + u, h)
  const apse: Track = (u, out, h) => {
    let i = 1
    while (i < n && lengths[i] < u) i++
    const a = ((i - 1 + (u - lengths[i - 1]) / (lengths[i] - lengths[i - 1])) * Math.PI) / n
    const [s, r] = arc(a)
    const nx = Math.sin(a) / plan.apse,
      nr = Math.cos(a) / half
    const k = out / Math.hypot(nx, nr)
    return frame(plan.bend + s + nx * k, middle + r + nr * k, h)
  }
  /** Southern outline of the round end at a lateral offset. */
  const outline = (right: number) =>
    plan.bend + plan.apse * Math.sqrt(Math.max(0, 1 - ((right - middle) / half) ** 2))
  return { front, bay, gable, bayEnd, apse, outline, back, round: lengths[n], depth: plan.face - back }
}

/** Parapet runs with their forged panels. The round end is solid stone. */
export function parapets(survey: Survey) {
  const t = tracks(survey)
  const run = (track: Track, from: number, to: number, panels: [number, number][] = []) => ({
    track,
    from,
    to,
    panels,
  })
  return [
    run(t.gable, 0, t.depth),
    run(t.front, plan.north, plan.bay.from, [
      [344.5, 345.35],
      [346.05, 346.9],
    ]),
    run(t.bay, plan.bay.from, plan.bay.to, [
      [348.6, 349.45],
      [350.1, 350.95],
      [351.6, 352.45],
      [352.95, 353.5],
    ]),
    run(t.bayEnd(false), 0, 1.05),
    run(t.bayEnd(true), 0, 1.05),
    run(t.front, plan.bay.to, plan.bend, [
      [354.8, 355.65],
      [356.5, 357.35],
    ]),
    ...Array.from({ length: 14 }, (_, i) => run(t.apse, (i * t.round) / 14, ((i + 1) * t.round) / 14)),
  ]
}

/** The stair fits between the promenade and the lower quay, one landing. */
export function stair(survey: Survey) {
  const rise = survey.top(364) + 0.018
  const treads = steps(rise, 19, 10, 0.29, 0.95)
  const origin = survey.wall(364) - 0.4
  const run = treads.at(-1)!.to
  const track: Track = (at, station, h) => survey.frame(station, origin + at, h)
  /** Pitch line through the noses, level across the landing. */
  const pitch = (at: number) => {
    let above = rise
    for (const { from, to, height } of treads) {
      if (at <= to) return above + ((height - above) * (at - from)) / (to - from)
      above = height
    }
    return 0
  }
  return { rise, treads, origin, run, track, pitch, landing: treads[9] }
}

export function bastion({ survey, span }: NonNullable<Side['site']>, stone: Surface, cap: Surface) {
  const t = tracks(survey)
  const { arches, wide, door, niche } = windows
  facade(stone, t.gable, 0, t.depth, level.cornice, [])
  facade(stone, t.front, plan.north, plan.bend, level.cornice, [arches[0], wide, door, arches[1], niche])
  for (let i = 0; i < 14; i++)
    facade(stone, t.apse, (i * t.round) / 14, ((i + 1) * t.round) / 14, level.cornice, [])
  // Rusticated foot, interrupted at the door.
  for (const [from, to] of [
    [plan.north, door.from - 0.1],
    [door.to + 0.1, plan.bend],
  ])
    block(stone, t.front, [from, to], [0, 0.07], -0.05, 0.34, basalt * 1.05)
  for (let i = 0; i < 5; i++)
    block(stone, t.apse, [(i * t.round) / 14, ((i + 1) * t.round) / 14], [0, 0.07], -0.05, 0.34, basalt)

  // Three stepped corbels carry the bay between window and door.
  block(stone, t.bay, [plan.bay.from, plan.bay.to], [-1.05, 0], 2.76, level.cornice, basalt * 0.9)
  const profile = [
    [0.02, 1.15],
    [0.16, 1.32],
    [0.2, 1.8],
    [0.34, 2.12],
    [0.62, 2.32],
    [0.95, 2.42],
    [0.98, 2.76],
  ]
  for (const from of [348.05, 351.2, 353.4]) {
    const to = from + 0.55
    for (let i = 1; i < profile.length; i++) {
      const [a, l] = profile[i - 1],
        [b, h] = profile[i]
      const tint = basalt * (0.72 + 0.07 * i)
      stone.quad(
        t.front(from, a, l),
        t.front(to, a, l),
        t.front(to, b, h),
        t.front(from, b, h),
        from,
        l,
        0.55,
        Math.hypot(b - a, h - l),
        tint,
        tint * 1.1,
      )
      for (const s of [from, to])
        stone.quad(
          t.front(s, 0, l),
          t.front(s, a, l),
          t.front(s, b, h),
          t.front(s, 0, h),
          0,
          l,
          (a + b) / 2,
          h - l,
          basalt * 0.8,
        )
    }
  }

  for (const { track, from, to, panels } of parapets(survey)) {
    block(stone, track, [from, to], [-0.36, 0.13], level.cornice, level.base, basalt * 0.92)
    let at = from
    for (const [u, v] of [...panels, [to, to]]) {
      block(
        cap,
        track,
        [at, u],
        [-0.32, 0],
        level.base,
        level.coping,
        granite * (at === from ? 1 : 0.94),
      )
      at = v
    }
    block(cap, track, [from, to], [-0.42, 0.09], level.coping, level.top, granite * 1.04)
  }

  // Terrace floor behind the parapet, up to the promenade wall.
  const floor = (a: XYZ, b: XYZ, c: XYZ, d: XYZ, u: number, v: number, w: number, l: number) =>
    stone.quad(a, b, c, d, u, v, w, l, 1.05)
  const bays = [plan.north, plan.bay.from, 350, 352, plan.bay.to, 356, plan.bend]
  for (let i = 1; i < bays.length; i++) {
    const from = bays[i - 1],
      to = bays[i]
    const edge = from >= plan.bay.from && to <= plan.bay.to ? plan.bay.face : plan.face
    const at = (s: number, r: number) => survey.frame(s, r, level.deck)
    floor(
      at(from, t.back),
      at(from, edge),
      at(to, edge),
      at(to, t.back),
      0,
      from,
      edge - t.back,
      to - from,
    )
  }
  for (let i = 0; i < 7; i++) {
    const r = (k: number) => plan.face - (k * t.depth) / 7
    const at = (s: number, right: number) => survey.frame(s, right, level.deck)
    floor(
      at(plan.bend, r(i)),
      at(t.outline(r(i)), r(i)),
      at(t.outline(r(i + 1)), r(i + 1)),
      at(plan.bend, r(i + 1)),
      0,
      0,
      3,
      t.depth / 7,
    )
  }

  const { rise, treads, origin, run, track, pitch, landing } = stair(survey)
  const width = (at: number): [number, number] => [
    Math.max(span[0], t.outline(origin + at) - 0.2),
    plan.cheek,
  ]
  flight(stone, track, treads, rise, width, [plan.cheek])
  // Granite handrail on the south cheek, resting on the forged panels.
  const rail: Track = (at, out, h) => track(at, plan.cheek - 0.17 + out, h)
  for (const [from, to] of [
    [0.45, landing.from],
    [landing.from, landing.to],
    [landing.to, run - 0.1],
  ])
    block(
      cap,
      rail,
      [from, to],
      [-0.15, 0.15],
      [pitch(from) + 0.76, pitch(to) + 0.76],
      [pitch(from) + 0.93, pitch(to) + 0.93],
      granite,
    )
  for (const at of [landing.from - 0.15, landing.to - 0.15])
    block(
      cap,
      rail,
      [at, at + 0.3],
      [-0.16, 0.16],
      landing.height - 0.1,
      landing.height + 1.02,
      granite * 0.95,
    )

  // Square newel with a granite ball at the foot of the stair.
  const newel: Track = (u, out, h) => track(run + 0.42 + u, plan.cheek - 0.17 + out, h)
  block(cap, newel, [-0.4, 0.4], [-0.4, 0.4], -0.05, 1.32, granite * 0.96)
  block(cap, newel, [-0.46, 0.46], [-0.46, 0.46], 1.32, 1.5, granite * 1.06)
  const ball = (i: number, k: number) => {
    const a = (i * Math.PI) / 6,
      e = (k * Math.PI) / 7
    return newel(
      0.38 * Math.sin(e) * Math.sin(a),
      0.38 * Math.sin(e) * Math.cos(a),
      1.84 - 0.38 * Math.cos(e),
    )
  }
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 7; k++)
      cap.quad(
        ball(i, k),
        ball(i + 1, k),
        ball(i + 1, k + 1),
        ball(i, k + 1),
        0,
        0,
        0.2,
        0.2,
        granite * (0.8 + 0.05 * k),
      )

  // Close the promenade wall again beside the opening.
  const post: Track = (s, out, h) => survey.frame(s, survey.wall(s) + out, h)
  block(cap, post, [plan.south, plan.south + 0.75], [-0.62, 0.22], rise - 0.02, rise + 1.12, granite)
  block(
    cap,
    post,
    [plan.south - 0.06, plan.south + 0.81],
    [-0.68, 0.28],
    rise + 1.12,
    rise + 1.26,
    granite * 1.06,
  )
  floodWall(survey, plan.south, span[1], stone, cap)
}
