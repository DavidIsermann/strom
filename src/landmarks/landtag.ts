import {
  ashlar, bond, glass, pane, patina, radial, TAU, warm, type Finish, type Masonry, type P,
} from './geometry'

const copper = 0x73968c
const bronze = 0x434849
const smoked = glass(0x30414d)
// Weathered architectural bronze, sandstone from Cotta and pale bed joints.
const metal = patina(0x47443d)
const spandrel = patina(0x3d4041)
const verdigris = patina(0x62756a)
const polished = patina(0xa98d5c)
const stone = ashlar(0xcfb693)
const coping = ashlar(0xd8c9b0)
const window = pane(0x27323a)
const curtain = pane(0x6f7674)
/** Below the lowest ground next to the building, on the survey and without it. */
const footing = -6

type Facet = (t: number, y: number, d: number) => P
type Shade = (p: P) => number

const chance = (i: number) => {
  const t = Math.sin(i * 127.1 + 11.7) * 43758.5
  return t - Math.floor(t)
}

/** Flat piece of a round wall. T along it, Y up, D outward from the chord. */
const facet = (x: number, z: number, a: number, r: number): Facet =>
  (t, y, d) => radial(x, y, z, a, r + d, t)

function front(b: Masonry, f: Facet, t0: number, t1: number, y0: number, y1: number, d: number, finish: Finish) {
  b.quad(f(t0, y0, d), f(t0, y1, d), f(t1, y1, d), f(t1, y0, d), finish)
}

/** Each pane is up to half a degree out of true, so reflections break at the frames. */
function glaze(b: Masonry, f: Facet, a: number, t0: number, t1: number, y0: number, y1: number, d: number,
               finish: Finish, seed: number) {
  const yaw = a + .016 * (chance(seed) - .5), pitch = .014 * (chance(seed + .37) - .5)
  const normal: P = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)]
  b.quad(f(t0, y0, d), f(t0, y1, d), f(t1, y1, d), f(t1, y0, d), finish, normal)
}

/** Box without its back. Sides are ordered left, right, top, bottom. */
function bar(b: Masonry, f: Facet, t0: number, t1: number, y0: number, y1: number, d0: number, d1: number,
             finish: Finish, sides = 'lrtb') {
  front(b, f, t0, t1, y0, y1, d1, finish)
  if (sides.includes('l')) b.quad(f(t0, y0, d0), f(t0, y1, d0), f(t0, y1, d1), f(t0, y0, d1), finish)
  if (sides.includes('r')) b.quad(f(t1, y0, d1), f(t1, y1, d1), f(t1, y1, d0), f(t1, y0, d0), finish)
  if (sides.includes('t')) b.quad(f(t0, y1, d0), f(t1, y1, d0), f(t1, y1, d1), f(t0, y1, d1), finish)
  if (sides.includes('b')) b.quad(f(t0, y0, d0), f(t0, y0, d1), f(t1, y0, d1), f(t1, y0, d0), finish)
}

/** Jambs, soffit and sill of an opening cut into the wall at depth D. */
function reveal(b: Masonry, f: Facet, w: number, y0: number, y1: number, d: number, back: number, finish: Finish) {
  b.quad(f(-w, y0, d), f(-w, y1, d), f(-w, y1, back), f(-w, y0, back), finish)
  b.quad(f(w, y0, back), f(w, y1, back), f(w, y1, d), f(w, y0, d), finish)
  b.quad(f(-w, y1, back), f(-w, y1, d), f(w, y1, d), f(w, y1, back), finish)
  b.quad(f(-w, y0, back), f(w, y0, back), f(w, y0, d), f(-w, y0, d), finish)
}

/** Four panes in a bronze casing: jambs, head, foot, mullion and transom. */
function casement(b: Masonry, f: Facet, a: number, w: number, y0: number, y1: number, transom: number, back: number,
                  foot: number, finish: Finish, seed: number) {
  const tier = b.tier
  front(b, f, -w, w, y0, y1, back - .03, finish)
  b.tier = 1
  for (const [i, [t0, t1]] of [[-w, 0], [0, w]].entries()) {
    glaze(b, f, a, t0, t1, y0, transom, back, finish, seed + 2 * i)
    glaze(b, f, a, t0, t1, transom, y1, back, finish, seed + 2 * i + 1)
  }
  b.tier = 2
  bar(b, f, -w, -w + .085, y0, y1, back, back + .11, metal, 'r')
  bar(b, f, w - .085, w, y0, y1, back, back + .11, metal, 'l')
  bar(b, f, -.045, .045, y0, y1, back, back + .13, metal, 'lr')
  bar(b, f, -w, w, y1 - .085, y1, back, back + .1, metal, 'b')
  bar(b, f, -w, w, y0, y0 + foot, back, back + .1, metal, 't')
  bar(b, f, -w, w, transom - .035, transom + .035, back, back + .09, metal, 'tb')
  b.tier = tier
}

function parliamentWing(b: Masonry, start: number, end: number, clad: number[]) {
  // Keep the curved offices inside the block on the return to Rheinkniebrücke.
  const x = 5, z = 16
  const n = 27
  const step = (end - start) / n
  const half = step / 2
  const at = (a: number, y: number, r: number) => radial(x, y, z, a, r)
  // Office strips curve around the courtyard. The upper glass wall overhangs
  // a narrower, recessed ground floor between the stair cores.
  for (let j = 0; j < n; j++) {
    const a = start + j * step, c = a + step, mid = a + half
    const inside = (lo: number, hi: number, r: number, f: Finish) =>
      b.quad(at(c, lo, r), at(c, hi, r), at(a, hi, r), at(a, lo, r), f)
    const outside = (lo: number, hi: number, r: number, f: Finish) =>
      b.quad(at(a, lo, r), at(a, hi, r), at(c, hi, r), at(c, lo, r), f)
    b.tier = 0
    if (j % 9 === 0 || j === n - 1) {
      const pier = (y: number) => [at(a, y, 45.74), at(a, y, 65.4), at(c, y, 65.4), at(c, y, 45.74)]
      b.loft(pier(footing), pier(21.42), stone)
      b.box(...at(mid, 21.43, 61), 4, .49, 2.71, metal, a)
      b.tier = 1
      b.panel(at(mid, 13.35, 65.45), mid, .82, 12.62, warm(smoked, .12))
      // The cladding of the street stage already frames the other cores.
      if (!clad.includes(j)) {
        const f = facet(x, z, mid, 65.4 * Math.cos(half))
        for (const s of [-1, 1]) bar(b, f, s * .455 - .05, s * .455 + .05, 7.04, 19.66, 0, .045, metal, 'lr')
        b.tier = 2
        for (let y = 7.04; y < 20; y += 3.155) bar(b, f, -.505, .505, y - .04, y + .04, 0, .084, metal, 'tb')
      }
      continue
    }

    // Ground floor. The stone lies five centimetres in front of the structural
    // chord, under the overhang and behind the existing sills and casings.
    const r = 60.052
    const f = facet(x, z, mid, r * Math.cos(half))
    const w = r * Math.sin(half)
    const lit: Shade = ([, y]) => y > 8 ? .6 : y > 7 ? .82 : y < -2 ? .84 : 1
    const along = (p: P) => mid * 60 + (p[2] - z) * Math.cos(mid) - (p[0] - x) * Math.sin(mid)
    // Dusk: the soffit lamps wash down the stone.
    const shaded = warm({ ...stone, shade: lit, along }, ([, y]) => y > 7 ? -.15 : 0)
    const opening = 1.18, sill = 1.82, head = 7.47
    for (const s of [-1, 1]) {
      const t0 = s < 0 ? -w : opening, t1 = s < 0 ? -opening : w
      front(b, f, t0, t1, footing, sill, 0, shaded)
      front(b, f, t0, t1, sill, head, 0, shaded)
      front(b, f, t0, t1, head, 8.44, 0, shaded)
    }
    front(b, f, -opening, opening, footing, sill, 0, shaded)
    front(b, f, -opening, opening, head, 8.44, 0, shaded)
    reveal(b, f, opening, sill, head, 0, -.152, { ...coping, shade: () => .7 })
    casement(b, f, mid, opening, sill, head, 4.75, -.152, .11,
      warm(chance(j + start) > .66 ? curtain : window, chance(j * 3 + start) > .7 ? .16 : .012), j * 7 + start)
    inside(footing, 8.44, 49, stone)

    // The three rows share one curved pane between the existing bronze
    // spandrels. Allow one end to be occupied without lighting the full wing.
    const suite = Math.floor(j/3)
    const level = Math.sin(suite*3.7 + start) > .27 ? .21 : .011
    const occupied = (y: number) => (suite%2 === 0) === (y < 14) ? level : 0
    inside(8.44, 19.8, 47, warm(smoked, ([,y]) => occupied(y)))
    // Continuous backing for the silhouette and the reflection in the river.
    outside(8.44, 19.8, 63.8, warm(smoked, ([,y]) => occupied(y)))
    inside(19.8, 20.25, 46.9, coping)
    outside(19.8, 20.25, 64.17, coping)
    b.quad(at(a, 20.25, 46.9), at(c, 20.25, 46.9), at(c, 20.25, 64.17), at(a, 20.25, 64.17), 0x918b82)
    b.quad(at(a, 8.44, 47), at(a, 8.44, 64), at(c, 8.44, 64), at(c, 8.44, 47), spandrel)
    // Soffit of the coping, visible from the path.
    b.quad(at(a, 19.8, 63.8), at(a, 19.8, 64.17), at(c, 19.8, 64.17), at(c, 19.8, 63.8), coping)
    const band = facet(x, z, mid, 64 * Math.cos(half))
    const bw = 64 * Math.sin(half)
    for (let k = 0; k < 3; k++) {
      const lo = 8.44 + 3.76*k, foot = lo + .85, top = k < 2 ? lo + 3.76 : 19.8
      b.tier = 0
      inside(lo, foot, 46.9, bronze)
      outside(lo, foot, 64.13, spandrel)
      b.tier = 1
      // Ledge on the parapet and the underside of the projecting panel.
      b.quad(at(a, foot, 63.8), at(c, foot, 63.8), at(c, foot, 64.13), at(a, foot, 64.13), spandrel)
      b.quad(at(a, lo, 63.8), at(a, lo, 64.13), at(c, lo, 64.13), at(c, lo, 63.8), spandrel)
      for (let i = 0; i < 3; i++) {
        const seed = j * 9 + k * 3 + i + start * 5
        const drawn = chance(seed + .7) > .72
        glaze(b, band, mid, -bw + 2*bw*i/3, -bw + 2*bw*(i+1)/3, foot, top, -.1,
          warm(drawn ? curtain : window, occupied(foot) * (.65 + .7 * chance(seed))), seed)
      }
      b.tier = 2
      bar(b, band, -bw, bw, foot - .02, foot + .055, .1, .2, metal, 'tb')
      bar(b, band, -bw, bw, foot + .055, foot + .15, -.1, -.03, metal, 't')
      bar(b, band, -bw, bw, top - .1, top, -.1, .03, metal, 'b')
    }
    // Slender fins on every window axis cast their depth across the panels.
    b.tier = 1
    b.beam(at(a, 8.48, 46.85), at(a, 19.82, 46.85), .22, bronze)
    b.beam(at(mid, 8.48, 46.85), at(mid, 19.82, 46.85), .095, bronze)
    for (let i = 0; i < 3; i++) {
      const t = -bw + 2*bw*i/3, wide = i ? .035 : .065
      bar(b, band, t - wide, t + wide, 8.46, 19.8, -.1, .3, metal, 'lr')
    }
    // Brackets carry the overhang back to the stone, with small lamps between.
    b.tier = 2
    b.beam(at(a, 8.35, 60), at(a, 8.35, 63.9), .17, metal)
    b.quad(at(mid - .004, 8.42, 61.8), at(mid - .004, 8.42, 62.24), at(mid + .004, 8.42, 62.24),
      at(mid + .004, 8.42, 61.8), warm(0xaaa79b, .7))
  }
  b.tier = 0
}

/** Shallow slabs in front of the terrace wall, open joints at true depth. */
function rustication(b: Masonry, f: Facet, width: number, d: number) {
  const { length, height, datum } = bond
  const gap = .007
  for (let row = -1; row < 5; row++) {
    const y = datum + row * height
    const origin = f(0, y, 0), end = f(1, y, 0)
    // Same bond along the facade as the shader, measured in site metres.
    const [dx, dz] = [end[0] - origin[0], end[2] - origin[2]]
    const u = 100 + origin[0] * dx + origin[2] * dz
    const shift = .5 * (((row % 2) + 2) % 2)
    const first = Math.floor((u - width / 2) / length + shift)
    for (let i = first; ; i++) {
      const t0 = (i - shift) * length - u, t1 = t0 + length
      if (t0 >= width / 2) break
      const lo = Math.max(-width / 2, t0 + gap), hi = Math.min(width / 2, t1 - gap)
      if (hi - lo < .02) continue
      bar(b, f, lo, hi, y + gap, y + height - gap, d, d + .038, stone)
    }
  }
}

function terrace(b: Masonry) {
  // River-facing terrace. Nothing projects past the coping.
  const shade: Shade = ([, y]) => y > -.3 ? .58 : 1
  b.box(0, footing, -30.2, 15.26, footing * -1 - .5, 5.34, stone)
  b.box(0, -.5, -30.2, 15.26, .33, 5.34, { ...stone, shade })
  b.box(0, -.18, -30.3, 15.45, .24, 5.42, coping)
  b.tier = 2
  rustication(b, (t, y, d) => [t, y, -32.87 - d], 15.26, 0)
  rustication(b, (t, y, d) => [7.63 + d, y, -30.2 + t], 5.34, 0)
  rustication(b, (t, y, d) => [-7.63 - d, y, -30.2 - t], 5.34, 0)
  // Handrail and posts on the drop to the lawn.
  const rail: P[] = [[-7.6, 0, -28.7], [-7.6, 0, -32.88], [7.6, 0, -32.88], [7.6, 0, -28.7]]
  for (let i = 0; i < 3; i++) {
    const p = rail[i], q = rail[i + 1]
    const n = Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.4)
    const on = (t: number, y: number): P => [p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t]
    b.beam(on(0, 1.05), on(1, 1.05), .062, metal)
    for (const y of [.3, .55, .8]) b.beam(on(0, y), on(1, y), .026, metal)
    for (let k = i ? 1 : 0; k <= n; k++) b.beam(on(k / n, .05), on(k / n, 1.05), .052, metal)
  }
  b.tier = 0

  // Bronze canopy: flashing over a recessed fascia, beams down to two columns.
  b.box(0, 4.19, -30, 15.14, .08, 6.26, verdigris)
  b.box(0, 4.03, -30.02, 14.9, .16, 6.02, { ...metal, shade: ([, y]) => y < 4.1 ? .72 : 1 })
  for (const x of [-6.74, 6.74]) {
    b.drum(x, -32.4, 0, 3.8, .25, stone, 16)
    b.tier = 1
    b.drum(x, -32.4, .05, .17, .27, metal, 16)
    b.drum(x, -32.4, 3.62, 3.8, .27, metal, 16)
    b.tier = 0
  }
  b.box(0, 3.8, -32.4, 14.6, .23, .24, metal)
  b.tier = 1
  for (let i = -2; i <= 2; i++) b.box(i * 3.37, 3.86, -30.75, .13, .17, 3.3, metal)
  b.tier = 2
  for (let i = -2; i < 2; i++) {
    const x = (i + .5) * 3.37, s = .15, y = 4.024
    b.quad([x - s, y, -31.2 - s], [x + s, y, -31.2 - s], [x + s, y, -31.2 + s], [x - s, y, -31.2 + s],
      warm(0xbab6a8, .9))
  }
  b.tier = 0
}

/** Lower drum of the plenary hall with the foyer windows cut into the wall. */
function foyer(b: Masonry) {
  const step = TAU / 48, r = 30
  const w = 1.59, half = Math.asin(w / r), chord = Math.sqrt(r * r - w * w)
  const y0 = .1, y1 = 3.86, back = -.36
  const from = -TAU / 4
  const wall = { ...stone, shade: ([, y]: P) => y > 3.8 ? .8 : 1 }
  const last = from + 7 * step + half
  b.ring(0, 0, -9.4, r, 4, r, stone, 33, last, TAU - 14 * step - 2 * half)
  b.disk(0, 0, -9.4, r, stone, 48, 0, true)
  b.disk(0, 0, 4, r, coping, 48)
  for (let j = -7; j <= 7; j++) {
    const a = from + j * step
    const f = facet(0, 0, a, chord)
    b.tier = 0
    b.ring(0, 0, -9.4, r, y0, r, wall, 1, a - half, 2 * half)
    b.ring(0, 0, y1, r, 4, r, wall, 1, a - half, 2 * half)
    if (j < 7) b.ring(0, 0, -9.4, r, 4, r, wall, 1, a + half, step - 2 * half)
    // Two piers continue the load of the roof struts to the ground.
    if (Math.abs(j) === 4) {
      b.ring(0, 0, y0, r, y1, r, wall, 1, a - half, 2 * half)
      continue
    }
    const door = Math.abs(j) <= 1
    const light = door ? .57 : .05 + .13 * Math.max(0,Math.cos(j))
    reveal(b, f, w, y0, y1, 0, back, warm({ ...stone, shade: ([,y]) => y > 2 ? .62 : .8 }, -.6 * light))
    casement(b, f, a, w, y0, y1, 2.48, back, door ? .24 : .1, warm(window, light), j * 5)
    b.tier = 1
    // Sloped weathering is lost at this distance, the shadow below it is not.
    bar(b, f, -w - .06, w + .06, y0 - .13, y0 + .02, back, .11, coping)
    bar(b, f, -w - .06, w + .06, y1 - .02, y1 + .13, back, .09, coping)
    if (!door) continue
    b.tier = 2
    for (const s of [-1, 1]) {
      bar(b, f, s * .085 - .04, s * .085 + .04, y0, 2.48, back, back + .11, metal, 'lr')
      bar(b, f, s * .17 - .017, s * .17 + .017, .82, 1.62, back + .1, back + .155, polished)
    }
  }
  b.tier = 0
}

function plenary(b: Masonry) {
  foyer(b)
  const evening = (a: number, y: number) => (.12 + .085*Math.cos(5*a)) * (y < 10 ? 1 : .24)
  b.drum(0, 0, 4, 13.41, 28.24, warm(smoked, ([x,y,z]) => evening(Math.atan2(z,x), y)), 48)
  for (const [y, finish] of [[4, coping], [7.42, metal], [10.77, metal], [13.39, coping]] as const)
    b.drum(0, 0, y, y + .48, 28.75, finish, 48)
  b.drum(0, 0, 13.87, 18.21, 24.03, warm(glass(0x506868), .088), 48)
  b.drum(0, 0, 18.21, 18.81, 24.36, copper, 48)
  b.ring(0, 0, 18.81, 23.88, 20.29, 6, glass(0x659399), 48)
  b.drum(0, 0, 20.29, 21.09, 6.25, copper)
  const bay = TAU / 72
  for (let j = 0; j < 72; j++) {
    const a = j * bay
    if (j % 6 === 0) {
      const joint = radial(0, 19.32, 0, a, 24.17)
      b.beam(radial(0, 16.65, 0, a, 29.8), joint, .91, 0x526862)
      b.beam(joint, radial(0, 21.36, 0, a, 3.35), .91, 0x526862)
      // The one above the main doors stands on the canopy.
      const base = j === 54 ? 4.02 : footing
      b.box(...radial(0, base, 0, a, 29.8), .81, 16.68 - base, .81, stone, a)
    }
    b.tier = 1
    b.beam(radial(0, 18.87, 0, a, 23.88), radial(0, 20.34, 0, a, 6), .093, bronze)
    b.beam(radial(0, 13.88, 0, a, 24.12), radial(0, 18.32, 0, a, 24.12), .17, bronze)
    const mid = a + bay / 2
    const f = facet(0, 0, mid, 28.4 * Math.cos(bay / 2))
    const w = 28.4 * Math.sin(bay / 2)
    bar(b, facet(0, 0, a, 28.4), -.05, .05, 4.48, 13.4, -.1, .24, metal, 'lr')
    // The river front receives a separate pane and glazing bar per storey.
    if (Math.sin(mid) > .3) { b.tier = 0; continue }
    for (const [k, y] of [4.48, 7.9, 11.25].entries()) {
      const top = [7.42, 10.77, 13.39][k], seed = j * 3 + k
      b.tier = 1
      glaze(b, f, mid, -w, w, y, top, 0, warm(chance(seed) > .8 ? curtain : window,
        ([,h]) => evening(mid, h)), seed)
      b.tier = 2
      bar(b, f, -w, w, y + .82, y + .88, 0, .08, metal, 'tb')
    }
    b.tier = 0
  }
}

function pavilions(b: Masonry) {
  for (const [x, z, r] of [[-33, 17, 10.46], [39, -11, 10.46], [0, 46, 8.5]]) {
    b.drum(x, z, footing, 16.37, r, { ...stone, shade: ([,y]) => y > 16 ? .88 : 1 }, 48)
    b.drum(x, z, 16.37, 19.61, r + .02, smoked)
    b.drum(x, z, 19.61, 20.23, r + .32, coping)
    b.ring(x, z, 20.23, r, 21.82, r * .38, copper)
    b.disk(x, z, 21.82, r * .38, bronze)
    for (let j = 0; j < 24; j++) {
      const a = TAU * j / 24
      const f = facet(x, z, a, r)
      b.tier = 1
      glaze(b, f, a, -.63, .63, 3.26, 15.1, .03, warm(window, chance(j + x) > .74 ? .13 : .008), j + x)
      for (let k = 0; k < 4; k++) bar(b, f, -.63, .63, 4.66 + k * 3.04, 4.88 + k * 3.04, .03, .07, spandrel, '')
      b.beam(radial(x, 16.37, z, a, r), radial(x, 19.8, z, a, r), .19, metal)
      b.tier = 2
      for (const s of [-1, 1]) bar(b, f, s * .67 - .045, s * .67 + .045, 3.2, 15.16, -.05, .13, metal, 'lr')
      bar(b, f, -.76, .76, 3.08, 3.2, -.05, .2, coping, 'tblr')
    }
    b.tier = 0
  }
  for (const [x, z] of [[-30, 34], [34, 13], [14, 33]]) {
    b.box(x, footing, z, 19, 11.5 - footing, 23, stone, .31)
    b.box(x, 11.5, z, 19.3, .64, 23.3, copper, .31)
  }
}

/** Cores already framed by the street stage are left plain. */
export function landtag(b: Masonry) {
  parliamentWing(b, 1.65, 3.29, [0, 9])
  parliamentWing(b, -.74, 1.27, [18, 26])
  plenary(b)
  pavilions(b)
  terrace(b)
}
