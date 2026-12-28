import { Color, Group } from 'three'
import { Surface, X, Z, sides, tau, tint, v } from './geometry'
import { portrait } from './face'
import { braid } from './hair'
import { buildScale } from './fit'
import { lacquer, shield, type Finishes } from './finishes'
import type { RiderStyle } from './index'
import { ink, white } from './kit'

function helmet(parent: Group, paint: string) {
  const shell = new Surface(),
    foam = new Surface()
  // Transverse profiles from the brow to the tapered tail.
  const guides = [
    [-0.142, 0.022, 0.013, 0.067],
    [-0.136, 0.064, 0.035, 0.057],
    [-0.124, 0.083, 0.061, 0.05],
    [-0.102, 0.098, 0.079, 0.045],
    [-0.074, 0.108, 0.096, 0.039],
    [-0.036, 0.113, 0.11, 0.033],
    [0, 0.115, 0.118, 0.027],
    [0.04, 0.113, 0.12, 0.021],
    [0.079, 0.106, 0.114, 0.017],
    [0.113, 0.093, 0.101, 0.01],
    [0.137, 0.075, 0.09, 0.003],
    [0.15, 0.059, 0.073, -0.003],
    [0.157, 0.044, 0.058, 0.001],
    [0.16, 0.025, 0.038, 0.009],
  ]
  // Round the silhouette while preserving the original vent layout.
  const stations = guides.flatMap((row, i) => {
    if (!i || i >= guides.length - 2) return [row]
    const mid = row.map(
      (x, j) => (9 * (x + guides[i + 1][j]) - guides[i - 1][j] - guides[i + 2][j]) / 16,
    )
    return [row, mid]
  })
  function crown(i: number, angle: number, inset: number) {
    const [z, w, h, y] = stations[i]
    return v(Math.sin(angle) * (w - inset), y + Math.cos(angle) * (h - inset), z)
  }
  foam.grid(20, stations.length, (u, i) => crown(i, (u - 0.5) * Math.PI, 0.014), 0x0b0d12, false, true)
  const spans = [-1.57, -1.035, -0.603, -0.188, 0.188, 0.603, 1.035, 1.57]
  for (let k = 0; k < 7; k++) {
    function vent(i: number, j: number) {
      if (j === 0 || j === 7 || i === 0 || i === stations.length - 1) return 0
      const factor = Math.min(1, i / 3, (stations.length - 1 - i) / 3)
      const close = j === 1 || j === 6 ? 6 : j === 2 || j === 5 ? 7 : 8
      return 0.082 * factor * Math.min(1, Math.abs(i - 2 * close) / 2)
    }
    const edge = (i: number, j: number) => spans[k + j] + (j ? -1 : 1) * vent(i, k + j)
    shell.grid(
      8,
      stations.length,
      (u, i) => {
        const a = edge(i, 0) * (1 - u) + edge(i, 1) * u
        return crown(i, a, 0.0025 * Math.abs(2 * u - 1) ** 5)
      },
      (u, i) =>
        tint(paint, (1 - 0.24 * Math.abs(2 * u - 1) ** 6) * (i === stations.length - 2 ? 0.74 : 1)),
      false,
      true,
    )
    for (const j of [0, 1]) {
      shell.grid(
        1,
        stations.length,
        (u, i) => crown(i, edge(i, j), 0.0025 + u * 0.013),
        (u) => tint(paint, 0.66 - 0.46 * u),
        false,
        j === 1,
      )
    }
  }
  for (const i of [0, stations.length - 1]) {
    const [z, w, , y] = stations[i]
    shell.grid(
      24,
      3,
      (u, j) => {
        const along = Math.sin((u - 0.5) * Math.PI)
        if (j === 2) return crown(i, (u - 0.5) * Math.PI, 0.001)
        const reach = 1 - along * along
        return v(along * (w - 0.001), y + 0.005 * j * reach, z + reach * (i === 0 ? -0.004 : 0.003))
      },
      paint,
      false,
      i === 0,
    )
  }
  // Rim, tail retention dial, reflective chevrons.
  const contrast = new Color(paint).g > 0.38 ? ink : white
  for (const s of sides) {
    const lip = stations.map(([z, w, , y]) => v(s * (w - 0.009), y, z))
    foam.tube(lip, 0.007, 0x1b1b20, 8)
    foam.tube(
      [
        v(s * 0.09, 0.02, 0.057),
        v(s * 0.078, -0.017, 0.09),
        v(s * 0.04, -0.026, 0.108),
        v(0, -0.029, 0.11),
      ],
      0.006,
      ink,
      8,
      1.6,
    )
    const stripe = stations.slice(4, 19).map(([z, w, , y]) => v(s * (w - 0.0011), y + 0.013, z))
    shell.tube(stripe, 0.00115, tint(paint, 0.48), 5)
    for (let i = 0; i < 3; i++) {
      const z = -0.051 + 0.012 * i
      shell.tube(
        [v(s * (0.11 + i * 0.001), 0.061, z), v(s * (0.111 + i * 0.001), 0.057, z + 0.006)],
        0.0016,
        contrast,
        6,
      )
    }
    shell.tube(
      [v(0.014 * s, 0.022, 0.16), v(0.034 * s, 0.03, 0.159), v(0.048 * s, 0.037, 0.155)],
      0.0022,
      contrast,
      6,
    )
    shell.tube(
      [v(0.017 * s, 0.014, 0.16), v(0.035 * s, 0.022, 0.159), v(0.044 * s, 0.026, 0.157)],
      0.00145,
      0xf5622b,
      6,
    )
    foam.tube(
      [v(s * 0.074, -0.019, 0.089), v(s * 0.052, -0.026, 0.108), v(s * 0.024, -0.028, 0.114)],
      0.0032,
      0x41434b,
      6,
    )
    foam.line(v(s * 0.057, -0.02, 0.105), v(s * 0.058, -0.02, 0.11), 0.0025, 0x8e9198, 8)
  }
  foam.line(v(0, -0.028, 0.105), v(0, -0.028, 0.124), 0.017, 0x17181c, 16)
  foam.line(v(0, -0.028, 0.124), v(0, -0.028, 0.125), 0.012, 0x4b4d51, 20)
  foam.line(v(0, -0.028, 0.125), v(0, -0.028, 0.126), 0.009, ink, 18)
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18
    const base = v(0.017 * Math.cos(a), -0.028 + 0.017 * Math.sin(a), 0.115)
    foam.line(base, base.clone().addScaledVector(Z, 0.008), 0.0011, 0x41434b, 5)
  }
  shell.line(v(-0.004, -0.027, 0.126), v(0.004, -0.027, 0.126), 0.0013, white, 6)
  foam.oval(v(0, 0.059, -0.112), 0.066, 0.013, 0.026, 0x15161a, 12, 6)
  foam.oval(v(0, 0.034, 0.105), 0.078, 0.049, 0.048, 0x15161a, 16, 6)
  foam.oval(v(0, 0.055, -0.015), 0.102, 0.058, 0.116, 0x181a20, 16, 6)
  foam.oval(v(0, 0.027, 0.137), 0.051, 0.032, 0.022, paint)
  foam.standard(parent, 'Helmet liner and retention system', 0.84)
  shell.mesh(parent, 'Vented road helmet', lacquer(0.36, 0.1))
}

export function* head(parent: Group, style: RiderStyle, materials: Finishes) {
  const group = new Group()
  group.name = 'Head'
  parent.add(group)
  const frames = new Surface(),
    lenses = new Surface()
  const woman = style.athlete === 'woman'
  portrait(style.skin, style.athlete).mesh(group, 'Face and ears', materials.skin)
  yield
  for (const s of sides) {
    const p = (x: number, y: number, z: number) => v(s * x, y, z)
    const strap = p(0.069, -0.067, 0.004)
    frames.tube(
      [
        p(0.09, 0.046, -0.034),
        p(0.079, -0.027, -0.023),
        strap,
        p(0.081, -0.027, 0.047),
        p(0.092, 0.025, 0.06),
      ],
      0.0026,
      ink,
      8,
      2.1,
      X,
      0.65,
    )
    frames.tube(
      woman
        ? [strap, p(0.049, -0.088, -0.008), p(0.031, -0.1, -0.018), p(0, -0.106, -0.028)]
        : [strap, p(0.055, -0.092, -0.008), p(0.035, -0.106, -0.018), p(0, -0.112, -0.028)],
      0.0035,
      ink,
      8,
      1.7,
      X,
      0.7,
    )
    frames.tube(
      [p(0.071, -0.06, 0.004), strap, p(0.065, -0.073, 0.003)],
      0.0046,
      0x353942,
      8,
      1.55,
      X,
      0.63,
    )
    frames.line(p(0.07, -0.066, 0.003), p(0.075, -0.066, 0.003), 0.002, 0xb7bdc2, 8)
    // Moulded temples, hinge pins and a rubber nose saddle.
    frames.tube(
      [
        p(0.088, 0.012, -0.066),
        p(0.09, 0.011, -0.051),
        p(0.087, 0.009, -0.027),
        p(0.087, 0.013, 0.012),
        p(0.077, -0.004, 0.034),
      ],
      [0.006, 0.005, 0.0046, 0.0036, 0.0033],
      white,
      10,
      1.45,
      X,
      0.72,
    )
    frames.tube(
      [p(0.094, 0.011, -0.058), p(0.094, 0.011, -0.05), p(0.092, 0.011, -0.039)],
      0.0019,
      ink,
      6,
    )
    frames.line(p(0.094, 0.011, -0.056), p(0.096, 0.011, -0.056), 0.0014, 0xaab3bd, 8)
    frames.tube(
      [p(0.013, -0.033, -0.108), p(0.008, -0.022, -0.11), p(0, -0.016, -0.113)],
      0.0025,
      ink,
      7,
    )
  }
  function lens(u: number, t: number) {
    const f = u * 2 - 1,
      r = Math.abs(f)
    const rise = 0.019 * Math.exp(-((r / 0.126) ** 2))
    const y = -0.036 + 0.062 * t + 0.018 * r ** 6 + rise * (1 - t)
    const x = f * (0.084 + 0.008 * t - 0.004 * t ** 12)
    return v(x, y, -0.116 + 0.054 * r * r - 0.003 * t - 0.005 * Math.sin(t * Math.PI))
  }
  // The curved shield carries a blue interference tint under its mirror.
  const tones = [
    0x142143, 0x0b2548, 0x064769, 0x067ca1, 0x20b2bf, 0x58d9dc, 0x298fc3, 0x165ca1, 0x142b55,
  ]
  lenses.grid(
    48,
    tones.length,
    (u, j) => lens(u, j / 8),
    (u, j) => tint(tones[j], 1 - 0.48 * Math.abs(2 * u - 1) ** 5),
    false,
    true,
  )
  const edge = (t: number) => Array.from({ length: 49 }, (_, i) => lens(i / 48, t))
  frames.tube(edge(1), 0.0032, white, 8)
  frames.tube(edge(0), 0.00086, 0x253750, 5)
  for (const u of [0, 1]) {
    const p = (t: number) => lens(u, t)
    frames.tube([p(0.05), p(0.45), p(0.74), p(1)], [0.0009, 0.0012, 0.0038, 0.004], white, 7)
  }
  frames.standard(group, 'Straps and eyewear', 0.44, 0.06)
  lenses.mesh(group, 'Mirrored shield', shield())
  const cap = new Group()
  cap.position.y = -0.002
  cap.scale.set(0.981, 0.97, 0.972)
  group.add(cap)
  yield
  helmet(cap, style.helmet)
  yield
  return { helmet: group, moveBraid: woman ? braid(group, buildScale[style.build]) : undefined }
}
