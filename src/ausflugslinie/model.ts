import { stone, type Builder, type P } from '../kaiserswerth/fabric'
import { ink } from './atlas'
import type { Mast, Shelter } from './sites'

const anthracite = 0x2c3234,
  sheet = 0x777f7e,
  lining = 0xaeb4b0,
  seat = 0x1d2122,
  galvanised = 0x969c99,
  yellow = 0xd9ab2c,
  board = 0xd9dbd3

/** Roof heights above the ground around the shelters, from the laser scan. */
export const eave = 2.28,
  crown = 2.45
/** Upper edge of the stop sign, also from the scan. */
export const signTop = 3.1
export const signWidth = 0.47
const arch = (z: number, depth: number) => eave + (crown - eave) * (1 - ((2 * z) / depth) ** 2)

/** Upright round post. The faces look along the road in both directions. */
export function mast(b: Builder, y: number, { x, z, ride, place, target }: Mast) {
  b.at(x, y, z, Math.atan2(Math.cos(ride), -Math.sin(ride)), () => {
    b.round(0, 0, -0.35, 2.4, 0.038, 0.038, yellow, 8)
    const plates = [
      [ink(target), 2.38, 0.125],
      [ink(place), 2.515, 0.125],
      [ink('halt'), signTop - 0.45, 0.45],
    ] as const
    for (const [, h, tall] of plates) b.box(0, h, 0, signWidth + 0.012, tall, 0.044, board)
    b.box(0, 1.33, 0.02, 0.33, 0.45, 0.085, galvanised)
    for (const turn of [0, Math.PI])
      b.at(0, 0, 0, turn, () => {
        for (const [paint, h, tall] of plates) b.panel(0, h, 0.0245, signWidth, tall, paint)
      })
    b.panel(0, 1.345, 0.0645, 0.296, 0.42, ink('notice'))
    b.detail(1, () => {
      b.round(0, 0, -0.03, 0.05, 0.062, 0.05, galvanised, 8)
      for (const h of [2.5, 2.635]) b.box(0, h, 0, 0.09, 0.02, 0.04, anthracite)
    })
    b.detail(2, () => {
      for (const h of [1.39, 1.7]) b.round(0, 0, h - 0.016, h + 0.016, 0.044, 0.044, galvanised, 8)
      for (const u of [-0.19, 0.19])
        for (const h of [2.72, 3.03]) b.box(u, h, 0, 0.016, 0.016, 0.054, galvanised)
    })
  })
}

/** Local X follows the road and +Z faces it. The slab lies at height zero. */
export function shelter(b: Builder, glass: Builder, y: number, base: number, site: Shelter) {
  const { x, z, ride, side, length, depth } = site
  const angle = ride + (side > 0 ? Math.PI : 0)
  const end = length / 2 - 0.13,
    front = depth / 2 - 0.2,
    rear = 0.15 - depth / 2
  b.at(x, y, z, angle, () => {
    const under = Math.min(-0.14, base - y - 0.12)
    b.box(0, under, 0.02, length + 0.06, -under, depth + 0.1, stone(0x817e76))
    const n = 10
    for (let i = 0; i < n; i++) {
      const v = depth * (i / n - 0.5),
        w = depth * ((i + 1) / n - 0.5)
      for (const [drop, paint] of [
        [0, sheet],
        [0.032, lining],
      ]) {
        const p = (u: number, t: number): P => [u * length * 0.5, arch(t, depth) - drop, t]
        b.face(paint, p(-1, v), p(1, v), p(1, w), p(-1, w))
      }
      // Curved ribs follow the underside in the frames and close the gables.
      for (const u of [-end, 0, end])
        b.beam([u, arch(v, depth) - 0.062, v], [u, arch(w, depth) - 0.062, w], 0.064, anthracite, 0.06)
    }
    for (const s of [-1, 1])
      b.box(0, eave - 0.062, s * (depth / 2 - 0.012), length + 0.03, 0.072, 0.052, anthracite)
    for (const u of [-end, 0, end]) {
      for (const v of [front, rear]) b.box(u, 0, v, 0.082, arch(v, depth) - 0.075, 0.082, anthracite)
      b.box(u, 2.09, (front + rear) / 2, 0.055, 0.06, front - rear, anthracite)
    }
    for (const h of [0.2, 1.03, 2.09]) {
      b.box(0, h, rear, 2 * end, 0.045, 0.045, anthracite)
      for (const u of [-end, end])
        b.box(u, h, (front + rear) / 2, 0.045, 0.045, front - rear, anthracite)
    }
    // Three moulded metal seats on one carrier, as at the neighbouring stop.
    const row = rear + 0.38
    b.box(-end / 2, 0.375, row, 1.68, 0.05, 0.065, anthracite)
    for (const u of [-1, 0, 1]) {
      b.box(u * 0.55 - end / 2, 0.43, row, 0.47, 0.026, 0.4, seat)
      b.beam(
        [u * 0.55 - end / 2, 0.44, row - 0.19],
        [u * 0.55 - end / 2, 0.535, row - 0.235],
        0.47,
        seat,
        0.024,
      )
    }
    for (const u of [-0.62, 0.62]) b.box(u - end / 2, 0, row, 0.06, 0.39, 0.06, anthracite)
    b.detail(1, () => {
      for (const u of [-end / 2, end / 2]) b.box(u, 0.2, rear, 0.035, 1.9, 0.035, anthracite)
      for (const u of [-end, 0, end])
        for (const v of [front, rear]) b.box(u, 0, v, 0.15, 0.016, 0.15, galvanised)
      // The mandatory notice sits behind the glass of the free bay.
      b.box(end * 0.75, 1.13, rear + 0.055, 0.585, 0.815, 0.03, galvanised)
      b.panel(end * 0.75, 1.145, rear + 0.0715, 0.55, 0.78, ink('notice'))
    })
    b.detail(2, () => {
      for (const u of [-end, end])
        for (const h of [0.31, 0.93, 1.16, 1.98])
          for (const v of [front - 0.06, rear + 0.06]) b.box(u, h, v, 0.064, 0.055, 0.03, galvanised)
      for (const u of [-1, 0, 1])
        for (const v of [-0.12, 0.12])
          b.round(u * 0.55 - end / 2, row + v, 0.456, 0.4585, 0.014, 0.014, galvanised, 6)
      b.round(end + 0.02, rear - 0.055, 0.06, 2.24, 0.026, 0.026, anthracite, 6)
    })
  })
  glass.at(x, y, z, angle, () => {
    const pane = 0xffffff
    for (const [low, high] of [
      [0.245, 1.03],
      [1.075, 2.09],
    ]) {
      for (const s of [-1, 1]) glass.panel((s * end) / 2, low, rear, end - 0.09, high - low, pane)
      for (const u of [-end, end])
        glass.face(
          pane,
          [u, low, rear + 0.045],
          [u, low, front - 0.045],
          [u, high, front - 0.045],
          [u, high, rear + 0.045],
        )
    }
  })
}
