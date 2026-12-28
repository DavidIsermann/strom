import { sportsPrint } from './atlas'
import type { Loft, Ring } from './loft'
import { bone, shoulder, sideOffset } from './rig'
import { smooth } from './gait'
import { fabric as f } from './wardrobe'
import { sleeves, sleeveSides, type Stitch } from './sleeves'

// Dimensions in mm, relative to the hip. The two sides of each armhole
// are cut out of the torso and shared with the last row of the sleeve.
const sides = 40
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// Across the upper chest, specify the centre and the edge separately.
// The last two columns on each side roll over the shoulder and underarm.
// front Y, back Y, front D, back D, armhole X, Y, front D, back D.
const chest = [
  [316, 316, 127, -109, 155, 346, 45, -48],
  [334, 337, 130, -110, 150, 358, 60, -67],
  [352, 358, 131, -111, 145, 372, 72, -80],
  [371, 379, 130, -111, 139, 392, 82, -90],
  [390, 401, 126, -110, 136, 417, 85, -94],
  [409, 426, 121, -108, 135, 438, 83, -91],
  [426, 449, 115, -104, 136, 459, 75, -82],
  [442, 471, 109, -98, 137, 475, 60, -66],
  [457, 490, 109, -86, 136, 487, 38, -42],
]

export function sportswear(loft: Loft, style: number) {
  const slim = style % 2 === 1
  const tank = style === 3
  const shell = style === 2
  const hem = [58, 76, 46, 85][style]
  const waist = [154, 137, 165, 137][style]
  const seat = [186, 174, 193, 169][style]
  const depth = shell ? 9 : slim ? -5 : 0
  const scoop = [35, 54, 24, 64][style]
  const neckW = [83, 81, 93, 84][style]
  const neckD = [90, 94, 93, 98][style]
  const socket: Stitch[][] = [[], []]
  const zip: Ring[] = []

  // The hem rests on the hips while
  // the cloth rises out of the waistband towards the opposite ribs.
  const waistline = [
    // height, width, depth, forward, light, pelvic weight
    [hem, seat - 4, 129 + depth, -5, 0.56, 1],
    [hem + 2, seat, 132 + depth, -5, 0.88, 1],
    [hem + 9, seat + 1, 133 + depth, -5, 0.99, 1],
    [hem + 12, seat, 132 + depth, -5, 0.84, 0.99],
    [hem + 16, seat, 132 + depth, -5, 1, 0.97],
    [hem + 29, seat - 4, 128 + depth, -4, 0.95, 0.9],
    [hem + 42, seat - 10, 124 + depth, -3, 0.96, 0.8],
    [lerp(hem, 173, 0.76), waist + 15, 118 + depth, 0, 1, 0.64],
    [173, waist + 8, 114 + depth, 1, 0.98, 0.46],
    [189, waist + 3, 113 + depth, 2, 1, 0.34],
    [206, waist, 111 + depth, 3, 1, 0.24],
    [226, waist, 111 + depth, 4, 1, 0.15],
    [249, waist + 2, 112 + depth, 6, 1, 0.07],
    [273, waist + 6, 113 + depth, 7, 1, 0.02],
    [296, slim ? 148 : shell ? 173 : 161, 115 + depth, 8, 1, 0],
  ]
  const cut = waistline.length
  const shoulderRow = cut + chest.length - 1
  const rows: Ring[] = Array.from({ length: shoulderRow + 3 }, () => [0, 0, 0])
  loft(
    bone.spine,
    f.shirt,
    sides,
    rows,
    'base',
    bone.pelvis,
    (v, c, s, r) => {
      const front = c > 0
      const a = Math.abs(s)
      const sign = s < 0 ? -1 : 1
      const column = Math.round((Math.asin(a) * sides) / (2 * Math.PI))
      let x, y, d
      if (r < cut) {
        const [h, w, b, z, light, blend] = waistline[r]
        const pull = Math.sin(4 * s + 3 * c + style * 2)
        const wave =
          6 * s +
          3 * pull +
          (r > 4 ? 8 * Math.sin(3 * s + c + style) * Math.sin(((r - 4) * Math.PI) / 11) : 0)
        const folds =
          Math.sin(9 * s + 4 * c + style + 0.029 * h) + 0.53 * Math.cos(17 * s - 5 * c - 0.011 * h)
        const diagonal = Math.sin(0.139 * h + 5 * s + 2 * c + 1.7 * pull)
        const low = Math.max(0, 1 - ((h - 148) / 105) ** 2)
        const ripple = (1.25 + low * 0.6) * folds + low * (2.5 + 1.6 * a) * diagonal
        x = (w + 0.75 * ripple) * s
        y = h + wave - 6 * Math.max(0, -c) ** 2
        d =
          z +
          (b + ripple + 9 * s * s) * c +
          (slim ? 10 : 4) * Math.max(0, c) * Math.max(0, (h - 249) / 47) ** 2
        v.light = light * (0.99 + 0.025 * ripple - 0.21 * a ** 16)
        v.blend = blend
      } else if (r <= shoulderRow) {
        const k = r - cut
        const [fy, by, fd, bd, w, h, p, q] = chest[k]
        const t = Math.min(1, column / 8)
        const bend = Math.sin((k / 8) * Math.PI)
        const top = k / 8
        const width = w + (shell ? 9 : slim ? -7 : 0) - (tank ? 13 * top : 0)
        const bust = (slim ? 12 : 4) * Math.exp(-(((fy - 343) / 54) ** 2))
        const middle = front
          ? fd + bust + (shell ? 8 : 0) + (slim ? 11 : 6) * top ** 2
          : bd - (shell ? 9 : slim ? -5 : 0)
        const edge = front ? p + (shell ? 5 : tank ? 5 * bend : 0) : q - (shell ? 6 : slim ? -4 : 0)
        const angle = 1.255 - 0.37 * bend - 0.3 * top
        const spread = Math.sin(t * angle) / Math.sin(angle)
        x = sign * width * spread
        y = lerp(front ? fy - (scoop - 39) * top ** 3 : by, h, t * t * t)
        d = lerp(middle, edge, (1 - Math.cos(t * angle)) / (1 - Math.cos(angle)))
        // Shape the pectoral and the seat of the pack at the scapula.
        d += (front ? 1 : -1) * Math.sin(t * Math.PI) ** 2 * (front ? bust * 0.71 + 2 * bend : 4 * bend)
        if (front && k > 0 && k < 8) {
          const strain = Math.sin(6 * top + 8 * t + 0.64 * sign) * bend * Math.sin(t * Math.PI) ** 2
          d += 2.6 * strain
          v.light *= 1 + 0.044 * strain
        }
        if (column > 8) {
          const arc = (10 - column) * 0.5
          x = sign * (width + (k === 0 ? 7 : 4) * (1 - arc * arc))
          y = h + (1 - arc * arc) * (k === 0 ? -8 : 6)
          d = lerp(-2, edge, arc)
        }
        v.light *= 1 - 0.28 * t ** 6 * (1 - top) ** 2 - 0.11 * t ** 16
        // Eight rows up the front and back plus four columns across
        // each end form the 24-point loop, starting at the armpit.
        if (column === 8 || (column > 8 && (k === 0 || k === 8))) {
          const step = k === 0 ? 10 - column : k === 8 ? 12 - (10 - column) : k + 2
          socket[sign > 0 ? 1 : 0][front ? step : (sleeveSides - step) % sleeveSides] = { x, y, d }
        }
      } else {
        const inner = r === shoulderRow + 2
        const dip = Math.max(0, c) ** 2
        x = s * (neckW + (inner ? 0 : 20))
        y = (inner ? 513 : 504) - scoop * dip + Math.max(0, -c) * 5
        d = 12 + c * ((front ? neckD : 78) + (inner ? 0 : 6))
        v.light = inner ? 0.74 : 0.99
      }
      v.x = x / 1000
      v.y = y / 1000
      v.d = d / 1000
      if (shell && c > 0.9999) zip.push([v.y, 0.006, 0.003, v.d + 0.001, 0, v.light, v.blend])
    },
    (r, j) => r > cut && r <= shoulderRow && (j % 20 < 2 || j % 20 >= 18),
    sportsPrint(style),
  )

  // The ribbing rolls back into the opening. The last rows widen into
  // the clavicles and disappear inside the RHP1 neck, below its moving jaw.
  // Width offset, depth offset, rise and yarn brightness.
  const band = shell
    ? [
        [0, 0, 0, 0.76],
        [3, 2, 7, 0.94],
        [1, 1, 23, 1],
        [0, 0, 39, 0.94],
        [-2, -2, 42, 0.86],
        [-6, -6, 42, 0.67],
        [-9, -10, 39, 0.52],
        [-14, -15, 6, 0.45],
      ]
    : [
        [0, 0, 0, 0.67],
        [-1, 0, 2, 0.92],
        [-3, -1, 4, 1.08],
        [-12, -7, 8, 0.95],
        [-14, -9, 8, 0.83],
        [-15, -10, 6, 0.59],
        [-15, -11, 3, 0.52],
      ]
  function neckline(c: number, s: number, row: number) {
    const [dw, dd, h, light] = band[row]
    const dip = Math.max(0, c) ** 2
    const x = (neckW + dw) * s
    const d = 12 + c * ((c > 0 ? neckD : 78) + dd)
    const y = 513 + h - scoop * dip + Math.max(0, -c) * 5 - (shell ? h * 0.56 * dip : 0)
    return { x, y, d, light }
  }
  loft(
    bone.spine,
    f.trim,
    sides,
    band.map(() => [0, 0, 0]),
    'none',
    bone.spine,
    (v, c, s, r) => {
      const { x, y, d, light } = neckline(c, s, r)
      v.x = x / 1000
      v.y = y / 1000
      v.d = d / 1000
      v.light = light
      if (r === 2 || r === 3) v.pigment = shell ? f.shirt : f.accent
      if (shell && r > 0 && r < 5 && c > 0.9999) zip.push([v.y, 0.006, 0.003, v.d + 0.001, 0, light])
    },
  )
  loft(
    bone.spine,
    f.skin,
    sides,
    [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    'none',
    bone.head,
    (v, c, s, r) => {
      const rim = neckline(c, s, band.length - 1)
      const dip = Math.max(0, c) ** 2
      const t = r / 3
      const hollow = Math.max(0, c) ** 24
      const clavicle = (dip - 1.6 * hollow) * Math.sin(Math.PI * t)
      v.x = lerp(rim.x, (slim ? 34 : 46) * s, t) / 1000
      v.d = (lerp(rim.d, (slim ? 29 : 22) + c * (slim ? 29 : 44), t) + 3 * clavicle) / 1000
      v.y = (lerp(rim.y, 534, t ** (1.5 + 1.6 * Math.max(0, -c))) + 4 * clavicle) / 1000
      // Match the spine-to-skull transition of the RHP1 shader inside
      // the neck. The outer edge stays sewn to the collar at every tilt.
      v.blend = r === 0 ? 0 : smooth((v.y - 0.495) / 0.085)
      v.light = [0.46, 0.68, 0.67, 0.67][r] * (1 - 0.22 * dip + 0.046 * clavicle)
    },
  )
  if (shell) {
    loft(bone.spine, f.frame, 6, zip, 'none', bone.pelvis)
    const [y, , , d] = zip.at(-1)!
    loft(bone.spine, f.brass, 6, [
      [y - 0.03, 0.005, 0.003, d! + 0.011],
      [y - 0.004, 0.005, 0.004, d! + 0.004],
    ])
  }
  for (const sign of [-1, 1]) {
    const index = sign > 0 ? 1 : 0
    sleeves(loft, style, sign * shoulder, index * sideOffset, socket[index])
  }
}
