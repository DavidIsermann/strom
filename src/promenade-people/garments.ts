import { shirtPrint } from './atlas'
import type { Loft, Ring } from './loft'
import { bone } from './rig'
import { fabric as f } from './wardrobe'

// Dropped hems and collar trims follow the same deformation as the shirt.
// Bind the lower part to the pelvis so it doesn't swim through the belt.
export function top(loft: Loft, style: number, close: boolean) {
  const slim = style % 2 === 1
  const shell = style === 2
  const tank = style === 3
  const hem = [0.049, 0.07, 0.025, 0.105][style]
  const waist = shell ? 0.177 : slim ? 0.142 : 0.161
  const width = shell ? 0.199 : slim ? 0.174 : 0.19
  const ease = shell ? 0.015 : 0
  const shoulder = tank ? 0.162 : shell ? 0.21 : 0.197
  const neckline = [0.022, 0.043, 0.009, 0.049][style]
  const sections: Ring[] = [
    [hem, width, 0.133 + ease, -0.005, 0, 0.58, 1],
    [hem + 0.009, width + 0.002, 0.135 + ease, -0.005, 0, 0.85, 1],
    [hem + 0.02, width, 0.133 + ease, -0.005, 0, 1, 0.9],
    [hem + 0.041, width - 0.007, 0.125 + ease, -0.004, 0, 0.88, 0.75],
    [hem + 0.058, width - 0.005, 0.13 + ease, -0.003, 0, 1, 0.64],
    [0.181, waist + 0.005, 0.117 + ease, 0.002, 0, 0.85, 0.41],
    [0.2, waist + 0.004, 0.12 + ease, 0.003, 0, 1, 0.32],
    [0.219, waist, 0.114 + ease, 0.003, 0, 0.9, 0.2],
    [0.258, waist + 0.004, 0.117 + ease, 0.005, 0, 1, 0.09],
    [0.292, waist + 0.01, 0.12 + ease, 0.006],
    [0.333, slim ? 0.165 : 0.178 + ease, slim ? 0.132 : 0.125 + ease, slim ? 0.016 : 0.009],
    [0.363, slim ? 0.171 : 0.183 + ease, slim ? 0.135 : 0.127 + ease, slim ? 0.016 : 0.011],
    [0.397, tank ? 0.166 : 0.187 + ease, 0.127 + ease, 0.006],
    [0.431, shoulder, 0.119 + ease, 0.001],
    [0.459, shoulder, 0.108 + ease, -0.002],
    [0.481, shoulder - 0.011, 0.096 + ease, -0.002],
    [0.501, tank ? 0.133 : 0.157, 0.088 + ease, 0.001],
    [0.516, 0.108, 0.082, 0.007],
    [0.525, 0.088, 0.079, 0.012, 0, 0.79],
  ]
  const shirt = close
    ? sections
    : [sections[0], sections[5], sections[8], sections[11], sections[14], sections[16], sections[18]]
  const zip: Ring[] = []
  loft(
    bone.spine,
    f.shirt,
    close ? 20 : 12,
    shirt,
    close ? 'base' : 'both',
    bone.pelvis,
    (v, c, s, r) => {
      if (v.y < 0.24) {
        // Gather the waist asymmetrically into two sets of diagonal folds.
        const crease = Math.sin(s * 13 + c * 5 + r * 0.51 + style * 1.8)
        v.y += 0.006 * s + 0.004 * Math.sin(6 * s + c * 3 + style) + (r > 2 ? 0.008 * s * c : 0)
        v.d += 0.0048 * crease * c
        v.x += 0.003 * crease * s
        v.light *= 0.97 + 0.105 * crease
      }
      const underarm = Math.abs(s) ** 6 * Math.max(0, 1 - ((v.y - 0.382) / 0.101) ** 2)
      v.light *= 1 - 0.38 * underarm
      v.d += 0.018 * c * s * s
      if (slim && v.y > 0.3 && v.y < 0.4) v.d += Math.max(0, c) * (0.01 * s * s - 0.004 * c ** 16)
      if (r >= shirt.length - 3) {
        v.y -= Math.max(0, c) ** 3 * neckline * (r === shirt.length - 3 ? 0.75 : 1)
        if (r === shirt.length - 3) v.y -= 0.007 * s * s
      }
      if (close && shell && c > 0.999) zip.push([v.y, 0.008, 0.004, v.d + 0.002, 0, v.light, v.blend])
    },
    undefined,
    shirtPrint,
  )
  if (!close) return
  const collar: Ring[] = [
    [0.517, 0.108, 0.084, 0.007, 0, 0.77],
    [0.526, 0.096, 0.082, 0.012],
    [0.533, 0.082, 0.074, 0.016],
    [0.531, 0.061, 0.062, 0.019, 0, 0.69],
  ]
  loft(
    bone.spine,
    f.trim,
    20,
    shell
      ? [
          [0.512, 0.112, 0.098, 0.009, 0, 0.72],
          [0.544, 0.102, 0.101, 0.015],
          [0.568, 0.106, 0.099, 0.015],
          [0.57, 0.083, 0.08, 0.015, 0, 0.8],
          [0.528, 0.07, 0.065, 0.016, 0, 0.53],
        ]
      : collar,
    'top',
    bone.spine,
    (v, c, s, r) => {
      v.y -= Math.max(0, c) ** 3 * (shell ? 0.044 : neckline)
      if (shell && r === 2) v.pigment = f.accent
    },
  )
  if (shell) {
    loft(bone.spine, f.frame, 6, zip, 'none', bone.pelvis)
    loft(bone.spine, f.brass, 6, [
      [0.457, 0.007, 0.006, 0.131],
      [0.487, 0.006, 0.006, 0.118],
    ])
  }
}
