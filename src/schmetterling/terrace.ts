import type { P } from '../messe/geometry'
import { bramble } from './leaves'
import { canvas, lens, timber, type Site } from './site'

/** Outside seating only (OSM 1415928671). The three parts of the low
 * restaurant across the forecourt keep their original LoD2 geometry. */
export function terrace(site: Site) {
  const { body, ground } = site
  const pendants = []
  const { p, box } = site.frame(-64, 14)
  const corners = [
    [-4, -3.6],
    [1.35, -3.6],
    [5.8, 4.7],
    [-4, 4.7],
  ]
  const grade = corners.map(([u, v]) => {
    const [x, , z] = p(u, 0, v)
    return ground(x, z)
  })
  const h = Math.max(...grade) + 0.09 - p(0, 0, 0)[1]
  function at(i: number, height: number) {
    return p(corners[i][0], h + height, corners[i][1])
  }
  body.face(at(0, 0), at(1, 0), at(2, 0), at(3, 0), 0x897160, timber)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    body.face(at(i, -1.14), at(j, -1.14), at(j, 0), at(i, 0), 0x594839, timber)
    if (i === 2) continue
    body.beam(at(i, 0.89), at(j, 0.89), 0.108, 0x885631, timber)
    body.beam(at(i, 0.33), at(j, 0.33), 0.091, 0x614533, timber)
    for (let k = 0; k <= 5; k++) {
      const u = corners[i][0] + ((corners[j][0] - corners[i][0]) * k) / 5
      const v = corners[i][1] + ((corners[j][1] - corners[i][1]) * k) / 5
      box(u, v, 0.119, 0.119, h - 0.09, h + 0.97, 0x73513a, timber)
    }
  }

  function table(u: number, v: number) {
    body.level = 1
    box(u, v, 1.24, 0.78, h + 0.725, h + 0.793, 0xc09765, timber)
    box(u, v, 0.137, 0.137, h, h + 0.73, 0x313431)
    for (const dir of [-1, 1]) {
      const z = v + dir * 0.62
      box(u, z, 0.48, 0.47, h + 0.415, h + 0.461, 0xa47b52)
      box(u, z + dir * 0.223, 0.48, 0.053, h + 0.45, h + 0.85, 0x946238, timber)
      body.level = 2
      for (const side of [-1, 1]) box(u + side * 0.19, z, 0.042, 0.36, h, h + 0.42, 0x504139)
      body.level = 1
    }
    box(u - 0.38, v, 0.127, 0.127, h + 0.79, h + 0.87, 0x574438)
    box(u - 0.38, v, 0.096, 0.096, h + 0.87, h + 1.01, 0xffdb9c, lens)
  }
  function shade(u: number, v: number, size: number) {
    body.level = 0
    box(u, v, 0.091, 0.091, h, h + 3.45, 0x624938, timber)
    const hub = p(u, h + 3.38, v)
    const hem = (j: number, lower = 0): P =>
      p(u + size * Math.cos((j * Math.PI) / 4), h + 2.55 - lower, v + size * Math.sin((j * Math.PI) / 4))
    for (let j = 0; j < 8; j++) {
      body.face(hub, hem(j), hem(j + 1), null, j % 2 ? 0x367757 : 0x48835b, canvas)
      body.face(hem(j), hem(j + 1), hem(j + 1, 0.15), hem(j, 0.15), 0x245841, canvas)
      body.level = 1
      body.beam(hub, hem(j), 0.036, 0xeed7ae)
      body.beam(hem(j, 0.15), hem(j + 1, 0.15), 0.024, 0xefdfbe)
      body.level = 0
    }
    box(u, v, 0.166, 0.166, h + 2.27, h + 2.49, 0xffd692, lens)
  }
  for (const [u, v] of [
    [-2.52, -2],
    [0.12, -2],
    [-2.42, 1.47],
    [0.32, 1.47],
    [3.1, 2.44],
  ])
    table(u, v)
  shade(-1.22, -1.53, 1.97)
  shade(1.48, 2.16, 2.22)

  // A pair of warm festoons under the canopy. No point lights.
  const posts = [
    [-3.95, -3.55],
    [1.32, -3.55],
    [5.7, 4.67],
  ]
  for (const [u, v] of posts) box(u, v, 0.084, 0.084, h + 0.91, h + 2.88, 0x524536, timber)
  for (let i = 1; i < posts.length; i++) {
    const [x, z] = posts[i - 1],
      [xx, zz] = posts[i]
    const wire = (t: number) =>
      p(x + (xx - x) * t, h + 2.84 - Math.sin(Math.PI * t) * 0.43, z + (zz - z) * t)
    const n = i * 6
    for (let j = 1; j <= n; j++) {
      const b = wire(j / n)
      body.beam(wire((j - 1) / n), b, 0.019, 0x383c34)
      if (j < n) {
        body.box(b[0], b[2], 0.103, 0.103, b[1] - 0.132, b[1] - 0.023, 0xffdda3, lens)
        if (j % 3 === 0) pendants.push({ x: b[0], y: b[1] - 0.13, z: b[2] })
      }
    }
  }
  for (const [s, r] of [
    [-66.5, 9.67],
    [-64.4, 9.67],
    [-61.27, 11.44],
    [-58.47, 16.3],
  ]) {
    const planter = site.frame(s, r)
    planter.box(0, 0, 0.75, 0.56, -0.23, 0.57, 0xa8674b, timber)
    planter.box(0, 0, 0.83, 0.62, 0.49, 0.61, 0xb67c58)
    bramble(site, s, r, 0.88, 0.59, 12, 0.57)
  }
  return pendants
}
