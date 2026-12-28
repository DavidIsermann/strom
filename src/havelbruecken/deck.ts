import { clamp, mix, type Path, type Section } from '../world/path'
import { handrail, lamp, line, pos, shift, sides, type Ground, type Site, type Span } from './model'

type Name = 'Heerstraßenbrücke' | 'Jafféstraße' | 'Messedamm'
const iron = 0x394b48,
  granite = 0xa8a69e
const paving = 0xb8b4a8,
  concrete = 0x98958d,
  asphalt = 0x55575a

/** The plate below the ride and its two shoulders use actual course frames,
 * particularly on the 23 m radius entry to Messedamm. */
function cycleway(site: Site, course: Path, span: Span, name: Name) {
  const { core, detail, fine } = site
  const heer = name === 'Heerstraßenbrücke'
  const messe = name === 'Messedamm'
  const right = heer ? 5.27 : messe ? 2.45 : 2.17
  const paint = heer ? iron : messe ? 0x477576 : 0x506671
  const length = span.to - span.from
  const count = Math.ceil(length / (heer ? 2.12 : 1.88))
  const at = (i: number) => course.at(span.from + (length * i) / count)
  const rail = (s: number) => (heer ? s < -21.6 || s > 3.1 : !messe || Math.abs(s + 1.25) > 2.35)
  for (let i = 0; i < count; i++) {
    const a = at(i),
      b = at(i + 1)
    const s = (a.distance + b.distance - span.from - span.to) / 2
    const hasRail = rail(s)
    core.box(a, b, (right - 3.37) / 2, -0.37, right + 3.89, 0.56, concrete, i === 0 || i === count - 1)
    // A small underlap closes seams with the independent 90 mm asphalt mesh.
    for (const [left, end] of [
      [-3.63, -2.93],
      [1.43, right + 0.26],
    ]) {
      site.core.light.use(
        site.light.road,
        () => core.box(a, b, (left + end) / 2, -0.057, end - left, 0.085, paving),
        true,
      )
    }
    core.box(a, b, right + 0.035, -0.44, 0.45, 0.75, 0xaba699)
    core.box(a, b, right - 0.25, -0.744, 0.57, 0.239, 0x656765)
    core.box(a, b, -2.85, -0.75, 0.39, 0.25, 0x6a7473)
    detail.box(a, b, right + 0.258, -0.33, 0.034, 0.071, 0x656765)
    if (i % 2 === 0) detail.block(a, -0.52, -0.712, 0.35, right + 3.27, 0.14, 0x7d8178)
    if (hasRail) {
      core.box(a, b, right, 0.067, 0.41, 0.178, 0xcac7be, true)
      core.box(a, b, right, 1.249, 0.106, 0.091, paint)
      handrail(detail, pos(a, right, 1.303), pos(b, right, 1.303), heer ? 0x607067 : 0x809394)
      for (const h of [0.265, 1.061]) detail.box(a, b, right, h, 0.062, 0.059, paint)
      for (const f of [a, b]) {
        if (f === a && i > 0 && rail(s - length / count)) continue
        core.block(f, right, 0.714, 0.106, 0.109, 1.16, paint)
        detail.block(f, right, 0.215, 0.196, 0.185, 0.126, paint)
        detail.block(f, right, 1.18, 0.164, 0.152, 0.091, paint)
      }
      const n = heer ? 12 : 11
      for (let j = 1; j < n; j++) {
        const f = at(i + j / n)
        fine.block(f, right, 0.66, 0.031, 0.042, 0.766, paint)
        if (heer && j % 3 === 0) {
          for (const k of sides) {
            fine.bar(pos(f, right, 0.66, 0.123 * k), pos(f, right, 1.04), 0.033, 0.032, paint)
            fine.bar(pos(f, right, 0.66, 0.123 * k), pos(f, right, 0.28), 0.033, 0.032, paint)
          }
          fine.block(f, right, 0.67, 0.102, 0.069, 0.102, 0x9a8b63)
        }
      }
    }
    // A raised separator on the traffic side. No post over the riding surface.
    core.box(a, b, -3.428, 0.045, 0.346, 0.131, 0xcac7be, true)
    detail.box(a, b, -3.287, 0.118, 0.053, 0.019, 0xddd8cc)
    if (!heer) {
      core.block(a, -3.43, 0.393, 0.094, 0.1, 0.608, 0x687373)
      core.box(a, b, -3.43, 0.622, 0.142, 0.159, 0x839191)
      detail.box(a, b, -3.342, 0.622, 0.035, 0.038, 0xaab3ad)
      if (i % 3 === 1) detail.block(a, -3.332, 0.622, 0.161, 0.036, 0.089, 0xf5edd2)
    }
  }
  for (const k of sides) {
    const a = at(k < 0 ? 0 : count)
    const foot = k < 0 ? span.from : span.to
    const f = course.at(foot - k * 1.35)
    core.block(f, -0.65, -3.27, 0.97, right + 3.5, 5.51, 0x92908a)
    if (heer) {
      for (const [h, w, r] of [
        [0.174, 1.28, 0.36],
        [1.03, 1.04, 1.4],
        [1.7, 1.21, 0.2],
        [1.91, 1.28, 0.26],
        [2.12, 1.05, 0.18],
      ])
        core.block(shift(a, -k * 1.33), right, h, w, w, r, granite)
    } else {
      core.block(a, right, 0.51, 0.5, 0.5, 1.05, concrete)
      core.block(a, right, 1.06, 0.53, 0.55, 0.09, 0xd3cfc3)
    }
  }
}

function busStop(site: Site, frame: Section) {
  const { detail: g, core } = site
  for (const i of [-2.73, 0, 2.73]) {
    core.block(shift(frame, i), 0, 1.32, 0.08, 0.096, 2.5, iron)
    g.block(shift(frame, i), -0.62, 2.525, 0.09, 1.51, 0.114, iron)
  }
  core.block(frame, -0.61, 2.598, 5.89, 1.59, 0.143, 0x677975)
  g.block(frame, -0.6, 2.7, 5.89, 1.61, 0.062, 0xa6a49b)
  g.block(frame, 0, 1.44, 5.47, 0.063, 0.071, 0x9badaf)
  for (const k of sides) {
    g.block(shift(frame, k * 1.4), -0.32, 0.56, 2.5, 0.383, 0.082, 0x996953)
    for (const j of sides)
      g.block(shift(frame, k * 1.4 + 0.88 * j), -0.31, 0.31, 0.12, 0.286, 0.49, iron)
    g.block(shift(frame, k * 1.4), -0.12, 0.855, 2.5, 0.085, 0.272, 0x956648)
  }
  // Slim illuminated timetable case and a separate stop post.
  const f = shift(frame, 3.8, -0.52)
  g.block(f, 0, 1.49, 0.082, 0.084, 2.91, 0x717977)
  g.block(f, 0, 2.74, 0.492, 0.125, 0.565, 0xf2bc34)
  g.tube(pos(f, -0.09, 2.74), pos(f, 0.09, 2.74), 0.206, 0x387752, 14)
  g.tube(pos(f, -0.096, 2.74), pos(f, 0.096, 2.74), 0.173, 0xf3da56, 14)
  for (const k of sides) g.block(shift(f, k * 0.068), 0, 2.74, 0.041, 0.203, 0.222, 0x247455)
  g.block(f, 0, 2.74, 0.17, 0.203, 0.043, 0x247455)
  g.block(f, 0, 1.47, 0.45, 0.092, 0.66, 0x325761)
  g.light.use('cabin', () => g.block(f, 0, 1.47, 0.39, 0.102, 0.574, 0xe3e4d7))
  for (let j = 0; j < 6; j++) g.block(f, 0, 1.29 + j * 0.065, 0.29, 0.108, 0.021, 0x787c82)
}

/** The outer kerbs follow the skew of the real abutments. They cannot be
 * constructed by offsetting the tight turn on to Messedamm by 60 metres. */
function trafficDeck(site: Site, course: Path, span: Span, name: Name, ground: Ground) {
  const { core, detail } = site
  const heer = name === 'Heerstraßenbrücke',
    messe = name === 'Messedamm'
  const mid = (span.from + span.to) / 2
  const center = course.at(mid)
  const outside = heer ? 44.5 : messe ? 20 : 25.3
  const end = heer ? [-84, -16] : messe ? [-31, 22] : [-21, 5.4]
  // The neighbouring pavement is cut normal to the route 15.3 m beyond each
  // end. On Heerstraße the outer abutment is almost 60 m behind the inner one.
  const joins = [course.at(span.from - 16.65), course.at(span.to + 16.65)]
  const before = messe ? 15 : 9
  const after = heer ? 36 : 15
  const steps = Math.ceil((span.to - span.from) / 2)
  const section = (t: number, d: number) => {
    const u = clamp(t, 0, 1)
    const f = course.at(mix(span.from, span.to, u))
    const inner = shift(f, 0, -3.52)
    const outer = shift(center, mix(end[0], end[1], u), -outside)
    const w = (d - 3.52) / (outside - 3.52)
    const p = line(
      mix(inner.x, outer.x, w),
      mix(f.y, center.y + 0.12, w),
      mix(inner.z, outer.z, w),
      center.dx,
      center.dz,
    )
    // Crown the wide main carriageway and taper it into the surveyed streets.
    if (heer) p.y += clamp((d - 4.8) / 8, 0, 1) * clamp((37 - d) / 20, 0, 1) * 0.337
    if (t !== u) {
      const joint = joins[u]
      const blend = (Math.abs(t - u) * steps) / (u ? after : before)
      const kerb = heer ? 38.16 : messe ? 13.53 : 16.2
      const target = heer ? 36.35 : messe ? (u ? 10.27 : 25.3) : u ? 15.8 : 15.47
      const edge =
        d < kerb
          ? mix(3.52, target, (d - 3.52) / (kerb - 3.52))
          : mix(target, target + 2.45, (d - kerb) / (outside - kerb))
      const q = shift(joint, 0, -edge)
      const distance = (q.x - p.x) * joint.dx + (q.z - p.z) * joint.dz
      // Some outer lanes already extend beyond the western join.
      if (distance * (u ? 1 : -1) <= 0.45) return shift(p, (u ? 1 : -1) * blend * 0.45)
      p.x = mix(p.x, q.x, blend)
      p.z = mix(p.z, q.z, blend)
      // Follow the curved inner kerb instead of cutting across the cycleway.
      const arc = shift(course.at(mix(f.distance, joint.distance, blend)), 0, -3.52)
      const last = shift(joint, 0, -3.52)
      p.x += (arc.x - mix(inner.x, last.x, blend)) * (1 - w)
      p.z += (arc.z - mix(inner.z, last.z, blend)) * (1 - w)
      const level = clamp(ground(q.x, q.z) + 0.1, joint.y - 0.42, joint.y + 0.48)
      p.y = mix(p.y, level, blend)
    }
    p.y += clamp(ground(p.x, p.z) + 0.125 - p.y, 0, 0.62)
    return p
  }
  // Lane edges are shared by pavement, paint, kerbs, piers and adjacent rows.
  const rows = new Map<number, Map<number, Section>>()
  function at(t: number, d: number) {
    let row = rows.get(t)
    if (!row) {
      row = new Map()
      rows.set(t, row)
    }
    let p = row.get(d)
    if (!p) {
      p = section(t, d)
      row.set(d, p)
    }
    return p
  }
  const lanes = heer
    ? [
        [5.65, 7, 3.2],
        [31.78, 2, 3.15],
      ]
    : messe
      ? [[3.64, 3, 3.24]]
      : [[3.64, 4, 3.1]]
  const cuts = [3.52]
  for (const [d, n, width] of lanes) {
    for (let j = 0; j <= n; j++) {
      cuts.push(d + j * width)
      // The bank rises sharply at the inside of the first through lane.
      if (heer && d < 6 && j === 0) cuts.push(6.7, 7.77)
    }
  }
  cuts.push(outside)
  function strip(t: number, u: number, lo: number, hi: number, y: number, paint: number) {
    // Decreasing d moves right, winding faces the sky.
    core.quad(
      pos(at(t, hi), 0, y),
      pos(at(t, lo), 0, y),
      pos(at(u, lo), 0, y),
      pos(at(u, hi), 0, y),
      paint,
    )
  }
  for (let i = -before; i < steps + after; i++) {
    const t = i / steps,
      u = (i + 1) / steps
    const slab = (q: number) => [
      pos(at(q, outside), 0, 0.021),
      pos(at(q, 3.52), 0, 0.021),
      pos(at(q, 3.52), 0, -0.7),
      pos(at(q, outside), 0, -0.7),
    ]
    core.sweep(slab(t), slab(u), [-1, concrete, concrete, concrete], false)
    site.core.light.use(
      site.light.road,
      () => {
        for (let j = 1; j < cuts.length; j++) strip(t, u, cuts[j - 1], cuts[j], 0.021, asphalt)
      },
      true,
    )
    for (const [d, n, width] of lanes) {
      for (let j = 0; j <= n; j++) {
        const pos = d + j * width
        if (!j || j === n || (i + 50) % 5 < 2) strip(t, u, pos - 0.066, pos + 0.066, 0.039, 0xdbd7ce)
      }
    }
    for (const [a, b] of heer
      ? [
          [3.52, 5.56],
          [28.16, 31.69],
          [38.16, 44.5],
        ]
      : messe
        ? [[13.53, 20]]
        : [[16.2, 25.3]]) {
      strip(t, u, a, b, 0.125, paving)
      for (const edge of [a, b]) {
        const v = at(t, edge),
          w = at(u, edge)
        core.bar(pos(v, 0, 0.062), pos(w, 0, 0.062), 0.146, 0.15, 0xcac7be)
      }
    }
    if (i < 0 || i >= steps) continue
    const a = at(t, outside - 0.2),
      b = at(u, outside - 0.2)
    core.bar(pos(a, 0, 1.23), pos(b, 0, 1.23), 0.114, 0.105, iron)
    detail.bar(pos(a, 0, 0.52), pos(b, 0, 0.52), 0.058, 0.064, iron)
    core.block(a, 0, 0.68, 0.095, 0.092, 1.13, iron)
    if (i % 3 === 0) detail.bar(pos(at(t, 3.84), 0, -0.74), pos(a, 0, -0.74), 0.28, 0.24, 0x676f6b)
  }
  for (const t of [0, 1])
    core.bar(pos(at(t, 3.52), 0, -3.25), pos(at(t, outside), 0, -3.25), 1.2, 5.38, 0x989588)
  for (const t of heer ? [0.1, 0.5, 0.9] : [0.21, 0.81]) {
    lamp(site, at(t, heer ? 4.1 : 3.74), 0, -1.89)
    lamp(site, at(t, heer ? 29.1 : messe ? 14.1 : 17.2), 0, 1.92)
  }
  if (heer) busStop(site, at(0.64, 3.87))
}

function approachWalks(site: Site, course: Path, span: Span, name: Name, ground: Ground) {
  for (const k of sides) {
    const station = k < 0 ? span.from : span.to
    const point = (i: number, outer: boolean) => {
      const t = i / 10
      const f = course.at(station + 16.4 * k * t)
      const width = mix(name === 'Heerstraßenbrücke' ? 5.34 : 2.67, 5.21, t)
      const p = pos(f, outer ? width : 2.24)
      const level = clamp(ground(p.x, p.z) + 0.21, f.y - 0.54, f.y + 0.14)
      p.y += mix(-0.02, level - f.y, Math.min(1, t * 1.8))
      return p
    }
    for (let j = 0; j < 10; j++) {
      const i = k < 0 ? 10 - j : j
      const a = point(i, true),
        b = point(i + k, true)
      site.core.quad(point(i, false), a, b, point(i + k, false), paving)
      site.core.bar(a, b, 0.133, 0.119, 0xcac7be)
      site.core.quad(a, a.clone().setY(a.y - 0.57), b.clone().setY(b.y - 0.57), b, concrete)
    }
  }
}

function avus(site: Site, join: Section, ground: Ground) {
  const { core, detail } = site
  const f = shift(site.center, -3.9, -39.8, 0.14)
  const a = shift(f, -52),
    b = shift(f, 58)
  core.box(a, b, 0, -0.47, 39.82, 0.89, asphalt, true)
  for (const [d, n] of [
    [-13.75, 2],
    [-1.85, 2],
    [10.27, 3],
  ]) {
    for (let i = 0; i <= n; i++) {
      const lane = d + (i - n / 2) * 3.58
      if (i === 0 || i === n) core.box(a, b, lane, -0.015, 0.17, 0.031, 0xd3cfc3)
      else
        for (let j = -49; j < 52; j += 13)
          detail.block(shift(f, j), lane, -0.014, 5.5, 0.15, 0.032, 0xdbd7ce)
    }
  }
  const edges = [-19.45, -7.45, 3.14, 19.36]
  for (const d of edges) {
    core.box(a, b, d, 0.22, 0.46, 0.54, 0x92908a, true)
    core.box(a, b, d, 0.694, 0.194, 0.234, 0x7c8688)
    for (let j = -51; j <= 57; j += 3.5) detail.block(shift(f, j), d, 0.55, 0.113, 0.113, 0.43, 0x626e70)
    for (const s of [-27.6, 26.8]) core.block(shift(f, s), d, -3.82, 1.18, 0.8, 6.32, 0x989588)
  }
  for (const s of [-27.6, 26.8]) core.block(shift(f, s), 0, -3.76, 1, 39.76, 6, 0x92908a)

  // The mapped A115 carriageways continue alongside Eichkampstraße. Fan
  // out to the actual heading there rather than extending the bridge axis.
  const rows = 12
  const approach = (i: number, d: number) => {
    const t = i / rows
    const p = pos(b, d, -0.025).lerp(pos(join, d - 39.8), t)
    const level = ground(p.x, p.z) + 0.135
    p.y += clamp(level - p.y, -0.34, 0.53) * Math.min(1, t * 3)
    return p
  }
  for (let i = 0; i < rows; i++) {
    for (let lane = 0; lane < 3; lane++) {
      const count = lane === 2 ? 3 : 2
      const d = (j: number) => mix(edges[lane], edges[lane + 1], j / count)
      for (let j = 0; j < count; j++) {
        const p = approach(i, d(j)),
          q = approach(i + 1, d(j))
        core.quad(p, approach(i, d(j + 1)), approach(i + 1, d(j + 1)), q, asphalt)
        if (j === 0) core.bar(p, q, 0.43, 0.61, concrete)
        else if (i % 7 < 3) detail.bar(p, q, 0.148, 0.034, 0xdbd7ce)
      }
    }
    core.bar(approach(i, edges[3]), approach(i + 1, edges[3]), 0.43, 0.61, concrete)
  }
}

export function deck(site: Site, course: Path, span: Span, name: Name, ground: Ground) {
  cycleway(site, course, span, name)
  approachWalks(site, course, span, name, ground)
  trafficDeck(site, course, span, name, ground)
  if (name === 'Messedamm') avus(site, course.at(span.to + 42), ground)
}
