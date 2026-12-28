import type { Builder, Vec } from '../riverlife/geometry'
import type { XYZ } from '../world/path'
import { deck, doubleStair, parapet } from './baeckertreppe'
import type { QuayBatches } from './batches'
import { landungsbruecke } from './landungsbruecke'
import { siteOf, type Side } from './profile'
import { level, parapets, plan, stair, tracks, windows } from './rheinort'
import { cuts, grille, head, iron, reveal, type Opening, type Track } from './stonework'

const glass = 0x3d5a66,
  joinery = 0x43515b,
  lead = 0x2c3235

/** World metres to the frame of a batch instance. Local x points to the city. */
function anchored(origin: XYZ, ahead: XYZ) {
  const yaw = Math.atan2(ahead.x - origin.x, ahead.z - origin.z)
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  const local = (p: XYZ): Vec => {
    const x = p.x - origin.x,
      z = p.z - origin.z
    return [x * c - z * s, p.y - origin.y, x * s + z * c]
  }
  return { yaw, local }
}

/** Steel, glass and ironwork. Each site is a single batch with two details. */
export function fittings(station: (i: number) => Side, props: QuayBatches) {
  const { survey } = siteOf(station, 'rheinort')
  const { frame, river } = survey

  const quay = frame(356, 0, 0).y
  const berth = river(345, 3, 0)
  const pier = anchored(berth, river(346, 3, 0))
  function steiger(b: Builder) {
    landungsbruecke(b, river, quay, pier.local)
  }
  props.add(steiger, berth, pier.yaw, 460, 120)

  const centre = frame(354, plan.face, 0)
  const wall = anchored(centre, frame(355, plan.face, 0))
  const { front } = tracks(survey)
  const steps = stair(survey)
  function bastionFittings(b: Builder) {
    const at =
      (track: Track, out: number) =>
      (u: number, h: number): Vec =>
        wall.local(track(u, out, h))
    const pane = at(front, -reveal + 0.02),
      bars = at(front, -reveal + 0.05)
    function glazed(gap: Opening, mullions: number[], transom: number) {
      const line = cuts(gap)
      for (let i = 1; i < line.length; i++) {
        const [u, v] = [line[i - 1], line[i]]
        // Sky in the upper panes, the darker quay below.
        b.quad(
          pane(u, gap.sill),
          pane(v, gap.sill),
          pane(v, transom),
          pane(u, transom),
          glass,
          0.42,
          0.95,
        )
        b.quad(
          pane(u, transom),
          pane(v, transom),
          pane(v, head(gap, v)),
          pane(u, head(gap, u)),
          glass,
          1.05,
          1.7,
        )
        b.beam(bars(u, head(gap, u) - 0.03), bars(v, head(gap, v) - 0.03), 0.045, joinery)
      }
      for (const u of [gap.from + 0.04, ...mullions, gap.to - 0.04])
        b.beam(bars(u, gap.sill), bars(u, Math.max(head(gap, u) - 0.02, transom)), 0.04, joinery)
      for (const h of [gap.sill + 0.05, transom])
        b.beam(bars(gap.from, h), bars(gap.to, h), 0.045, joinery)
    }
    for (const arch of windows.arches) glazed(arch, [arch.from + 0.62, arch.to - 0.62], 1.62)
    glazed(windows.wide, [349.6, 350.3], 1.85)
    glazed(windows.door, [], 2.02)
    const { door, niche } = windows
    b.quad(
      pane(door.from, 0.03),
      pane(door.to, 0.03),
      bars(door.to, 0.72),
      bars(door.from, 0.72),
      joinery,
      0.7,
      1,
    )
    b.quad(
      pane(niche.from, 0.35),
      pane(niche.to, 0.35),
      pane(niche.to, 1.46),
      pane(niche.from, 1.46),
      lead,
      0.4,
    )
    b.beam(at(front, 0.06)(357.45, 0), at(front, 0.06)(357.45, level.cornice), 0.05, lead, 6)

    for (const { track, panels } of parapets(survey))
      for (const [u, v] of panels) {
        const p = at(track, -0.16)
        grille(b, (t, k) =>
          p(u + (v - u) * t, level.base + 0.02 + (level.coping - level.base - 0.04) * k),
        )
      }
    const { landing, run, pitch, track } = steps
    for (const [from, to, n] of [
      [0.5, landing.from - 0.15, 3],
      [landing.from + 0.15, landing.to - 0.15, 1],
      [landing.to + 0.15, run, 3],
    ])
      for (let i = 0; i < n; i++) {
        const u = (t: number) => from + ((to - from) * (i + t)) / n
        grille(b, (t, k) => wall.local(track(u(t), plan.cheek - 0.17, pitch(u(t)) + 0.08 + 0.68 * k)))
        b.beam(
          wall.local(track(u(0), plan.cheek - 0.17, pitch(u(0)))),
          wall.local(track(u(0), plan.cheek - 0.17, pitch(u(0)) + 0.78)),
          0.022,
          iron,
        )
      }
  }
  props.add(bastionFittings, centre, wall.yaw, 170, 60)

  const survey2 = siteOf(station, 'baeckerstrasse').survey
  const foot = survey2.frame(518.15, deck.face, 0)
  const second = anchored(foot, survey2.frame(519.15, deck.face, 0))
  const pair = doubleStair(survey2)
  function treppengelaender(b: Builder) {
    const { rise, landing, run, pitch, arms } = pair
    const { posts, width, height } = parapet
    for (let i = 1; i < posts.length; i++) {
      const from = posts[i - 1] + width,
        to = posts[i]
      for (let k = 0; k < 2; k++) {
        const u = (t: number) => from + ((to - from) * (k + t)) / 2
        grille(b, (t, h) =>
          second.local(survey2.frame(u(t), deck.face - 0.15, rise + 0.04 + (height - 0.06) * h)),
        )
      }
    }
    for (const arm of arms) {
      const place = (at: number, h: number) => second.local(arm(at, deck.face - 0.15, h))
      for (const [from, to, n] of [
        [0.02, landing.from + 0.05, 2],
        [landing.to - 0.02, run, 3],
      ]) {
        const u = (i: number) => from + ((to - from) * i) / n
        for (const h of [0.1, 0.93])
          b.beam(place(from, pitch(from) + h), place(to, pitch(to) + h), h > 0.5 ? 0.036 : 0.02, iron)
        for (let i = 0; i < n; i++) {
          grille(b, (t, k) => place(u(i + t), pitch(u(i + t)) + 0.12 + 0.79 * k))
          b.beam(place(u(i), pitch(u(i))), place(u(i), pitch(u(i)) + 0.93), 0.022, iron)
        }
      }
      grille(b, (t, k) =>
        place(
          landing.from + 0.38 + (landing.to - landing.from - 0.76) * t,
          landing.height + 0.04 + 0.8 * k,
        ),
      )
    }
  }
  props.add(treppengelaender, foot, second.yaw, 170, 60)
}
