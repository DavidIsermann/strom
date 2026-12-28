import { Path, mix, type Section } from '../world/path'
import { handrail, lens, pos, shift, sides, type Ground, type Site } from './model'
import survey from './survey.json'

const paving = 0xbcb9ac,
  iron = 0x456668,
  wall = 0xaba699

// Two flights and a landing. Steps and handrails follow the surveyed stair lines.
function flights(
  site: Site,
  points: number[][],
  from: number,
  to: number,
  width: number,
  first: number,
) {
  const { core, detail } = site
  const flights = [first, 0, 16]
  const landing = mix(from, to, first / (first + 16))
  const path = new Path(
    points.map(([x, z], i) => ({ x, z, y: [from, landing, landing, to][i] })),
    false,
  )
  for (let i = 0; i < 3; i++) {
    const run = flights[i] || 1
    const at = (t: number) => path.at(mix(path.distances[i], path.distances[i + 1], t), 0.45)
    const a = at(0),
      b = at(1)
    core.box(a, b, 0, -0.224, width, 0.282, 0x989588, true)
    for (let n = 0; n < run; n++) {
      const p = at(n / run),
        q = at((n + 1) / run)
      p.y = q.y
      detail.box(p, q, 0, -0.116, width, 0.226, paving, true)
      detail.block(p, 0, 0.002, 0.048, width, 0.022, 0xebe4d6)
    }
    for (const k of sides) {
      const d = (width / 2 - 0.078) * k
      core.box(a, b, d, 0.15, 0.13, 0.53, iron, true)
      handrail(detail, pos(a, d, 1.055), pos(b, d, 1.055), iron)
      for (let j = 0; j <= 4; j++) detail.block(at(j / 4), d, 0.65, 0.062, 0.059, 0.81, iron)
    }
  }
}

export function stairs(site: Site) {
  const { core } = site
  const [, [x, z], end, base] = survey.stairs
  const y = site.center.y - 0.014
  const start = { ...site.center, x, z, y }
  const link = { ...site.center, x: end[0], z: end[1], y }
  core.bar(pos(start, 0, -0.12), pos(link, 0, -0.12), 3.91, 0.24, 0xa6a49b)
  flights(site, [end, base, ...survey.bottom], y, 19.09, 3.8, 15)
}

function fence(site: Site, a: Section, b: Section, width: number) {
  for (const k of sides) {
    const d = k * width
    site.core.box(a, b, d, 0.15, 0.16, 0.34, iron)
    for (const h of [0.65, 1.25]) site.detail.bar(pos(a, d, h), pos(b, d, h), 0.063, 0.068, iron)
    site.detail.block(a, d, 0.71, 0.086, 0.084, 1.12, iron)
    for (let j = 1; j < 6; j++) {
      const p = pos(a, d, 0.715).lerp(pos(b, d, 0.715), j / 6)
      site.fine.block({ ...a, x: p.x, y: p.y, z: p.z }, 0, 0, 0.029, 0.03, 0.976, iron)
    }
  }
}

// The riding line is rounded here. Carry the tunnel through the full offset
// to the southern parapet and return the wings to the skew deck ends.
function portal(site: Site, mouth: Section) {
  const { core, detail, center } = site
  for (const k of sides) {
    const start = pos(mouth, 3.28 * k, -0.85)
    const end = pos(center, 1.31, -4.46, -16.9 * k)
    const crown = center.y - 0.39
    const middle = (p: typeof start) => p.clone().setY((p.y + crown) / 2)
    core.bar(middle(start), middle(end), 0.49, 4.12, wall)
    detail.bar(start.setY(crown - 0.24), end.setY(crown - 0.24), 0.59, 0.21, 0xcac7be)
    core.block(mouth, 3.19 * k, 1.44, 0.56, 0.62, 3.95, 0x989588)
  }
  core.block(mouth, 0, 3.19, 0.69, 7.24, 0.51, 0xcac7be)
  detail.block(shift(mouth, 0.36), 0, 3.29, 0.071, 7.04, 0.085, 0x396f7b)
}

export function passage(site: Site, ground: Ground) {
  const { core, detail } = site
  const points = survey.passage.slice(1, -1).map(([x, z], i) => ({
    x,
    z,
    y: i < 2 ? ground(x, z) + 0.07 : i === 2 ? 23.41 : i === 3 ? 23.86 : 24.12,
  }))
  const path = new Path(points, false)
  for (let i = 0; i < points.length - 1; i++) {
    const tunnel = i === 2 || i === 3
    const n = Math.ceil((path.distances[i + 1] - path.distances[i]) / 2.3)
    const at = (j: number) => path.at(mix(path.distances[i], path.distances[i + 1], j / n), 2)
    for (let j = 0; j < n; j++) {
      const a = at(j),
        b = at(j + 1)
      core.box(a, b, 0, -0.232, 6.42, 0.46, 0x828480)
      detail.box(a, b, 0, -0.008, 5.93, 0.041, paving)
      detail.box(a, b, -2.36, 0.017, 0.23, 0.012, 0xe5ddd1)
      if (tunnel) {
        for (const k of sides) {
          core.box(a, b, k * 3.1, 1.62, 0.38, 3.48, wall)
          detail.box(a, b, k * 2.9, 0.663, 0.073, 1.32, 0x8b6555)
          detail.box(a, b, k * 2.89, 2.52, 0.05, 0.22, 0x396f7b)
        }
        core.box(a, b, 0, 3.166, 6.15, 0.269, 0x92908a)
        if (j % 3 === 0) lens(site, a, 0, 2.98, 0.49, 1.27)
      } else if (i >= 4) fence(site, a, b, 3.05)
    }
    if (i === 3) portal(site, at(n))
    if (i === 6 || i === 8) {
      const p = at(0)
      core.block(p, 0, -2.84, 0.77, 2.54, 5.42, 0xaba699)
    }
  }
  flights(site, survey.westSteps, 24.12, 19.49, 3.39, 17)
  const offset = survey.westSteps.map(([x, z]) => [x - 2.02, z + 3.46])
  flights(site, offset, 24.12, 19.49, 3.39, 17)
}
