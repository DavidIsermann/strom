import * as THREE from 'three'
import { seat } from '../promenade-people/rig'
import type { StreetObjects, Surface } from '../world/geometry'
import { mix, offset, seeded, tangent } from '../world/path'
import type { Walker } from '../world/quay'
import { baeckertreppe } from './baeckertreppe'
import { atLevel, between, type Side } from './profile'
import { bastion } from './rheinort'

const count = 20,
  apron = -3.72
function step({ p, top, wall }: Side, k: number, h: number) {
  // The two top steps absorb the variation in upper promenade height.
  const height = h <= 18 ? (h * seat) / 3 : mix(6 * seat, top + 0.018, (h - 18) / 2)
  return offset(p, mix(apron, wall - 0.4, k / count), height)
}

/** Seating bays alternate with ordinary through flights. Each bay replaces two
 * groups of three risers, so both seat and footrest are full-depth landings. */
export function staircase(
  a: Side,
  b: Side,
  index: number,
  masonry: Surface,
  cap: Surface,
  mosaic: Surface,
  rails: StreetObjects,
  people: Walker[],
) {
  if (a.site) {
    // One call builds the whole monument into the shared masonry meshes.
    if (a.site.first) (a.site.kind === 'rheinort' ? bastion : baeckertreppe)(a.site, masonry, cap)
    return
  }
  const bay = index + 6
  const row = [-1, 9, -1, 3, -1, 12, -1, 3, -1, 9, -1, 6, -1, -1][bay]
  const span = b.p.distance - a.p.distance
  for (let k = 0; k < count;) {
    const n = row >= 0 && (k === row || k === row - 3) ? 3 : 1
    const h = k + n,
      depth = 0.33 * n,
      rise = (seat * n) / 3
    const left = step(a, k, h),
      right = step(b, k, h)
    const lipA = between(left, step(a, k, k), 0.026 / rise)
    const lipB = between(right, step(b, k, k), 0.026 / rise)
    masonry.vertical(step(a, k, k), lipA, lipB, step(b, k, k), a.p.distance, b.p.distance, 0.68)
    masonry.quad(left, step(a, h, h), step(b, h, h), right, k * 0.33, a.p.distance, depth, span, 1.08)
    // A slim, worn stone nose catches the sun on each tread.
    cap.quad(lipA, left, right, lipB, 0, a.p.distance, 0.026, span, 1.25)
    for (const s of [a, b]) {
      if (n === 3)
        for (let j = k; j < h - 1; j++) {
          masonry.quad(
            step(s, j, j + 1),
            step(s, j, h),
            step(s, j + 1, h),
            step(s, j + 1, j + 1),
            0,
            j,
            0.15,
            0.33,
            0.79,
          )
        }
    }
    if (n === 3 && k === row) {
      const { dx, dz } = tangent(left, right)
      for (const t of bay === 5 ? [0.25, 0.5, 0.75] : bay === 11 ? [0.58] : [0.36, 0.61]) {
        const edge = between(left, right, t)
        // Hip slightly behind the lip. The rig's shoe reaches 0.8 m forward.
        people.push({
          x: edge.x + dz * 0.135,
          y: edge.y - seat,
          z: edge.z - dx * 0.135,
          action: 'sit',
          heading: Math.atan2(dz, -dx),
        })
      }
    }
    k = h
  }
  if (bay === 0 || bay === 13) {
    const s = bay === 0 ? a : b
    const flank = (t: number, h: number, w: number) => offset(s.p, mix(apron, s.wall - 0.4, t), h, w)
    const head = (t: number, w: number) => flank(t, 0.8 + s.top * t, w)
    const width = -s.wall + 0.4 + apron
    for (const dir of [-1, 1]) {
      const w = dir * 0.125
      mosaic.quad(flank(0, 0, w), flank(1, 0, w), head(1, w), head(0, w), 0, 0, width, 4)
      cap.quad(head(0, w), head(1, w), flank(1, s.top + 0.86, w), flank(0, 0.86, w), 0, 0, width, 0.06)
    }
    cap.quad(
      flank(0, 0.86, -0.125),
      flank(1, s.top + 0.86, -0.125),
      flank(1, s.top + 0.86, 0.125),
      flank(0, 0.86, 0.125),
      0,
      0,
      width,
      0.25,
    )
    cap.quad(
      flank(0, 0, -0.125),
      flank(0, 0, 0.125),
      flank(0, 0.86, 0.125),
      flank(0, 0.86, -0.125),
      0,
      0,
      0.25,
      0.86,
    )
    for (const t of [0, 0.5, 1]) rails.beam(head(t, 0), flank(t, s.top * t + 1.04, 0), 0.026, 0x697074)
    rails.beam(flank(0, 1.04, 0), flank(1, s.top + 1.04, 0), 0.04, 0x546064)
  }
}

/** A small procedural ceramic pattern on the stair cheeks and adjacent wall.
 * Jittered corners and a wave of colour keep the tesserae legible at riding speed. */
export function ceramic() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const c = tile.getContext('2d')!
  const rng = seeded(71)
  c.fillStyle = '#c2b9a2'
  c.fillRect(0, 0, 512, 512)
  const warm = ['#b94b29', '#df652f', '#9f3340', '#efa337', '#f1ce7b', '#f2dcba']
  const cool = ['#176c83', '#305990', '#9fb267', '#3d9296', '#f5ede1', '#739440', '#a3c4c6']
  const line = () => Array.from({ length: 69 }, (_, i) => [(i + rng() * 0.52 - 1) * 7.8, rng() * 5])
  let upper = line()
  for (let j = 0; j < 68; j++) {
    const lower = line()
    const y = (j - 1) * 7.8
    for (let i = 0; i < 68; i++) {
      const palette = rng() < 0.8 - j * 0.011 + 0.23 * Math.sin(i * 0.19 + j * 0.077) ? warm : cool
      c.fillStyle = palette[Math.floor(rng() * palette.length)]
      c.beginPath()
      c.moveTo(upper[i][0] + 0.5, upper[i][1] + y + 0.5)
      c.lineTo(upper[i + 1][0], upper[i + 1][1] + y + 0.5)
      c.lineTo(lower[i + 1][0], lower[i + 1][1] + y + 7.8)
      c.lineTo(lower[i][0] + 0.5, lower[i][1] + y + 7.8)
      c.fill()
    }
    upper = lower
  }
  const map = new THREE.CanvasTexture(tile)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.62 })
}

export function riverWall(a: Side, b: Side, mosaic: Surface) {
  mosaic.quad(
    atLevel(a, 0, -a.top),
    atLevel(b, 0, -b.top),
    atLevel(b, 0, 0),
    atLevel(a, 0, 0),
    a.p.distance,
    0,
    b.p.distance - a.p.distance,
    4,
  )
}
