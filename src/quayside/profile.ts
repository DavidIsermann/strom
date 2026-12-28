import { quaySections } from './sections'
import { quayProfile } from '../terrain/quay'
import { riverEast, type Circuit } from '../world/course'
import { mix, offset, type Section, type XYZ } from '../world/path'

export function anchor(p: Section) {
  const edge = riverEast.project(p)
  const water = riverEast.at(edge.distance)
  const profile = quayProfile(p.z)
  return {
    p,
    wall: -profile.offset,
    top: profile.top - p.y,
    rail: edge.separation - 0.36,
    water,
    step: p.z >= 266 && p.z < 319,
  }
}
/** Lateral metres right of the route and height above the lower quay at a
 * station. Bilinear between the sections, exactly like the quay meshes. */
export type Frame = (station: number, right: number, height: number) => XYZ
export type Side = ReturnType<typeof anchor> & {
  /** Surveyed stairs that replace the plain flood wall of this bay. */
  site?: { kind: 'rheinort' | 'baeckerstrasse'; first: boolean; span: [number, number]; survey: Survey }
}

/** Bays opened in the flood wall, in metres from the start of the lap. */
export const openings = [
  { kind: 'rheinort', from: 360, to: 368 },
  { kind: 'baeckerstrasse', from: 512, to: 524 },
] as const

/** Continuous station lookup between the four-metre sections. */
export function survey(sides: Side[]) {
  // Sections are evenly spaced. Guess the bay, then correct by a step or two.
  const start = sides[0].p.distance
  const pitch = (sides.at(-1)!.p.distance - start) / (sides.length - 1)
  function find(station: number) {
    let i = Math.min(sides.length - 1, Math.max(1, Math.ceil((station - start) / pitch)))
    while (i > 1 && sides[i - 1].p.distance >= station) i--
    while (i < sides.length - 1 && sides[i].p.distance < station) i++
    const a = sides[i - 1],
      b = sides[i]
    return { a, b, t: (station - a.p.distance) / (b.p.distance - a.p.distance) }
  }
  const frame: Frame = (station, right, height) => {
    const { a, b, t } = find(station)
    return between(offset(a.p, right, height), offset(b.p, right, height), t)
  }
  const value = (key: 'wall' | 'top') => (station: number) => {
    const { a, b, t } = find(station)
    return mix(a[key], b[key], t)
  }
  /** Metres beyond the quay edge, at an absolute height above the river. */
  function river(station: number, out: number, y: number): XYZ {
    const { a, b, t } = find(station)
    return { ...between(offset(a.water, out), offset(b.water, out), t), y }
  }
  return { frame, river, wall: value('wall'), top: value('top') }
}
export type Survey = ReturnType<typeof survey>

export function atLevel({ p, top, wall }: Side, toCity: number, h: number, forward = 0) {
  return offset(p, wall - toCity, top + h, forward)
}
export function between(a: XYZ, b: XYZ, t: number): XYZ {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) }
}

/** Follow the route mesh in order across the lap seam. Both circuits share
 * the four-metre resampling and start at station zero on Burgplatz. */
export function stations(course: Circuit) {
  const { first, last, sections } = quaySections(course)
  const sides: Side[] = sections.map(anchor)
  const line = survey(sides)
  for (const { kind, from, to } of openings) {
    const near = sides.filter(({ p }) => p.distance > from - 2 && p.distance < to + 2)
    if (near.length < 2) continue // The long circuit has no lower quay.
    const span: [number, number] = [near[0].p.distance, near.at(-1)!.p.distance]
    for (const [j, side] of near.slice(0, -1).entries()) {
      side.step = true
      side.site = { kind, first: j === 0, span, survey: line }
    }
  }
  return { first, last, at: (i: number) => sides[i - first] }
}

/** The surveyed site of one kind, wherever the lap happens to begin. */
export function siteOf(station: (i: number) => Side, kind: (typeof openings)[number]['kind']) {
  for (let i = 0; ; i++) {
    const { site } = station(i)
    if (site?.kind === kind) return site
  }
}
