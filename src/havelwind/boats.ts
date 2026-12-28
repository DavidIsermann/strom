import { DynamicDrawUsage, type BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glass, rubber, sides, spar, steel, teak, white } from '../marina/geometry'
import { buoy, ensign, glazing, pilotHouse, rail } from '../riverlife/fittings'
import { Builder, outline, rounded, type Plan, type Vec } from '../riverlife/geometry'
import { shell } from './harbours'
import type { Kind } from './navigation'

export const salonPlan: Plan = [
  [-17, 1.71, 0.12],
  [-16.67, 2.38, 0.1],
  [-15.72, 2.92, 0.025],
  [-13.8, 3.06, 0],
  [9.3, 3.06, 0],
  [13, 2.96, 0.07],
  [15.4, 2.41, 0.2],
  [16.65, 1.41, 0.29],
  [17, 0.18, 0.33],
]

function passenger(b: Builder, x: number, y: number, z: number, shirt: number) {
  const skin = x * z > 0 ? 0xc68a62 : 0xe6b28b
  b.beam([x, y + 0.41, z], [x, y + 0.89, z + 0.05], 0.216, shirt, 6)
  b.beam([x, y + 0.91, z + 0.06], [x, y + 1.19, z + 0.08], 0.145, skin, 6)
  b.beam([x, y + 1.1, z + 0.08], [x, y + 1.24, z + 0.05], 0.159, z > 2 ? 0x885b45 : 0x493834, 6)
  for (const s of sides) {
    const knee: Vec = [x + s * 0.1, y + 0.46, z + 0.41]
    b.beam([x + s * 0.1, y + 0.46, z], knee, 0.103, 0x354459)
    b.beam(knee, [x + s * 0.12, y + 0.09, z + 0.43], 0.086, 0x354459)
    b.beam([x + s * 0.18, y + 0.8, z + 0.04], [x + s * 0.15, y + 0.52, z + 0.36], 0.077, skin)
  }
}

/** Low single salon, panoramic foredeck, canvas canopy and an open sun deck. */
function salon(b: Builder, fine: Builder, trim: number) {
  b.band(salonPlan, -0.6, 0.25, 0.78, 0.96, trim, 0, 0.1, -0.38, -0.16)
  b.band(salonPlan, 0.25, 0.99, 0.96, 1, white, 0.1, 1, -0.16)
  b.band(salonPlan, 0.99, 1.14, 1.032, 1.032, rubber, 1, 1)
  b.band(salonPlan, 1.14, 1.45, 1, 0.99, white, 1, 1)
  b.deck(salonPlan, 1.45, teak, 0.99, 1)
  const cabin = rounded(-15.68, 14.48, 2.84, 1.88)
  b.band(cabin, 1.36, 1.89, 1, 1, white)
  glazing(b, cabin, 1.89, 3.46, 0.11, 1.48, 0.83)
  const upper = rounded(-15.97, 15.34, 3, 2.03)
  b.deck(upper, 3.46, 0x8e9b9e, 1, 0, true)
  b.band(upper, 3.46, 3.56, 1, 1, trim)
  b.band(upper, 3.56, 3.98, 1, 1, white)
  b.deck(upper, 3.98, 0xb5ab96)
  b.band(upper, 3.98, 4.35, 1, 1, white)
  b.band(upper, 4.35, 4.43, 1, 1, trim)
  const rim = outline(upper, 4.43, 0.973)
  rail(fine, [...rim, rim[0]], 0.61)
  pilotHouse(b, 9.12, 3.98, 1.93, trim)
  ensign(fine, -15.1, 4.35)
  // Two-piece, slightly pitched awning. Seats remain in the open at the stern.
  for (const s of sides) {
    b.quad([0, 6.51, -7.2], [0, 6.51, 6.2], [s * 2.7, 6.22, 6.2], [s * 2.7, 6.22, -7.2], 0xe8e5d7)
    b.box(s * 2.67, 6.13, -0.5, 0.082, 0.19, 13.43, trim)
    for (const z of [-7, -2.7, 1.6, 6]) spar(b, [s * 2.52, 4, z], [s * 2.52, 6.25, z], 0.069, steel)
    for (const z of [-12.1, -9.6, -6.7, -3.96, -1.23, 1.5, 4.23]) {
      for (const x of [1.01, 2.03]) {
        fine.box(s * x, 4.39, z, 0.71, 0.12, 0.58, trim)
        fine.box(s * x, 4.66, z - 0.27, 0.71, 0.51, 0.093, trim)
        fine.box(s * x, 4.16, z, 0.12, 0.4, 0.12, white)
      }
      fine.box(s * 1.52, 4.68, z + 0.78, 1.35, 0.067, 0.5, white)
      if (z > 1 || s * z > 7 || z === -3.96)
        passenger(fine, s * 2.03, 3.98, z, z > 1 ? 0x8d3f32 : 0x456682)
    }
    for (const z of [-10.5, 4.4, 10.5]) {
      buoy(fine, s * 3.07, 4.03, z)
      spar(fine, [s * 2.91, 1.49, z], [s * 3.11, 0.58, z], 0.166, rubber, 0.16, 6)
    }
    for (const z of [-13.9, 12.76]) {
      b.box(s * 2.998, 2.56, z, 0.108, 1.8, 1.21, white)
      fine.box(s * 3.06, 2.81, z, 0.054, 1.17, 0.92, glass, 0.25)
    }
  }
  spar(b, [0, 6.18, 9.5], [0, 7.53, 9.5], 0.059, steel)
  b.box(0, 7.53, 9.5, 0.22, 0.21, 0.23, white)
  fine.box(0, 4.62, -15.92, 0.26, 0.23, 0.22, white)
  for (const s of sides) fine.box(s * 1.95, 4.72, -13.6, 0.82, 1.41, 1.04, white)
}

/** Open launch with a central helm, a light canopy and a blue ferry board. */
function ferry(b: Builder, fine: Builder) {
  const blue = 0x285786
  const hull: Plan = [
    [-4.6, 0.91, 0.01],
    [-3.4, 1.08, 0],
    [1.8, 1.13, 0],
    [3.3, 0.96, 0.08],
    [4.12, 0.62, 0.22],
    [4.6, 0.055, 0.38],
  ]
  b.band(hull, -0.32, 0.08, 0.72, 0.92, rubber, 0, 0.32, -0.05, -0.03)
  b.band(hull, 0.08, 0.58, 0.92, 1, blue, 0.32, 1, -0.03)
  b.band(hull, 0.58, 0.655, 1.032, 1.032, steel, 1, 1)
  b.deck(hull, 0.65, 0x645d50, 0.99, 1)
  for (const s of sides) {
    // Weathered longitudinal benches and a fine rail just above the gunwale.
    for (const z of [-2.32, 2.1]) {
      b.box(s * 0.81, 0.82, z, 0.3, 0.28, 2.47, blue)
      fine.box(s * 0.81, 0.97, z, 0.34, 0.06, 2.47, teak)
      fine.box(s * 0.94, 1.09, z, 0.076, 0.24, 2.51, 0x805a44)
    }
    for (const z of [-4.06, -2.61, -1.13, 0.14, 1.72, 3.21])
      spar(b, [s * 0.94, 0.62, z], [s * 0.94, 2.34, z], 0.028, blue)
    for (const z of [-2.63, 1.76]) {
      spar(fine, [s * 0.94, 1.09, z], [s * 1.14, 0.44, z], 0.027, rubber)
      spar(fine, [s * 1.14, 0.44, z], [s * 1.11, 0.16, z], 0.083, white, 0.07, 5)
    }
    spar(fine, [s * 0.94, 1.19, -4.06], [s * 0.94, 1.19, 3.21], 0.036, blue)
    spar(fine, [s * 0.94, 1.19, 3.21], [0, 1.32, 4.52], 0.036, blue)
    b.quad([0, 2.43, -4.13], [0, 2.43, 3.35], [s * 1.08, 2.34, 3.35], [s * 1.08, 2.34, -4.13], white)
    b.box(s * 1.07, 2.31, -0.39, 0.06, 0.073, 7.53, white)
    fine.box(s * 0.87, 2.29, -0.4, 0.076, 0.04, 1.72, white, 0.38)
  }
  b.box(0.25, 1.06, 0.08, 0.82, 0.86, 0.54, blue)
  b.box(0.25, 1.5, 0.08, 0.88, 0.06, 0.59, teak)
  fine.box(0.25, 1.67, 0.17, 0.87, 0.31, 0.05, glass, 0.18)
  b.box(0.19, 1, -0.79, 0.52, 0.7, 0.52, 0x354752)
  passenger(b, 0.19, 0.91, -0.79, 0x2d455d)
  passenger(fine, -0.72, 0.52, 1.62, 0x997d60)
  passenger(fine, 0.73, 0.52, -2.53, 0x904537)
  // Sloping mast, ferry board and a short tricolour on the transom.
  spar(b, [0, 2.42, 0.51], [0, 3.93, 0.16], 0.062, white, 0.032, 5)
  b.box(0, 2.92, -0.77, 0.062, 0.47, 0.54, 0x255e95)
  spar(b, [0, 2.42, -0.77], [0, 2.73, -0.77], 0.04, steel)
  for (const s of sides) {
    fine.box(s * 0.036, 2.92, -0.77 + s * 0.09, 0.013, 0.32, 0.053, white)
    for (const y of [2.91, 3.05]) fine.box(s * 0.036, y, -0.77, 0.013, 0.046, 0.2, white)
  }
  spar(fine, [0, 1, -4.33], [0, 2.34, -4.1], 0.031, steel)
  for (const [i, colour] of [0x23252b, 0xb73228, 0xe5b138].entries()) {
    const y = 2.3 - 0.17 * i
    fine.quad(
      [0, y, -4.1],
      [0.28, y - 0.29, -4.55],
      [0.28, y - 0.46, -4.55],
      [0, y - 0.17, -4.1],
      colour,
    )
  }
}

function sail(b: Builder, fine: Builder, trim: number) {
  shell(b, 9.74, 2.96, 0.84, 0xebebe3)
  const house: Plan = [
    [-2.25, 0.84],
    [0.86, 1.02],
    [2.31, 0.68],
  ]
  b.band(house, 0.89, 1.19, 1, 1, white)
  b.band(house, 1.19, 1.48, 1, 0.9, glass)
  b.deck(house, 1.55, white)
  b.band(house, 1.47, 1.55, 1, 1, white)
  b.box(0, 0.96, -3.37, 1.53, 0.1, 1.76, teak)
  for (const s of sides) {
    b.box(s * 0.86, 1.04, -3.29, 0.34, 0.31, 1.78, white)
    spar(fine, [s * 1.37, 0.96, 0], [s * 0.9, 7.5, 0.6], 0.023, steel)
    spar(fine, [s * 0.9, 7.5, 0.6], [0, 13.19, 0.46], 0.023, steel)
  }
  passenger(fine, -0.72, 0.83, -3.65, 0xac4427)
  const head: Vec = [0, 13.32, 0.46]
  spar(b, [0, 0.86, 0.75], head, 0.119, steel, 0.067, 6)
  spar(b, [0, 1.11, 4.64], [0, 11.88, 0.5], 0.036, steel)
  spar(fine, [0, 1, -4.42], head, 0.023, steel)
  spar(fine, [-0.94, 7.5, 0.6], [0.94, 7.5, 0.6], 0.045, steel)
  // Crosscut panels narrow towards the head. Progressive twist and camber
  // separate the overlapping leeches of mainsail and jib at oblique angles.
  for (const jib of [false, true]) {
    const point = (i: number, j: number): Vec => {
      const u = i / 5,
        v = j / 10
      const chord = (jib ? 4.12 : 4.68) * (1 - v) + 0.13
      const twist = 0.25 + v * 0.19 + (jib ? 0.08 : 0)
      const luff = jib ? 4.59 - 4.1 * v : 0.66 - v * 0.28
      return [
        chord * (u * Math.sin(twist) + 0.115 * Math.sin(u * Math.PI)) + 0.025,
        (jib ? 1.26 : 2.45) + (jib ? 10.43 : 10.58) * v + (jib ? 0.88 : 0.23) * u * (1 - v),
        luff - chord * u * Math.cos(twist),
      ]
    }
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 10; j++) {
        const c = !jib && j === 7 ? trim : jib ? 0xe2e1d8 : 0xfff9ea
        b.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), c, 0.9, 1)
      }
      if (!jib) {
        spar(b, point(i, 0), point(i + 1, 0), 0.074, steel)
        for (const j of [3, 6, 9]) spar(fine, point(i, j), point(i + 1, j), 0.016, 0xbfbeb0)
      }
    }
    for (let j = 0; j < 10; j++) spar(fine, point(5, j), point(5, j + 1), 0.033, trim)
  }
}

/** One draw including the moving sculls. Only the small oar vertex ranges
 * change. Rebuild them from rest for deterministic pause and seek. */
function skiff() {
  const b = new Builder(1)
  const plan: Plan = [
    [-3.97, 0.018, 0.1],
    [-2.2, 0.19, 0.04],
    [-0.32, 0.32, 0],
    [1, 0.29, 0],
    [3, 0.131, 0.055],
    [3.95, 0.016, 0.12],
  ]
  b.band(plan, -0.14, 0.24, 0.55, 1, 0xe6b43f, 0, 1)
  b.deck(plan, 0.24, white, 1, 1)
  b.box(0, 0.269, 0, 0.48, 0.06, 1.62, rubber)
  b.beam([0, 0.33, 0.31], [0, 0.84, 0.19], 0.19, 0xce4b2e, 6)
  b.beam([0, 0.83, 0.17], [0, 1.11, 0.11], 0.14, 0xbf865f, 6)
  b.beam([0, 1.04, 0.1], [0, 1.16, 0.11], 0.15, white, 8)
  b.box(0, 1.08, -0.034, 0.23, 0.033, 0.183, white)
  const oars = []
  for (const s of sides) {
    spar(b, [s * 0.28, 0.23, 0.47], [s * 0.78, 0.43, -0.23], 0.038, steel)
    spar(b, [s * 0.28, 0.23, -0.52], [s * 0.78, 0.43, -0.23], 0.038, steel)
    b.beam([s * 0.12, 0.34, 0.28], [s * 0.13, 0.5, -0.1], 0.09, 0x284058)
    b.beam([s * 0.13, 0.5, -0.1], [s * 0.13, 0.29, -0.46], 0.07, 0xad7550)
    const oar = new Builder(1)
    spar(oar, [s * 0.02, 0.58, -0.23], [s * 2.34, 0.118, -0.23], 0.046, 0x273342)
    oar.box(s * 2.48, 0.09, -0.23, 0.54, 0.06, 0.22, 0xe77b3e)
    // Arms pivot with the grips. Their shoulder vertices remain fixed.
    oar.beam([s * 0.17, 0.78, 0.19], [s * 0.08, 0.56, -0.23], 0.066, 0xc38963)
    oars.push(oar.finish())
  }
  const boat = b.finish()
  const geo = mergeGeometries([boat, ...oars])
  const p = geo.getAttribute('position') as BufferAttribute
  p.setUsage(DynamicDrawUsage)
  const rest = p.clone()
  const first = boat.attributes.position.count
  const split = first + oars[0].attributes.position.count
  for (const g of [boat, ...oars]) g.dispose()
  geo.computeBoundingSphere()
  geo.boundingSphere!.radius += 0.25
  return {
    geo,
    coarse: geo.index!.count,
    animate(seconds: number) {
      const t = seconds * 2.41
      const a = 0.56 * Math.cos(t)
      const sin = Math.sin(a),
        cos = Math.cos(a),
        lift = -0.099 * Math.sin(t)
      for (let i = first; i < p.count; i++) {
        if (rest.getZ(i) > 0) continue
        const s = i < split ? -1 : 1
        const r = rest.getX(i) * s - 0.78
        p.setXYZ(i, s * (0.78 + r * cos), rest.getY(i) + lift * r, rest.getZ(i) + r * sin)
      }
      p.clearUpdateRanges()
      p.addUpdateRange(first * 3, (p.count - first) * 3)
      p.needsUpdate = true
    },
  }
}

export function buildVessel(kind: Kind, index: number) {
  if (kind === 'skiff') return skiff()
  const b = new Builder(1),
    fine = new Builder(2)
  if (kind === 'salon') salon(b, fine, index === 0 ? 0x3c725f : 0x2d5778)
  else if (kind === 'ferry') ferry(b, fine)
  else sail(b, fine, index % 2 ? 0x36688b : 0xab5432)
  const shell = b.finish(),
    fittings = fine.finish()
  const geo = mergeGeometries([shell, fittings])
  const coarse = shell.index!.count
  shell.dispose()
  fittings.dispose()
  geo.computeBoundingSphere()
  return { geo, coarse, animate: undefined }
}
