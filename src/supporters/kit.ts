import { createLoft, type Loft, type Ring } from '../promenade-people/loft'
import { body, type Detail } from '../promenade-people/model'
import { bone, cap, shoulder, sideOffset, watch } from '../promenade-people/rig'
import { fabric as f } from '../promenade-people/wardrobe'
import { jersey, type Kit } from './print'
import { fanCap, matchCut, sunglasses } from './tailoring'
import { blendCollar } from './complexion'

type Cloth = ReturnType<typeof createLoft>

// Reuse the two accessory transforms in the promenade skeleton. On match day
// they carry the grip and the free end of the cloth instead of a cup and watch.
export const grip = bone.cup
export const loose = watch
export const handSpan = 0.486

function tassels(loft: Loft, joint: number, x: number, y: number, d: number, width: number) {
  for (let i = -3; i <= 3; i++) {
    const u = x + (width * i) / 7
    loft(
      joint,
      i % 2 ? f.sole : f.coffee,
      3,
      [
        [y - 0.037 - 0.01 * Math.cos(i * 3), 0.004, 0.004, d + i * 0.002, u + i * 0.002],
        [y + 0.006, 0.006, 0.004, d, u],
      ],
      'base',
    )
  }
}

function raised({ loft, panel }: Cloth, detail: Detail) {
  const columns = [8, 16, 32][detail]
  for (const side of [-1, 1]) {
    panel(grip, loose, f.accent, columns, detail + 1, (s, t) => {
      const x = side * (s - 0.5) * 1.23
      const u = Math.abs(x) / handSpan
      const droop = Math.max(0, u - 1)
      const crease = Math.cos(15 * x + 1.2 * t)
      const y = 0.155 * (t - 0.5) - 0.033 * (1 - u * u) - 0.35 * droop
      const z = 0.016 * crease + side * 0.004 + x * 0.013 + droop * 0.08
      return [
        x,
        y,
        z,
        (8 + 496 * s) / 512,
        (815 + 72 * t) / 1024,
        Math.abs(1 - u) * 0.6,
        0.93 + 0.07 * crease,
      ]
    })
    if (detail === 2) {
      // Short fringing continuing the folded ends of the scarf.
      for (let i = -4; i <= 4; i++) {
        const y = i * 0.016 - 0.073
        loft(grip, i % 2 ? f.coffee : f.sole, 3, [
          [y - 0.033, 0.005, 0.004, -0.02, side * (0.65 + 0.006 * Math.cos(i))],
          [y + 0.005, 0.007, 0.006, -0.01, side * 0.611],
        ])
      }
    }
  }
}

function flag({ loft, panel }: Cloth, detail: Detail) {
  loft(grip, f.sole, detail ? 7 : 4, [
    [-0.145, 0.011, 0.011],
    [0.83, 0.009, 0.009],
  ])
  if (detail) {
    loft(grip, f.coffee, 7, [
      [0.819, 0.016, 0.016],
      [0.843, 0.018, 0.018],
      [0.851, 0.01, 0.01],
    ])
    loft(grip, f.frame, 6, [
      [-0.151, 0.016, 0.016],
      [0.073, 0.015, 0.015],
    ])
  }
  for (const side of [-1, 1]) {
    panel(grip, loose, f.accent, [4, 8, 16][detail], detail * 2 + 1, (s, t) => {
      const r = side > 0 ? s : 1 - s
      const wave = Math.sin(9 * r - 1.4 * t)
      return [
        r * 0.56,
        0.482 + t * 0.328 - r * (0.035 - 0.018 * wave),
        0.041 * wave * r + 0.002 * side,
        (7 + s * 226) / 512,
        (901 + 114 * t) / 1024,
        r * r,
        0.94 + 0.06 * wave,
      ]
    })
  }
}

function scarf({ loft, panel }: Cloth, detail: Detail, short: boolean) {
  const n = [6, 10, 16][detail]
  loft(
    bone.spine,
    f.coffee,
    n,
    [
      [0.49, 0.118, 0.105, 0.018, 0, 0.75],
      [0.522, 0.125, 0.111, 0.019],
      [0.559, 0.096, 0.092, 0.022],
    ],
    'top',
    bone.spine,
    (p, c, s) => {
      p.y -= 0.035 * Math.max(c, 0) + 0.01 * s
    },
  )
  if (detail) {
    loft(
      bone.spine,
      f.sole,
      n,
      [
        [0.516, 0.127, 0.114, 0.019],
        [0.53, 0.121, 0.111, 0.019],
      ],
      'none',
      bone.spine,
      (p, c, s) => {
        p.y -= 0.035 * Math.max(c, 0) + 0.01 * s
      },
    )
  }

  for (const sign of [-1, 1]) {
    const length = (short ? 0.34 : 0.444) + sign * 0.037
    const end = 0.515 - length
    const x = sign * (short ? 0.098 : 0.083)
    const cols = [1, 2, 5][detail]
    for (const side of [-1, 1]) {
      panel(bone.spine, grip, f.accent, cols, [3, 5, 10][detail], (s, t) => {
        const across = (s - 0.5) * side
        const fold = Math.sin(12 * across + sign * 3 * t)
        const y = end + length * t
        // Roll the upper end into the wrap instead of leaving a cut edge
        // standing proud of the shoulder when the wearer turns sideways.
        const tuck = t ** 6
        const freeX = x + 0.093 * across + 0.012 * Math.sin(t * 5 + sign)
        const rimX = sign * 0.062 + 0.068 * across
        const rimDepth = 0.019 + 0.088 * Math.sqrt(1 - (rimX / 0.115) ** 2)
        const d = 0.164 + 0.009 * fold - 0.045 * across * sign * t
        return [
          freeX + tuck * (rimX - freeX),
          y + 0.013 * across * sign,
          -d - tuck * (rimDepth - d) + side * 0.004,
          (258 + s * 124) / 512,
          (898 + t * 123) / 1024,
          (1 - t) ** 2,
          0.92 + 0.08 * fold,
        ]
      })
    }
    if (detail === 2) tassels(loft, grip, x + 0.01 * sign, end, 0.164, 0.092)
  }
}

function finishing(loft: Loft, kit: Kit, cut: number) {
  for (const sign of [-1, 1]) {
    const arm = bone.arm + (sign > 0 ? sideOffset : 0)
    const x = sign * shoulder
    const edge = [0.299, 0.356, 0.224][cut]
    const cuff: Ring[] = [
      [edge - 0.006, 0.061, 0.069, 0, x],
      [edge + 0.01, 0.064, 0.072, 0, x],
      [edge + 0.016, 0.064, 0.072, 0, x],
    ]
    loft(arm, f.trim, 10, cuff, 'base')
    loft(
      arm,
      f.sleeve,
      10,
      [
        [edge + 0.015, 0.064, 0.072, 0, x],
        [edge + 0.022, 0.065, 0.073, 0, x],
      ],
      'none',
    )
    if (kit === 'classic' || kit === 'retro') {
      // Two stripes of face paint, following the cheekbone.
      for (let i = 0; i < 2; i++) {
        loft(
          bone.head,
          i ? f.coffee : f.sole,
          6,
          [
            [0.625 + i * 0.007, 0.013, 0.004, 0.112, 0.053 * sign],
            [0.632 + i * 0.007, 0.013, 0.004, 0.112, 0.053 * sign],
          ],
          'both',
          bone.head,
          (v, _c, s) => {
            v.y += sign * s * 0.004
            v.d -= sign * s * 0.011
          },
        )
      }
    }
  }
  if (kit === 'home') {
    loft(
      cap,
      f.trim,
      10,
      [
        [0.703, 0.103, 0.133, 0.031],
        [0.712, 0.104, 0.134, 0.031],
      ],
      'none',
      cap,
      (v, c) => {
        v.y += c * 0.012
      },
    )
    loft(cap, f.trim, 6, [
      [0.813, 0.014, 0.014, 0.036],
      [0.823, 0.009, 0.009, 0.036],
    ])
  }
  if (kit === 'terrace') {
    // Close beard, lifted corners of the mouth and a glimpse of teeth.
    loft(
      bone.head,
      f.hair,
      14,
      [
        [0.538, 0.028, 0.044, 0.083, 0, 0.64],
        [0.555, 0.053, 0.07, 0.073],
        [0.575, 0.065, 0.08, 0.062],
        [0.601, 0.075, 0.09, 0.049],
      ],
      'base',
      bone.head,
      (v, c, s, r) => {
        v.y += Math.max(-c, 0) * (0.615 - v.y)
        if (r === 3) v.y += 0.043 * s * s - 0.027 * Math.max(c, 0) ** 9
        v.light *= 0.79 + 0.1 * Math.sin(s * 13 + r)
      },
    )
    for (const teeth of [false, true]) {
      loft(
        bone.head,
        teeth ? f.sole : f.frame,
        10,
        [
          [teeth ? 0.591 : 0.584, 0.015, 0.003, teeth ? 0.141 : 0.139],
          [0.595, teeth ? 0.02 : 0.025, 0.003, teeth ? 0.141 : 0.139],
        ],
        'both',
        bone.head,
        (v, _c, s) => {
          v.y += 0.004 * s * s
          v.d -= 0.005 * s * s
        },
      )
    }
  }
}

function wristband(loft: Loft, kit: Kit) {
  if (kit === 'retro' || kit === 'classic') {
    const forearm = bone.elbow + sideOffset
    // Knitted wristband.
    loft(forearm, f.coffee, 8, [
      [-0.071, 0.033, 0.038, 0, shoulder],
      [-0.036, 0.036, 0.041, 0, shoulder],
    ])
    loft(
      forearm,
      f.sole,
      8,
      [
        [-0.058, 0.036, 0.041, 0, shoulder],
        [-0.049, 0.037, 0.042, 0, shoulder],
      ],
      'none',
    )
  }
}

// Keep the procedural head at 17–42 m. The profile, lips and dark lenses
// still read at a few pixels across, without sampling a portrait page.
function middle(loft: Loft, kit: Kit) {
  loft(bone.head, f.skin, 5, [
    [0.613, 0.012, 0.01, 0.134, 0, 0.73],
    [0.625, 0.016, 0.016, 0.138],
    [0.666, 0.009, 0.009, 0.125],
  ])
  loft(bone.head, f.lip, 6, [
    [0.583, 0.013, 0.005, 0.128],
    [0.591, 0.023, 0.006, 0.126],
  ])
  for (const sign of [-1, 1]) {
    loft(bone.head, f.skin, 4, [
      [0.605, 0.008, 0.01, 0.019, 0.074 * sign],
      [0.648, 0.014, 0.015, 0.015, 0.077 * sign],
    ])
    if (kit === 'classic' || kit === 'terrace') continue
    loft(
      bone.glasses,
      f.lens,
      5,
      [
        [0.635, 0.025, 0.008, 0.139, 0.038 * sign],
        [0.671, 0.035, 0.008, 0.139, 0.038 * sign],
      ],
      'both',
      bone.glasses,
      (v) => {
        v.d -= 0.4 * (sign * v.x - 0.038)
      },
    )
  }
  if (kit === 'classic')
    loft(bone.head, f.hair, 5, [
      [0.423, 0.024, 0.021, -0.141],
      [0.559, 0.046, 0.039, -0.124],
      [0.682, 0.026, 0.043, -0.084],
    ])
}

export function matchKit(kit: Kit, detail: Detail, portrait = false) {
  const cloth = createLoft(true)
  const cut = kit === 'classic' || kit === 'away' ? 1 : kit === 'retro' ? 0 : 2
  const hair = { home: 0, away: 1, terrace: 2, classic: 3, retro: 2 }[kit]
  if (detail === 2 && portrait) {
    matchCut(cloth.loft, kit, cut)
    if (kit === 'home') fanCap(cloth)
    if (kit !== 'terrace' && kit !== 'classic') sunglasses(cloth.loft, kit)
  } else {
    // At medium distance the jeans continue the six-sided thigh into the calf.
    const section: Loft = (joint, dye, sides, ...args) =>
      cloth.loft(joint, dye, detail === 1 && cut === 2 && dye === f.calf ? 6 : sides, ...args)
    body(section, detail, detail ? cut : 0, { hair, print: jersey(kit) })
    if (detail === 1) middle(cloth.loft, kit)
  }
  if (kit === 'terrace') raised(cloth, detail)
  else if (kit === 'classic') flag(cloth, detail)
  else if (kit !== 'home') scarf(cloth, detail, kit === 'retro')
  if (detail === 2) {
    if (!portrait) finishing(cloth.loft, kit, cut)
    wristband(cloth.loft, kit)
  }
  const mesh = cloth.build()
  if (portrait && detail === 2) blendCollar(mesh)
  return mesh
}
