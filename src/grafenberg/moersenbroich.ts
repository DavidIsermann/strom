import type { Mesh } from 'three'
import type { Surface } from '../world/geometry'
import { clamp, mix, offset, type Section, type XYZ } from '../world/path'
import type { surfaceAt } from '../grafenberg-course'

// Geobasis NRW DOP 346/5680 and 346/5679. The mapped turns are much
// tighter than the riding line. Transfer the islands to the tyre seams,
// retaining the gap for the tramway at the end of Heinrichstraße.
const half = 0.95
type Edge = { r: number; outer: number; edge: XYZ }
type Run = { from: number; to: number; kind: ReturnType<typeof surfaceAt> }

function reach(s: number, sign: number, run: Run) {
  // At the building site the footway continues past the change of
  // material on the cycle path and the bus stop on the left.
  if (s >= 21817 && s <= 21908) return Math.min(s - 21817.5, 21908 - s) * 1.1
  if (run.kind !== 'paving') return 0
  const gap = Math.min(s - run.from, run.to - s)
  if (s < 21780) return sign > 0 ? (run.to - s) * 1.6 : Math.min(gap * 1.6, 0.65)
  if (s < 21810) return Math.min(gap, sign < 0 ? 0.95 : 2.3)
  if (s < 21970) return Math.min(gap * 0.85, sign < 0 ? 1.1 : 3.8)
  if (s < 22000) return Math.min(gap * 3.5, 2.55)
  // Rejoin the ordinary path before the start of the next lap.
  return Math.min((s - run.from) * 0.85, sign < 0 ? 1.2 + Math.max(0, s - 22026) * 0.4 : 3.8)
}

// Subdivide each original half-panel in place. The outer edge and the
// break in crossfall stay on the original chords, even at a tyre seam.
export function moersenbroich(
  a: Section,
  b: Section,
  u: Edge,
  v: Edge,
  first: Run,
  last: Run,
  road: Surface,
  stones: Surface,
) {
  const sign = Math.sign(u.r)
  // The first short paved link bends out of the street onto the right
  // footway. Join the lowered kerb before the tyre reaches the paving.
  const entry = (run: Run) => sign > 0 && run.to < 21776
  function between(p: XYZ, q: XYZ, f: number) {
    return { x: mix(p.x, q.x, f), y: mix(p.y, q.y, f), z: mix(p.z, q.z, f) }
  }
  function row(s: number, run: Run, atLip = false) {
    const f = (s - a.distance) / (b.distance - a.distance)
    const at = (p: XYZ, q: XYZ) => between(p, q, f)
    const lane = sign * mix(u.r, v.r, f)
    const outer = sign * mix(u.outer, v.outer, f)
    const width = atLip ? lane : clamp(half + reach(s, sign, run), half, outer)
    const cut = entry(run) ? mix(half, lane, clamp((run.to - s) / 1.7, 0, 1)) : Math.min(width, lane)
    const rim = entry(run) ? outer : Math.max(width, lane)
    const tyre = at(offset(a, sign * half), offset(b, sign * half))
    const edge = at(u.edge, v.edge)
    const lip = at(offset(a, u.r), offset(b, v.r))
    const inner = between(tyre, lip, (cut - half) / (lane - half))
    const shoulder = between(lip, edge, (rim - lane) / (outer - lane))
    return {
      s,
      gap: width - lane,
      points: [at(a, b), tyre, inner, lip, shoulder, edge],
      widths: [0, half, cut, lane, rim, outer],
    }
  }
  function draw(start: ReturnType<typeof row>, end: ReturnType<typeof row>, run: Run) {
    const strip = entry(run)
      ? [road, road, stones, stones, road]
      : [run.kind === 'paving' ? stones : road, stones, road, stones, road]
    for (let j = 0; j < strip.length; j++) {
      const w = (start.widths[j + 1] - start.widths[j] + end.widths[j + 1] - end.widths[j]) / 2
      if (w < 1e-6) continue
      strip[j].quad(
        start.points[j],
        start.points[j + 1],
        end.points[j + 1],
        end.points[j],
        sign * start.widths[j],
        start.s,
        sign * w,
        end.s - start.s,
      )
    }
  }
  const cuts = [a.distance, b.distance]
  if (first !== last) cuts.push(first.to)
  // The short refuge between the last two crossings needs both corners
  // even when a 1.75 m panel spans nearly the whole taper.
  for (const s of [21992.85, 21995.2]) if (s > a.distance && s < b.distance) cuts.push(s)
  cuts.sort((p, q) => p - q)
  for (let i = 1; i < cuts.length; i++) {
    const run = cuts[i - 1] < first.to ? first : last
    const start = row(cuts[i - 1], run),
      end = row(cuts[i], run)
    // Split where the paving crosses the break in slope. Otherwise one
    // panel can leave two detached triangles on opposite sides of it.
    if (start.gap * end.gap < 0) {
      const middle = row(mix(start.s, end.s, start.gap / (start.gap - end.gap)), run, true)
      draw(start, middle, run)
      draw(middle, end, run)
    } else draw(start, end, run)
  }
}

// Colour only the two centre quads in the existing batches. The DOP
// shows muted red paving and a similarly coloured strip at the bus
// stop. The asphalt across traffic lanes stays grey.
export function cycleColour(mesh: Mesh | undefined, kind: 'paving' | 'asphalt') {
  if (!mesh) return
  const repeat = kind === 'paving' ? 3 : 4
  const { uv, color } = mesh.geometry.attributes
  for (let i = 0; i < uv.count; i += 4) {
    if (
      uv.getY(i) * repeat < 21774 ||
      uv.getX(i) !== 0 ||
      Math.abs(uv.getX(i + 1) * repeat) > half + 1e-5
    )
      continue
    for (let j = i; j < i + 4; j++) {
      const s = uv.getY(j) * repeat
      if (kind === 'paving') {
        const f = clamp((22034 - s) / 9, 0, 1)
        color.setXYZ(j, 1 + 0.38 * f, 1 - 0.31 * f, 1 - 0.37 * f)
      } else {
        const f = clamp(Math.min(s - 21858, 21908 - s) / 4, 0, 1)
        color.setXYZ(j, 1.32 + 2.07 * f, 1.32 + 0.06 * f, 1.32 - 0.12 * f)
      }
    }
  }
}

// OSM 1976865604/06, 12759616037/38, 1911373919/18/11. Leave the
// projected rail heads free. Only the carriageways have dashed edges.
export function cycleDashes(paint: Surface, at: (s: number) => Section) {
  for (const [from, to] of [
    [21779.6, 21787],
    [21802.4, 21817.4],
    [21908, 21914.4],
    [21917.3, 21924.5],
    [21929.3, 21938.9],
    [21961.9, 21966.4],
    [21980, 21992],
  ]) {
    const n = Math.round((to - from) / 1.05)
    const step = (to - from) / (2 * n - 1)
    for (let i = 0; i < n; i++) {
      const start = from + 2 * i * step
      for (const r of [-half, half]) paint.strip(at(start), at(start + step), r - 0.09, r + 0.09, 0.009)
    }
  }
}
