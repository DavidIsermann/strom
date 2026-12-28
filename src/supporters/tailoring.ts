import { smooth } from '../promenade-people/gait'
import type { createLoft, Loft } from '../promenade-people/loft'
import { body } from '../promenade-people/model'
import { bone, cap, fingers, pack, phone, shoulder, sideOffset, watch } from '../promenade-people/rig'
import { fabric as f } from '../promenade-people/wardrobe'
import { badge, jersey, knit, type Kit } from './print'

// The handle crosses the palm along local Z. Curve each fingertip back
// towards the thumb around the 16 mm radius of the pole or rolled scarf.
function curled(loft: Loft, sign: number, d: number) {
  const hand = bone.hand + (sign > 0 ? sideOffset : 0)
  const arc = [-3.65, -3.48, -3.16, -2.52, -1.84, -1.22, -0.57, -0.04, 0.32]
  loft(
    hand,
    f.skin,
    7,
    arc.map(() => [0, 0, 0]),
    'base',
    hand,
    (v, c, s, r) => {
      const theta = arc[r] + (d < -0.02 ? 0.33 * (1 - r / 8) : 0)
      const radius = r === 0 ? 0.004 : r === 1 ? 0.007 : 0.0095
      const reach = 0.024 + sign * s * radius
      v.x = sign * (shoulder + reach * Math.cos(theta))
      v.y = -0.157 + reach * Math.sin(theta)
      v.d = d + c * radius
      v.light = 0.94 - 0.18 * c * c + 0.07 * Math.cos(theta)
    },
  )
}

export function matchCut(loft: Loft, kit: Kit, cut: number) {
  const print = jersey(kit)
  const slim = cut === 1
  // The home shirt and terrace shirt have full-length trousers, but a short
  // sleeve like the retro cut. Use the sewn tee neckline for all three.
  const trouser = (joint: number) =>
    joint === bone.thigh ||
    joint === bone.shin ||
    joint === bone.thigh + sideOffset ||
    joint === bone.shin + sideOffset
  body(
    (joint, dye, n, rings, ends, other, shape, omit, chart) => {
      if (joint === bone.cup || joint === watch || joint === phone || joint === pack) return
      if (cut === 2 && trouser(joint)) return
      const digit = joint === fingers || joint === fingers + 1
      const palm = joint === bone.hand || joint === bone.hand + sideOffset
      const sign = joint === fingers || joint === bone.hand ? -1 : 1
      const holding = kit === 'terrace' || (kit === 'classic' && sign > 0)
      if (digit) {
        const [tip, , , d = 0, x] = rings[0]
        if (holding) return curled(loft, sign, d)
        // Round the fingertips and let the splayed ends separate on a wave.
        const spread = d * 1.24
        loft(
          joint,
          dye,
          7,
          [
            [tip, 0.004, 0.004, spread, x, 0.82],
            [tip + 0.003, 0.007, 0.007, spread, x],
            [tip + 0.01, 0.008, 0.008, spread, x],
            [-0.194, 0.009, 0.009, d * 1.09, sign * (shoulder - 0.003)],
            [-0.156, 0.011, 0.011, d, sign * shoulder],
          ],
          'base',
        )
        return
      }
      if (palm && other === undefined) {
        // Oppose the thumb across the fingers when the palm is closed.
        const x = sign * shoulder
        loft(joint, dye, 8, [
          [holding ? -0.161 : -0.18, 0.005, 0.006, 0.04, x - sign * 0.031],
          [holding ? -0.155 : -0.175, 0.01, 0.01, 0.04, x - sign * 0.03],
          [holding ? -0.142 : -0.151, 0.013, 0.013, 0.041, x - sign * 0.02],
          [-0.127, 0.016, 0.016, 0.036, x - sign * 0.011],
          [-0.108, 0.008, 0.01, 0.022, x],
        ])
        return
      }
      const shirt = dye === f.shirt
      loft(
        joint,
        dye,
        n,
        rings,
        ends,
        other,
        (v, c, s, r) => {
          shape?.(v, c, s, r)
          if (palm && holding) v.x += sign * 0.016 * smooth((-0.09 - v.y) / 0.063)
          if (shirt) {
            // Drop the hem over the waistband while keeping the original folds.
            const hem = 1 - smooth((v.y - (slim ? 0.08 : 0.063)) / 0.11)
            v.x += (slim ? 0.021 : 0.009) * s * hem
            v.d += ((slim ? 0.022 : 0.017) * c - 0.003) * hem
            v.y -= (slim ? 0.051 : 0.033) * hem
          } else if (v.pigment === f.accent) v.pigment = f.trim
        },
        omit,
        shirt ? print : chart && knit,
      )
    },
    2,
    slim ? 1 : 0,
    undefined,
    true,
  )

  if (cut === 2) {
    body(
      (joint, ...section) => {
        if (trouser(joint)) loft(joint, ...section)
      },
      2,
      cut,
      { hair: 0 },
      true,
    )
  }
}

export function fanCap({ loft, panel }: ReturnType<typeof createLoft>) {
  loft(
    cap,
    f.sleeve,
    32,
    [
      [0.685, 0.068, 0.084, 0.035, 0, 0.35],
      [0.681, 0.09, 0.112, 0.035, 0, 0.52],
      [0.682, 0.097, 0.121, 0.035],
      [0.69, 0.098, 0.122, 0.035],
      [0.693, 0.097, 0.121, 0.035],
      [0.728, 0.094, 0.118, 0.035],
      [0.757, 0.083, 0.103, 0.034],
      [0.778, 0.064, 0.08, 0.032],
      [0.791, 0.038, 0.05, 0.031],
      [0.798, 0.009, 0.012, 0.03],
    ],
    'top',
    cap,
    (v, c, s, r) => {
      v.y += c * 0.008
      if (r === 2 || r === 3) v.pigment = f.trim
      v.light *= 1 - 0.17 * Math.cos(4 * Math.atan2(s, c)) ** 8
    },
  )
  loft(cap, f.trim, 10, [
    [0.796, 0.012, 0.012, 0.03],
    [0.802, 0.011, 0.011, 0.03],
    [0.805, 0.006, 0.006, 0.03],
  ])
  // Match the arc of the two crown sections above the visor.
  const tab = [
    [0.698, 0.096, 0.156],
    [0.713, 0.095, 0.154],
    [0.728, 0.094, 0.153],
    [0.741, 0.089, 0.146],
  ]
  panel(cap, cap, f.accent, 8, 3, (u, v) => {
    const theta = (0.5 - u) * 0.58
    const [y, r, d] = tab[Math.round(v * 3)]
    return [
      r * Math.sin(theta),
      y + 0.008 * Math.cos(theta),
      -0.037 - (d - 0.035) * Math.cos(theta),
      ...badge(u, v),
    ]
  })
  loft(
    cap,
    f.trim,
    28,
    [
      [0.699, 0.088, 0.067, 0.15, 0, 0.44],
      [0.701, 0.089, 0.068, 0.15],
      [0.706, 0.089, 0.068, 0.15],
      [0.708, 0.088, 0.067, 0.15],
    ],
    'both',
    cap,
    (v, c, s, r) => {
      v.y -= 0.018 * s * s + 0.008 * c
      if (r > 1) v.pigment = f.sleeve
    },
  )
}

export function sunglasses(loft: Loft, kit: Kit) {
  for (const sign of [-1, 1]) {
    loft(
      bone.glasses,
      f.lens,
      16,
      [
        [0.631, 0.016, 0.004, 0.143, sign * 0.039, 0.55],
        [0.636, 0.026, 0.005, 0.143, sign * 0.039],
        [0.662, 0.034, 0.005, 0.143, sign * 0.039, 1.68],
        [0.667, 0.034, 0.006, 0.143, sign * 0.039],
        [0.672, 0.032, 0.006, 0.143, sign * 0.039],
      ],
      'both',
      bone.glasses,
      (v, c, s, r) => {
        v.d -= (v.x - sign * 0.039) * sign * 0.39 + 0.004 * s * s
        if (r >= 3) v.pigment = f.frame
      },
    )
    loft(
      bone.glasses,
      f.frame,
      8,
      [
        [0.658, 0.004, 0.06, 0.07, 0.076 * sign],
        [0.665, 0.004, 0.061, 0.07, 0.076 * sign],
      ],
      'both',
      bone.glasses,
      (v, c) => {
        v.x -= sign * c * 0.008
        if (kit === 'away') v.x -= sign * 0.017 * Math.max(0, -c)
        v.y += 0.005 * c
      },
    )
  }
  loft(bone.glasses, f.frame, 8, [
    [0.659, 0.017, 0.004, 0.154],
    [0.666, 0.017, 0.004, 0.154],
  ])
}
