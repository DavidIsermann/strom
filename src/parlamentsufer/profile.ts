import type { Circuit } from '../world/course'
import { clamp, mix, offset, type Section, type XYZ } from '../world/path'

export type Ground = (x: number, z: number) => number

/** Metres from the start of the lap, identical on city and north. The bank
 * emerges from the terrain below the Rheinkniebrücke and sinks back into it
 * well before the first furniture of am-strom at 1,477 m. */
export const reach = { from: 948, to: 1470, ease: 12 }
export const spacing = 2
/** Slope of the stone toe, and its buried end below the water plane at y=0. */
const batter = 0.9
export const footing = -0.9
const step = 0.25

const smooth = (t: number) => {
  const k = clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}

const around = (list: number[], i: number, radius: number) =>
  list.slice(Math.max(0, i - radius), i + radius + 1)

function average(values: number[], radius: number) {
  return values.map((_, i) => {
    const near = around(values, i, radius)
    return near.reduce((a, b) => a + b, 0) / near.length
  })
}

/** Widen peaks first, then average. The result never falls below the input. */
function relax(values: number[], radius: number) {
  return average(
    values.map((_, i) => Math.max(...around(values, i, radius))),
    radius,
  )
}

/** Smallest concave line above all points (offset, height), sorted by offset. */
function envelope(points: [number, number][]) {
  const hull: [number, number][] = []
  for (const p of points) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2],
        b = hull[hull.length - 1]
      if ((b[1] - a[1]) * (p[0] - a[0]) > (p[1] - a[1]) * (b[0] - a[0])) break
      hull.pop()
    }
    hull.push(p)
  }
  return hull
}

export function interpolate(line: readonly (readonly [number, number])[], at: number) {
  if (at <= line[0][0]) return line[0][1]
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    if (at <= b[0]) return mix(a[1], b[1], (at - a[0]) / (b[0] - a[0] || 1))
  }
  return line[line.length - 1][1]
}

export interface Bank {
  p: Section
  /** 0 at both ends, where every part is below the terrain. */
  strength: number
  /** Lateral offset and height. Lawn from the road down to the river walk. */
  lawn: [number, number][]
  /** Finished level of the river walk and the waterside edge of its coping. */
  level: number
  edge: number
  /** Pitched stone from the foot of the wall, then rubble to below the water. */
  pitch: [number, number][]
  rubble: [number, number][]
}

export const lawnColumns = 8
export const pitchColumns = 3
export const rubbleColumns = 6
/** River walk including its coping, measured landwards from the wall face. */
export const walkWidth = 2.35

export const on = (p: Section, right: number, y: number): XYZ => ({ ...offset(p, right), y })

/**
 * Cross-sections follow the supplied sampler. DGM1 has a trough between the
 * graded cycle path and the crest of the real promenade. The fallback runs
 * flat to a plain slope. Both end up on or above the ground, so no terrain
 * triangle has to be edited or can show through.
 */
export function banks(course: Circuit, ground: Ground): Bank[] {
  if (!course.downtownRhine) return []
  const at = (p: Section, right: number) => {
    const q = offset(p, right)
    return ground(q.x, q.z)
  }
  const sections: Section[] = []
  let shore = 0
  for (let s = reach.from; s <= reach.to; s += spacing) {
    const p = course.at(s, 4.4)
    // The harbour mouth has dry land out to the horizon on the fallback.
    let wet = false
    for (let d = 9; d < 29 && !wet; d += 0.5)
      wet = at(p, d) < -0.2 && at(p, d + 1) < -0.2 && at(p, d + 2) < -0.2
    sections.push(p)
    if (wet) shore = sections.length
    // Carry on past a short spur such as the head of the harbour footbridge.
    else if (sections.length - shore > 5) break
  }
  sections.length = shore
  if (sections.length < 40) return []

  // Outside the wider quay paving up to 1,040 m, then close to the path.
  const inner = sections.map(({ distance }) => mix(6.75, 5, smooth((distance - 1040) / 10)))
  // Level of the old crest. Fill the trough behind it, and nothing higher.
  const crest = relax(
    sections.map((p, i) => {
      let top = -Infinity
      for (let d = inner[i] + 3.3; d <= 21; d += step) top = Math.max(top, at(p, d))
      return top
    }),
    3,
  )
  const edge = average(
    sections.map((p, i) => {
      // Room for the slope down from the quay, or just for the walk itself.
      const least = inner[i] + mix(3.7, 5.6, (inner[i] - 5) / 1.75)
      let d = 21
      while (d > least && at(p, d) < crest[i] - 0.3) d -= step
      return d
    }),
    3,
  )
  // The simplified slope has no trace of the lawn behind the Bilker crane.
  // Reserve the width measured on DGM1 and taper back to the original
  // profile. The 5.6 m foundation must stay entirely clear of the lower walk.
  const extension = sections.map(({ distance }, i) => {
    const blend = smooth((72 - Math.abs(distance - 1302.8)) / 33)
    const shift = Math.max(0, 13.12 - edge[i]) * blend
    edge[i] += shift
    return shift
  })
  // On a plain slope the walk starts landwards of its highest sample so far.
  const level = relax(
    sections.map((p, i) => {
      // Let the extended promenade step down the slope. Keeping it at crest
      // level would hide the nearest part of the river from bicycle height.
      const eased = smooth(extension[i] / 2)
      const shoulder = mix(0.4, 0.12, eased)
      let top = crest[i] - extension[i] * 0.28
      for (let d = edge[i] - walkWidth - shoulder; d <= edge[i]; d += step) top = Math.max(top, at(p, d))
      return top
    }),
    2,
  )

  // Highest required line on the water side, up to the first open water.
  // Moles across the harbour mouth are not our bank.
  const cover = sections.map((p, i) => {
    const points: [number, number][] = []
    for (let d = edge[i]; d < 31; d += step) {
      const y = at(p, d)
      if (y < -0.7) break
      points.push([d, y + 0.12])
    }
    return points
  })
  const foot = cover.map((points, i) => Math.max(level[i] - 1.25, ...points.map(([, y]) => y)))
  const toe = relax(
    cover.map((points, i) =>
      Math.max(
        edge[i] + (foot[i] - footing) / batter,
        ...points.map(([d, y]) => d + (y - footing) / batter),
      ),
    ),
    2,
  )

  // Fixed columns along the river. Only their heights still need smoothing.
  const result = sections.map((p, i): Bank => {
    const near = inner[i] + 0.35,
      far = edge[i] - walkWidth
    const lawn: [number, number][] = []
    for (let j = 0; j < lawnColumns; j++) {
      const d = mix(near, far, j / (lawnColumns - 1))
      let y = level[i]
      for (let k = d - 0.25; k < far; k += step) y = Math.max(y, at(p, k))
      lawn.push([d, y + 0.05])
    }
    const line = envelope([
      [edge[i], foot[i]],
      ...cover[i].filter(([d]) => d > edge[i] && d < toe[i]),
      [toe[i], footing],
    ])
    const border = mix(edge[i], toe[i], 0.3)
    const columns = (a: number, b: number, n: number) =>
      Array.from({ length: n }, (_, j): [number, number] => {
        const d = mix(a, b, j / (n - 1))
        return [d, interpolate(line, d)]
      })
    return {
      p,
      strength: 1,
      lawn,
      level: level[i] + 0.06,
      edge: edge[i],
      pitch: columns(edge[i], border, pitchColumns),
      rubble: columns(border, toe[i], rubbleColumns),
    }
  })
  for (const part of ['lawn', 'pitch', 'rubble'] as const)
    for (let j = 0; j < result[0][part].length; j++) {
      if (part === 'rubble' && j === rubbleColumns - 1) continue
      const heights = relax(
        result.map((b) => b[part][j][1]),
        2,
      )
      result.forEach((b, i) => (b[part][j][1] = heights[i]))
    }

  // Raise the two columns next to any remaining bump, including between sections.
  function settle(a: Bank, b: Bank, t: number) {
    const s = mix(a.p.distance, b.p.distance, t)
    const p = course.at(s, 4.4)
    for (const part of ['lawn', 'pitch', 'rubble'] as const) {
      const row = a[part].map(([d, y], j): [number, number] => [
        mix(d, b[part][j][0], t),
        mix(y, b[part][j][1], t),
      ])
      for (let j = 1; j < row.length; j++) {
        let missing = 0
        const n = Math.ceil((row[j][0] - row[j - 1][0]) / 0.2)
        for (let k = 0; k <= n; k++) {
          const d = mix(row[j - 1][0], row[j][0], k / n)
          const y = at(p, d)
          if (y > -0.05) missing = Math.max(missing, y + 0.045 - mix(row[j - 1][1], row[j][1], k / n))
        }
        if (missing > 0)
          for (const bank of [a, b]) for (const k of [j - 1, j]) bank[part][k][1] += missing
      }
    }
  }
  for (let pass = 0; pass < 2; pass++)
    for (let i = 1; i < result.length; i++)
      for (const t of [0, 0.25, 0.5, 0.75, 1]) settle(result[i - 1], result[i], t)

  const start = result[0].p.distance,
    end = result[result.length - 1].p.distance
  for (const b of result) {
    const last = b.pitch[pitchColumns - 1]
    last[1] = b.rubble[0][1] = Math.max(last[1], b.rubble[0][1])
    b.level = Math.max(b.level, b.pitch[0][1] + 0.1)
    b.lawn[lawnColumns - 1][1] = b.level - 0.01
    const s = b.p.distance
    b.strength = smooth((s - start) / reach.ease) * smooth((end - s) / reach.ease)
  }
  return result
}

/** Lower a finished point into the terrain towards the two ends of the bank. */
export function sink(ground: Ground, bank: Bank, right: number, y: number): XYZ {
  if (bank.strength === 1) return on(bank.p, right, y)
  let low = Infinity
  for (const d of [-1, 0, 1]) {
    const q = offset(bank.p, right + d)
    low = Math.min(low, ground(q.x, q.z))
  }
  return on(bank.p, right, mix(Math.min(y, low - 0.3), y, bank.strength))
}
