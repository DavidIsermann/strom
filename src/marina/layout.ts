// Adapted pier axes © OpenStreetMap contributors, ODbL 1.0. See README.
// u runs up the floating walkway towards the tower, v across the basin.
// North-west is positive v. The origin is the foot of the outer pier.
import { seeded } from '../world/path'

export const origin = { x: -866.6, z: 1488 }
export const angle = Math.PI / 6
const cos = Math.cos(angle)
export function site(u: number, v: number) {
  return { x: origin.x + cos * u - 0.5 * v, z: origin.z - 0.5 * u - cos * v }
}

export type Ground = (x: number, z: number) => number
export type Kind = 'sloop' | 'cruiser' | 'sport' | 'flybridge' | 'tjalk'
export interface Boat {
  kind: Kind
  u: number
  v: number
  length: number
  beam: number
  heading: number
  phase: number
  finish: number
  // Local z at the end nearest the transverse walkway.
  mooring: number
}

export type Pier = { u: number; foot: number; end: number }
export type Float = { u: number; v: number; width: number; depth: number }
export interface Moorings {
  name: string
  piers: Pier[]
  floats: Float[]
  boats: Boat[]
}

const key: Record<string, Kind> = { s: 'sloop', c: 'cruiser', r: 'sport', f: 'flybridge' }

/** Keep the advertised order even if a space is empty. Limit the beam by the
 * actual gap between floating fingers, with space for fenders on both sides. */
function moorings(name: string, seed: number) {
  const rand = seeded(seed)
  const group: Moorings = { name, piers: [], floats: [], boats: [] }
  function pontoon(u: number, v: number, width: number, depth: number) {
    group.floats.push({ u, v, width, depth })
  }
  function pier(u: number, foot: number, end: number) {
    group.piers.push({ u, foot, end })
    pontoon(u, (foot + end) / 2, 1.9, end - foot)
  }
  function slips(u: number, side: number, start: number, pitch: number, reach: number, order: string) {
    const finger = reach * 0.85
    for (let i = 0; i <= order.length; i++) {
      const v = start + pitch * i
      pontoon(u + side * (0.95 + finger / 2), v, finger, 0.56)
      if (i === order.length || order[i] === '-') continue
      const kind = key[order[i]]
      const length =
        reach * ((kind === 'sport' ? 0.62 : kind === 'cruiser' ? 0.81 : 0.91) + rand() * 0.085)
      const beam = Math.min(pitch - 1.42, length * ((kind === 'sloop' ? 0.288 : 0.316) + rand() * 0.036))
      const direction = rand() < 0.31 ? -1 : 1
      const gap = 1.85 + rand() * 0.32
      group.boats.push({
        kind,
        u: u + side * (gap + length / 2),
        v: v + pitch / 2 + (rand() - 0.5) * 0.24,
        length,
        beam,
        heading: side * direction,
        phase: rand() * Math.PI * 2,
        finish: Math.floor(rand() * 100),
        mooring: -direction * (length / 2 + gap - 0.78),
      })
    }
  }
  return { group, pier, pontoon, slips }
}

export function harbour() {
  // The simulator rounds the headland over the second real pier (u=48).
  // Keep the windows of open water on either side of the road independent.
  const west = moorings('Hafeneinfahrt', 904)
  west.pontoon(7, 6.6, 46, 1.8)
  west.pier(0, 7.5, 43)
  west.pier(25, 7.5, 42)
  west.slips(0, -1, 8, 6.6, 14.4, 'fsc-s')
  west.slips(0, 1, 8, 6.6, 10.4, 'crcsf')
  west.slips(25, -1, 8, 6.6, 10.1, 'sc-rc')
  west.slips(25, 1, 8, 6.6, 10.6, 'csf-s')

  const office = moorings('Hafenmeisterei', 418)
  office.pontoon(117.775, 10, 46.55, 2)
  office.pier(96, 11, 49)
  office.pontoon(86.55, 29, 17, 17.4)
  office.slips(96, -1, 39, 7.2, 12, 'c')
  office.slips(96, 1, 13, 6.8, 14.7, 'fscrs')
  office.pier(142, 7.5, 41)
  office.slips(142, -1, 12, 6.8, 15.2, 'csfc')
  office.slips(142, 1, 8, 6.1, 11.3, 'rc-fs')

  const east = moorings('Rheinturm', 508)
  east.pontoon(193, 6.6, 104, 1.8)
  east.pier(176, 7.5, 37)
  east.slips(176, -1, 8, 5.45, 10, 'rcsrc')
  east.slips(176, 1, 8, 5.45, 9.3, 'cr-rs')
  east.pier(206, 7.5, 40)
  east.slips(206, -1, 8, 5.6, 9.8, 'src-c')
  east.pier(235, 7.5, 37)
  east.slips(235, 1, 8, 5.4, 8.2, 'rc-r')
  east.pontoon(220.5, 26, 27.1, 8.5)
  east.group.boats.push({
    kind: 'tjalk',
    u: 220.5,
    v: 35.2,
    length: 25.4,
    beam: 5.7,
    heading: -1,
    phase: 2,
    finish: 11,
    mooring: 13.8,
  })
  return [west.group, office.group, east.group]
}

/** The fallback has no Handelshafen. Test the occupied rectangles, including
 * their interiors, so a change to the shore cannot strand half a pontoon. */
export function afloat(group: Moorings, ground: Ground) {
  function wet(u: number, v: number, w: number, d: number) {
    const nx = Math.ceil(w),
      nz = Math.ceil(d)
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const p = site(u + w * (i / nx - 0.5), v + d * (j / nz - 0.5))
        if (!(ground(p.x, p.z) < -0.65)) return false
      }
    return true
  }
  return (
    group.floats.every((f) => wet(f.u, f.v, f.width, f.depth)) &&
    group.boats.every((b) => wet(b.u, b.v, b.length + 0.9, b.beam + 0.5))
  )
}
