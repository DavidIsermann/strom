import { stand, stroll } from './visitors'
import { landing, walk } from './paving'
import { type Block, Frame, type Point, white } from './mesh'
import { print } from './print'
import { bin, iron, planter, racks, seat, sign, zinc } from './street'

/** Paved footway on the dry side of the terrain break. The 4.9/5.45 m
 * setbacks stop before the sharp drop even at the narrowest cross section. */
function railing(b: Block, from: number, to: number, side: number, joined?: 'start' | 'end') {
  const n = Math.ceil((to - from) / 2.3)
  const section = (i: number) => b.at(from + ((to - from) * i) / n, side)
  const s = Math.sign(side)
  const foot = (f: Frame, d: number, h: number) => f.p(0, f.floor(0, d) + h, d)
  const dark = 0x465159
  for (let i = 0; i <= n; i++) {
    const f = section(i)
    if (i === n && joined === 'end') break
    f.box(0, 0.558, 0, 0.066, 1.176, 0.068, dark)
    b.level = 1
    f.box(0, 0.106, 0, 0.152, 0.124, 0.152, iron)
    b.level = 0
    if (i === n) break
    const g = section(i + 1)
    const inner = s * 2.445 - side
    const outer = 0.17 * s
    const strip = (left: number, right: number, h: number, col: number, paved = false) => {
      b.paving(
        foot(f, left, h),
        foot(g, left, h),
        foot(g, right, h),
        foot(f, right, h),
        col,
        paved ? print.brick : undefined,
      )
    }
    strip(inner, -s * 0.18, 0.052, 0xe0d4c9, true)
    strip(-s * 0.18, outer, 0.061, 0x99938c)
    for (const z of [inner, outer])
      b.quad(foot(f, z, -0.19), foot(g, z, -0.19), foot(g, z, 0.058), foot(f, z, 0.058), 0x6a655d)
    if ((i === 0 && joined !== 'start') || (i === n - 1 && joined !== 'end')) {
      const end = i === 0 ? f : g
      b.quad(
        foot(end, inner, -0.18),
        foot(end, outer, -0.18),
        foot(end, outer, 0.055),
        foot(end, inner, 0.055),
        dark,
      )
    }
    for (const y of [0.232, 1.127])
      b.rod(f.p(0, y, 0), g.p(0, y, 0), y > 1 ? 0.049 : 0.027, y > 1 ? 0x687278 : dark)
    b.level = 1
    const bar = (t: number, x: number, h: number): Point => {
      const a = f.p(x, h, 0),
        c = g.p(x, h, 0)
      return [a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1]), a[2] + t * (c[2] - a[2])]
    }
    for (let j = 1; j < 12; j++) {
      const t = j / 12
      b.quad(
        bar(t, -0.012, 0.228),
        bar(t, 0.012, 0.228),
        bar(t, 0.012, 1.14),
        bar(t, -0.012, 1.14),
        dark,
      )
      b.level = 2
      const a = bar(t, 0, 0.228),
        c = bar(t, 0, 1.14)
      const dx = 0.012 * Math.sin(f.angle),
        dz = 0.012 * Math.cos(f.angle)
      b.quad(
        [a[0] - dx, a[1], a[2] + dz],
        [a[0] + dx, a[1], a[2] - dz],
        [c[0] + dx, c[1], c[2] - dz],
        [c[0] - dx, c[1], c[2] + dz],
        dark,
      )
      b.level = 1
    }
    b.level = 0
  }
}

function bollard(f: Frame) {
  f.drum(0, -0.12, 0, 0.176, 0.2, iron)
  f.drum(0, 0.07, 0, 0.156, 0.38, 0x373f43, 10, 0.126)
  f.drum(0, 0.421, 0, 0.193, 0.111, iron, 10, 0.171)
  f.drum(0, 0.372, 0, 0.135, 0.036, 0xe8c771, 10)
}

export function harbour(b: Block) {
  walk(b, 1493, 1536, -5.24)
  landing(b, 1547, -5.62, [
    [1544.6, 2.445, 5.61],
    [1542.5, 2.45, 5.54],
    [1540.3, 2.45, 5.41],
    [1538.1, 2.455, 5.29],
    [1536, 2.455, 5.24],
  ])
  landing(b, 1547, 5.07, [
    [1544.5, 2.45, 5.17],
    [1542.5, 2.46, 5.34],
    [1540.5, 2.49, 5.43],
    [1538.5, 2.57, 5.45],
    [1536.5, 2.75, 5.4],
    [1534.5, 2.98, 5.32],
    [1532.5, 3.21, 5.19, 0.024],
    [1530, 3.52, 5, -0.07],
  ])
  // The field path on the right turns down to the western quay. Spread
  // the last setts around that corner, then bed them into the path.
  const pad = (s: number, r: number, lift: number) => b.at(s, r).p(0, lift, 0)
  let a = pad(1544.5, 5.17, 0.045)
  let c = pad(1547, 5.07, 0.052)
  for (const [s, r, h] of [
    [1546.97, 6.42, 0.061],
    [1546.33, 8.46, 0.05],
    [1545.59, 10.6, 0.035],
    [1544.83, 12.62, -0.08],
  ]) {
    const d = pad(s - 2.67, r, h),
      e = pad(s, r, h)
    b.paving(a, d, e, c, 0xc3c7c7, print.stone)
    b.quad(c, e, pad(s, r, -0.18), [c[0], c[1] - 0.24, c[2]], 0x7d746a)
    a = d
    c = e
  }
  // On the fallback the cross path has no quay to lead to. Finish it at
  // a planted seating bay on the meadow instead of an empty paved stub.
  if (b.at(1558, 11).origin[1] > 4) {
    seat(b.at(1544.5, 9.46, Math.PI).shift(0, 0.045, 0))
    planter(b.at(1544.1, 10.46), 3.34, 0.71, true)
    planter(b.at(1550.4, 5.81), 4.95, 0.86)
  }
  sign(b.at(1488, 4.14, 1.14), print.street)
  for (const s of [1498, 1503.5, 1526, 1530])
    seat(b.at(s, -4.82).shift(0, 0.045, 0), true, s === 1526 ? [-0.52, 0.49] : [])
  bin(b.at(1507, -4.3))
  racks(b.at(1519, 4.35), [0x207681, 0, 0xcc6c34])
  planter(b.at(1535.4, 4.74), 3.7, 0.74, true)
  for (const s of [1539, 1542, 1545, 1617, 1620]) bollard(b.at(s, 4.81))
  railing(b, 1547, 1614, 4.9)
  railing(b, 1547, 1614, -5.45, 'end')
  stand(b.at(1557.2, -4.81, Math.PI + 0.57).shift(0, 0.052, 0))
  stand(b.at(1558.45, -4.73, Math.PI - 0.88).shift(0, 0.052, 0))
  stroll(b, 1581, 1553, 3.58, 0.052)
  stroll(b, 1571, 1600, -4.23, 0.052)
  stand(b.at(1604.1, 4.24, -0.23).shift(0, 0.052, 0))
}

function display(f: Frame, entry: boolean) {
  // The wall is at z=0. Only the projecting showcase and canopy are new.
  f.box(0, 1.33, 0.091, 8.15, 3.98, 0.241, 0x303b40)
  f.box(0, 3.49, 0.681, 8.43, 0.166, 1.495, zinc)
  f.box(0, 3.413, 1.31, 8.44, 0.14, 0.204, iron)
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.59
    const door = entry && Math.abs(i) < 1.5
    f.panel(x, 1.664, 0.224, 1.54, 2.95, door ? 0x436271 : 0x273b42, undefined, 0.31)
    f.box(x, 2.735, 0.259, 1.54, 0.063, 0.078, iron)
    f.box(x + 0.776, 1.634, 0.285, 0.062, 3.31, 0.119, zinc)
    if (door) {
      for (const s of [-1, 1]) {
        f.box(x + s * 0.11, 1.249, 0.331, 0.033, 0.684, 0.042, 0xdedbc8)
        f.box(x + s * 0.11, 1.249, 0.28, 0.036, 0.055, 0.107, iron)
      }
    } else {
      f.box(x, 0.45, 0.312, 1.503, 0.354, 0.35, 0x967555)
      f.box(x, 1.616, 0.245, 1.12, 1.908, 0.04, 0xbdac89)
      if (i % 2 === 0) f.panel(x, 1.615, 0.269, 1.057, 1.84, white, print.poster)
      else {
        f.panel(x, 1.615, 0.269, 1.057, 1.84, 0x244f59)
        for (let j = 0; j < 6; j++)
          f.panel(
            x + (j - 2.5) * 0.136,
            1.482 + 0.04 * j,
            0.276,
            0.082,
            1.04 - 0.134 * j,
            j % 2 ? 0xcc6247 : 0xf5c772,
          )
      }
    }
    f.box(x, 3.391, 0.591, 1.16, 0.045, 0.112, 0xffe6aa)
  }
  for (const x of [-3.88, 3.88]) f.rod([x, 4.15, -0.07], [x, 3.56, 1.28], 0.022, zinc)
}

export function gallery(b: Block) {
  landing(b, 1614, 5.07, [
    [1616.6, 2.445, 5.2],
    [1618.6, 2.455, 5.22],
    [1620.6, 2.455, 5.18],
    [1622.6, 2.455, 4.81],
    [1625, 2.455, 4.71],
    [1627.5, 2.455, 4.69],
    [1630, 2.455, 4.67],
    [1632.5, 2.455, 4.67],
    [1635, 2.455, 4.67],
    [1637.5, 2.455, 4.69],
    [1640, 2.455, 4.71],
    [1642.5, 2.455, 4.62],
    [1645, 2.455, 4.21],
    [1647.5, 2.455, 3.64],
    [1650, 2.455, 3.319],
  ])
  walk(b, 1650, 1724, 3.319, true)
  landing(b, 1721, -5.62, [
    [1723.5, 2.49, 5.68],
    [1725.5, 2.71, 5.79],
    [1727.5, 3.13, 5.95],
    [1729.5, 3.71, 6.26],
    [1731.5, 4.12, 6.59],
    [1733.5, 4.36, 6.77, 0.025],
    [1735.5, 4.48, 6.83, -0.02],
    [1737.5, 4.52, 6.86, -0.12],
  ])
  railing(b, 1614, 1721, -5.45, 'start')
  stand(b.at(1626.2, -4.74, Math.PI + 0.07).shift(0, 0.052, 0))
  stand(b.at(1627.45, -4.78, Math.PI - 0.49).shift(0, 0.052, 0))
  stroll(b, 1649, 1632, -4.22, 0.052)
  stroll(b, 1688, 1679, -4.08, 0.052)
  stand(b.at(1697, -4.73, Math.PI + 0.74).shift(0, 0.052, 0))
  stand(b.at(1698.2, -4.5, Math.PI - 1.58).shift(0, 0.052, 0))
  for (const s of [1654, 1676, 1691, 1711, 1715]) {
    const guests = s === 1654 ? [-0.48, 0.49] : s === 1676 || s === 1715 ? [0.19] : []
    seat(b.at(s, -4.5).shift(0, 0.052, 0), true, guests)
  }
  bin(b.at(1665, -4.41))
  bin(b.at(1718, -4.41))
  racks(b.at(1652, 4.71), [0xf4cb57, 0x355457, 0, 0x943124])
  sign(b.at(1665, 3.95, 1.49), print.tower, print.town)
  for (const s of [1671.5, 1687.3, 1704, 1711.2]) planter(b.at(s, 4.56), 4.21, 0.85, s < 1680)
  // Two recessed bays of the existing sawtooth frontage, measured in src/city/rhine.json.
  for (const [x, z, entry] of [
    [-743.85, 1446, 1],
    [-716.85, 1430.5, 0],
  ]) {
    const bay = new Frame(b, [x, b.ground(x, z), z], Math.atan2(4.2, -7.3))
    display(bay, !!entry)
    if (!entry) {
      const apron = bay.shift(0, 0, 1.76).plinth(8.32, 3, 0x897f74, 0.038)
      const foot = (x: number, z: number) => apron.p(x, 0.007, z)
      for (let i = -2; i < 2; i++) {
        const x = i * 2.08
        b.paving(
          foot(x, -1.5),
          foot(x + 2.08, -1.5),
          foot(x + 2.08, 1.5),
          foot(x, 1.5),
          0xc3c7c7,
          print.stone,
        )
      }
      for (const [u, v, angle] of [
        [2.55, 0.45, 0.34],
        [3.7, 0.6, -0.43],
      ]) {
        stand(apron.shift(u, 0.007, v, Math.PI + angle))
      }
    }
  }
  for (const s of [1726.4, 1730.6, 1734.8]) bollard(b.at(s, -4.67))
}
