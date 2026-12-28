import { brick, framed, offices, radial, steel, TAU, warm, type Finish, type Masonry, type P } from './geometry'

// Each cluster has its own bearing, lean and twist. Floors remain horizontal,
// including where the curtain wall folds back underneath the next window.
type Volume = [x: number, z: number, width: number, depth: number, floors: number,
               yaw: number, leanX: number, leanZ: number, twist: number]
const port: Volume[] = [
  [-9, -22, 14, 14, 3, -.48, -1.7, -1, .12],
  [ 8, -20, 13, 14, 6,  .28, 1, 1.6, -.22],
  [-1, -10, 17, 16, 11, -.4, -2.6, -.4, .11],
  [-11, -2, 12, 13, 4, .25, -2, .8, -.2],
  [ 2,   4, 14, 14, 10, -.37, 2.4, 1.4, -.14],
  [18,   6, 14, 13, 4,  .23, -1.3, .4, .3],
  [-3,  17, 14, 14, 8,  .54, -2, 2, .18],
  [-10, 29, 12, 14, 3, -.47, 1, -2, -.12],
]
const centre: Volume[] = [
  [-11, -8, 14, 12, 6, .32, -1, -1.7, .4],
  [ -3, -9, 15, 17, 7, -.46, 1.7, 1.5, -.28],
  [ -4,  3, 17, 15, 7, -.31, -1.3, 1.4, .24],
  [ -7, 13, 14, 16, 6, -.33, -1.5, 1.7, -.4],
  [  8, -3, 14, 12, 6, .19, -.6, 1.7, .34],
  [ 18, -2, 13, 11, 6, -.48, 1.4, .5, -.52],
]
const city: Volume[] = [
  [-28, -3, 13, 16, 3, -.49, -1.1, 1, .29],
  [-16, -2, 15, 16, 6, .55, -1.8, -1, -.36],
  [-10, 11, 13, 17, 7, .6, -2, 2.2, -.26],
  [  0,  2, 15, 18, 13, -.55, -3.4, -2.5, .42],
  [ 11, -7, 19, 19, 11, -.51, 2, -3, -.41],
  [ 11,-21, 14, 15, 7, -.43, 2.4, -.7, .32],
  [ 17,  7, 12, 14, 5, -.4, 2, 1, .18],
  [ 27, 15, 12, 12, 3, -.17, -.5, .5, .25],
]

const panes = [framed(0x243b4c), framed(0x36444f), framed(0x162635), framed(0x78675b)]
const storey = 3.42

function cluster(b: Masonry, volumes: Volume[], finish: Finish) {
  const metal = finish === steel
  const plaster = volumes === city
  const power = metal ? 3.7 : plaster ? 3.15 : 5
  const trim = plaster ? 0xf2eee3 : metal ? 0xbfc6ca : 0x9b9590
  for (const [id, volume] of volumes.entries()) {
    const [x, z, width, depth, floors, yaw, dx, dz, twist] = volume
    const height = floors * storey + (plaster ? 3.1 : 1.35)
    const bays = Math.round((width + depth) * 1.85 / (metal ? 3.9 : 3.55))
    const steps = bays * (metal ? 3 : 2)
    // Polar superellipse with a separate phase for every shell.
    function point(a: number, y: number): P {
      const t = Math.max(y / height, 0)
      const u = Math.cos(a), v = Math.sin(a)
      const s = .5 / Math.pow(Math.abs(u) ** power + Math.abs(v) ** power, 1 / power)
      const ripple = Math.sin(a * (metal ? 6 : 3) + t * 3.4 + id)
      const bulge = (metal ? 1.28 : plaster ? .8 : .53) * ripple + .56 * Math.sin(t * 5 + a + id)
      return radial(x + dx * t, y, z + dz * t, yaw + twist * t, u * (width * s + bulge), v * (depth * s + bulge))
    }
    const loop = (y: number) => Array.from({ length: steps }, (_, j) => point(TAU * j / steps, y))
    b.tier = 0
    const courses = [loop(-6), loop(0)]
    for (let k = 0; k <= floors; k++) {
      courses.push(loop(k === floors ? height : (k + 1) * storey))
    }
    b.skin(courses, finish)
    const roof = courses[courses.length - 1]
    for (let k = 0; k < steps; k++) {
      b.tri([x + dx, height, z + dz], roof[(k + 1) % steps], roof[k], 0x777578)
    }
    for (let level = 0; level < floors; level++) {
      const y = (level + .5) * storey
      for (let j = 0; j < bays; j++) {
        const a = TAU * (j + .5) / bays
        const [px, , pz] = point(a, y)
        if (volumes.some(([cx, cz, w, d, n, , lx, lz], i) => {
          const t = y / (n * storey)
          return i !== id && t < 1 && Math.hypot((px - cx - lx * t) / w, (pz - cz - lz * t) / d) < .51
        })) continue
        const pre = point(a - .07, y), post = point(a + .07, y)
        const normal = Math.atan2(pre[0] - post[0], post[2] - pre[2])
        const w = metal ? 1.73 : 1.61, h = level === 0 ? 2.95 : 2.01
        const out = metal ? .62 : .46
        const at = (offset: number, t: number, v: number) => radial(px, y + v, pz, normal, offset, t)
        b.tier = 0
        // A suite often spans two of the projecting boxes. Keep the curved
        // steel skin cooler and the ground floor more frequently occupied.
        const suite = Math.floor((j + level % 2) / 2)
        const occupied = Math.sin(suite*7.7 + level*17.53 + id*5.1 + yaw*31) > (level ? .78 : .29)
        const light = (metal ? .28 : plaster ? .39 : .47) * (.79 + .18*Math.cos(j + id))
        const pane = panes[(j * 13 + level * 7 + id) % panes.length]
        b.panel(at(out + .015, 0, 0), normal, w, h, occupied ? warm(pane, light) : pane)
        b.tier = 1
        const corner = (r: number) => [at(r, -w/2, -h/2), at(r, -w/2, h/2), at(r, w/2, h/2), at(r, w/2, -h/2)]
        const front = corner(out), back = corner(-.54)
        for (let k = 0; k < 4; k++) {
          const next = (k + 1) % 4
          b.quad(front[k], back[k], back[next], front[next], k === 3 ? 0x5c5753 : trim)
        }
        b.tier = 2
        if (level === 0) b.panel(at(out + .035, 0, .66), normal, w, .074, trim)
        b.panel(at(out + .04, 0, -h / 2), normal, w + .19, .12, 0x696768)
      }
    }
  }
}

export const brickHouse = (b: Masonry) => cluster(b, port, brick(0xa65237))
export const steelHouse = (b: Masonry) => cluster(b, centre, steel)
export const whiteHouse = (b: Masonry) => cluster(b, city, 0xf0f0ea)

// Two oblique piers, a 56 m high glazed atrium and three attic floors.
// Coordinates are fractions along the two non-orthogonal sides of the plan.
export function stadttor(b: Masonry, atrium: Masonry) {
  const at = (u: number, y: number, v: number): P => [38.3 * u - 11.9 * v, y, 56.1 * u + 49 * v]
  const slab = (l: number, r: number, y: number, top: number, f: Finish, pad = 0) => {
    const end = .5 + pad
    const loop = (h: number) => [at(l-pad, h, -end), at(r+pad, h, -end), at(r+pad, h, end), at(l-pad, h, end)]
    b.loft(loop(y), loop(top), f)
  }
  const aluminium = 0x9aabb1
  const graphite = 0x273c49
  const blue = offices
  slab(-.5, .5, -6, .9, graphite)
  slab(-.5, .5, 56, 70.7, blue)
  slab(-.5, .5, 70.7, 71.2, aluminium, .002)
  slab(-.415, .405, 71.2, 72.55, graphite, -.052)
  for (const [l, r] of [[-.5, -.245], [.245, .5]]) {
    slab(l, r, .9, 56, blue)
    for (let j = 1; j <= 16; j++) slab(l, r, j * 3.5 - .65, j * 3.5, graphite, .002)
  }
  for (let j = 0; j < 3; j++) slab(-.5, .5, 56 + j * 4.9, 56.94 + j * 4.9, graphite, .002)
  for (const side of [-1, 1]) {
    const v = side * .5
    const wall = (u: number, y: number) => at(u * side, y, -v)
    atrium.quad(wall(-.245, .9), wall(-.245, 56), wall(.245, 56), wall(.245, .9), 0x7997a0)
    // Exposed diagonal bracing inside the atrium.
    for (let floor = 0; floor < 5; floor++) {
      const z = floor % 2 ? .46 : -.46
      const x = .235 * side
      b.beam(at(x, 1 + floor * 11, z), at(x, 1 + (floor + 1) * 11, -z), .75, aluminium)
      b.beam(at(x, 1 + floor * 11, -z), at(x, 1 + (floor + 1) * 11, z), .75, aluminium)
    }
    b.tier = 1
    for (let j = 0; j <= 40; j++) {
      const u = j / 40 - .5
      const inside = Math.abs(u) < .245
      if (inside && j % 2) continue
      b.beam(at(u, 1, v * 1.005), at(u, 70.8, v * 1.005), inside ? .13 : .19, aluminium)
    }
    for (let j = 0; j <= 28; j++) {
      const t = j / 28 - .5
      b.beam(at(v * 1.005, 1, t), at(v * 1.005, 70.8, t), .19, aluminium)
    }
    for (let j = 1; j <= 16; j++) {
      b.beam(wall(-.245, j * 3.5), wall(.245, j * 3.5), .13, aluminium)
      b.beam(at(v * 1.009, j * 3.5, -.5), at(v * 1.009, j * 3.5, .5), .21, aluminium)
    }
    b.tier = 0
  }
}
