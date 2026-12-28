import { DoubleSide, Group, MeshPhysicalMaterial } from 'three'
import { dress, palette } from './artwork'
import { armScale, buildScale, fittedPanel, panelWidth } from './fit'
import { Surface, horizontal, mix, sides, tau, tint, v } from './geometry'
import type { Profile } from './geometry'
import type { RiderStyle } from './index'
import { printUV } from './print'
import { sleeve, sleeveSegments } from './sleeve'

export const ink = 0x20232e
export const bib = 0x292d39
export const white = 0xf2f1e9
export const lean = -0.939

export function torso(
  parent: Group,
  style: RiderStyle,
  preview = false,
  print?: Uint8Array<ArrayBuffer>,
) {
  const scale = buildScale[style.build]
  const fitted = style.athlete === 'woman'
  const club = style.kit === 'club'
  const panel = new Surface()
  const colors = palette(style)
  const pattern: Profile[] = [
    [0.078, 0.156, 0.115, 0.014],
    [0.081, 0.157, 0.116, 0.014],
    [0.096, 0.155, 0.112, 0.012],
    [0.109, 0.152, 0.108, 0.009],
    [0.113, 0.153, 0.109, 0.009],
    [0.129, 0.15, 0.106, 0.007],
    [0.161, 0.147, 0.105, 0.006],
    [0.194, 0.146, 0.105, 0.008],
    [0.209, 0.145, 0.105, 0.01],
    [0.219, 0.145, 0.104, 0.012],
    [0.236, 0.145, 0.104, 0.016],
    [0.247, 0.145, 0.105, 0.019],
    [0.262, 0.145, 0.105, 0.022],
    [0.289, 0.148, 0.108, 0.025],
    [0.314, 0.153, 0.113, 0.029],
    [0.325, 0.154, 0.115, 0.03],
    [0.333, 0.154, 0.115, 0.031],
    [0.353, 0.161, 0.117, 0.033],
    [0.371, 0.164, 0.119, 0.034],
    [0.394, 0.171, 0.122, 0.034],
    [0.423, 0.177, 0.125, 0.032],
    [0.463, 0.191, 0.122, 0.025],
    [0.492, 0.198, 0.113, 0.02],
    [0.516, 0.198, 0.099, 0.013],
    [0.536, 0.185, 0.084, 0.008],
    [0.552, 0.158, 0.073, 0.006],
    [0.567, 0.127, 0.069, 0.002],
    [0.577, 0.085, 0.066, -0.002],
    [0.581, 0.069, 0.063, -0.005],
    [0.584, 0.07, 0.064, -0.005],
    [0.603, 0.067, 0.06, -0.006],
    [0.606, 0.066, 0.059, -0.006],
  ]
  const sections = pattern.map(([y, w, d, z]) => {
    // Match the unscaled depth of the bib at the waistband, then ease
    // into the rider's chest proportions above the gripper.
    const blend = Math.min(1, (y - 0.078) / 0.065)
    const ring = horizontal([y, w * scale, d * (1 + blend * (Math.sqrt(scale) - 1)), z, 0, 0.91])
    return (angle: number) => {
      const p = ring(angle)
      if (fitted) fittedPanel(p, angle, y, scale)
      // A longer tail covers the lumbar area in the drops.
      if (y < 0.123) p.y += (0.0055 * (1 + Math.sin(angle)) * (0.123 - y)) / 0.045
      if (p.z > 0) {
        const blade = Math.exp(-(((y - 0.443) / 0.088) ** 2))
        p.z += blade * (0.0075 * Math.sin(2 * angle) ** 2 - 0.005 * Math.exp(-((p.x / 0.031) ** 2)))
      }
      // Tension at the flanks, away from the flat back print.
      if (y > 0.12 && y < 0.393) {
        const tension = Math.cos(angle) ** 4
        const wave = 105 * y + 7 * Math.sin(angle)
        const fold = (0.0026 * Math.sin(wave) + 0.0017 * Math.cos(wave * 1.78)) * tension
        p.y += 0.0035 * Math.sin(wave + 0.78) * tension
        p.x += fold * Math.cos(angle)
        p.z -= fold * Math.sin(angle)
      }
      return p
    }
  })
  // Sample the shirt itself so piping and pockets stay fitted for all torso widths.
  function cloth(angle: number, y: number, lift = 0) {
    const i = Math.max(
      1,
      pattern.findIndex(([h]) => h >= y),
    )
    const t = (y - pattern[i - 1][0]) / (pattern[i][0] - pattern[i - 1][0])
    const p = mix(sections[i - 1](angle), sections[i](angle), t)
    p.x += lift * Math.cos(angle)
    p.z -= lift * Math.sin(angle)
    return p
  }

  const radius = 0.084,
    mid = 0.478
  const span = (t: number) => 0.77 + 0.3 * Math.max(0, t) ** 2
  function armhole(side: number, angle: number) {
    return cloth(
      (side > 0 ? 0 : Math.PI) - span(-Math.sin(angle)) * Math.cos(angle),
      mid - radius * Math.sin(angle),
    )
  }
  const rings = [
    ...pattern.filter(([y]) => y < mid - radius).map(([y]) => [y, 0]),
    ...Array.from({ length: sleeveSegments / 2 + 1 }, (_, i) => {
      const angle = (tau * i) / sleeveSegments
      const t = -Math.cos(angle)
      return [mid + radius * t, span(t) * Math.sin(angle)]
    }),
    ...pattern.filter(([y]) => y > mid + radius).map(([y]) => [y, 0]),
  ]
  // Blend lateral position with arc length to keep the print at the ribs
  // from stretching as the surface turns away from the back projection.
  const layFlat = (x: number, y: number, a: number) =>
    (0.53 * x * 1000) / (scale * (fitted ? panelWidth(y) : 1)) + 0.47 * a * 144
  for (const front of [true, false]) {
    const segments = front ? 28 : 32
    const angleAt = (u: number, j: number) =>
      (front ? 0 : Math.PI) + rings[j][1] + u * (Math.PI - 2 * rings[j][1])
    panel.grid(
      segments,
      rings.length,
      (u, j) => cloth(angleAt(u, j), rings[j][0]),
      (u, j) => {
        const flank = Math.abs(Math.cos(angleAt(u, j))) ** 4
        const shade = j === 0 ? 0.43 : j === 3 || j === rings.length - 4 ? 0.72 : 1
        const shadow = !front && rings[j][0] === 0.289 ? 0.73 : 1
        return tint(0xffffff, shade * shadow * (1 - 0.37 * flank))
      },
      false,
      false,
      (p, u, j) => {
        const a = angleAt(u, j)
        const x = layFlat(p.x, rings[j][0], front ? Math.PI / 2 - a : a - 1.5 * Math.PI)
        return printUV(front ? -x : x, rings[j][0] * 1000, front ? 'front' : 'back')
      },
    )
    // Turn the club gripper under at the hips to keep it over the bib.
    // Match every cut-edge vertex so no daylight shows between the panels.
    if (club) {
      panel.grid(
        segments,
        2,
        (u, j) => {
          const a = angleAt(u, 0)
          return cloth(a, 0.078, j ? -0.003 - 0.018 * Math.cos(a) ** 2 : 0)
        },
        tint(colors.hem, 0.42),
        false,
        true,
      )
    }
  }

  // Folded collar, with a dark inner facing at the open neck.
  panel.grid(
    40,
    3,
    (u, j) => {
      const a = u * tau
      if (j === 0) return cloth(a, 0.606)
      return v(
        (j === 1 ? 0.063 : 0.058) * Math.cos(a) * (fitted ? 0.88 : 1),
        j === 1 ? 0.606 : 0.577,
        -0.006 - (j === 1 ? 0.056 : 0.053) * Math.sin(a) * (fitted ? 0.94 : 1),
      )
    },
    (_, j) => tint(colors.neck, j === 0 ? 0.92 : j === 1 ? 0.44 : 0.15),
  )
  if (!club)
    panel.grid(
      32,
      2,
      (u, j) => cloth(u * tau, 0.078, j ? -0.003 : 0),
      tint(colors.hem, 0.42),
      false,
      true,
    )
  // Recessed zip tape, teeth, stop and slider.
  const tape = [
    [5, 0, 1],
    [3.3, 1.9, 1],
    [1.2, 1.7, 0.74],
    [0, 1.1, 0.38],
    [-1.2, 1.7, 0.74],
    [-3.3, 1.9, 1],
    [-5, 0, 1],
  ]
  const zip = sections.slice(1, -1)
  panel.grid(
    6,
    zip.length,
    (u, j) => {
      const [x, lift] = tape[Math.round(u * 6)]
      return zip[j](Math.PI / 2).add(v(x * 0.001, 0, -lift * 0.001 - 0.00035))
    },
    (u) => tint(0xffffff, tape[Math.round(u * 6)][2]),
    false,
    false,
    (p, _, j) => printUV(-p.x * 1000, pattern[j + 1][0] * 1000, 'front'),
  )
  panel.line(cloth(Math.PI / 2, 0.573, 0.005), cloth(Math.PI / 2, 0.598, 0.005), 0.0032, ink, 7)
  panel.line(cloth(Math.PI / 2, 0.572, 0.008), cloth(Math.PI / 2, 0.585, 0.008), 0.0018, 0xb7b9b8, 5)

  // Flatlock follows the dye on both sides of each insert. Sample the same
  // pattern as the underlying cloth so stripes continue across the thread.
  const seam = rings.filter(([y]) => y >= 0.109 && y <= mid - radius)
  for (const s of sides) {
    function offset(u: number, j: number) {
      const t = (seam[j][0] - 0.109) / 0.285
      return s * (1.021 - 0.064 * Math.sin(t * Math.PI) + 0.525 * t ** 5) + (u - 0.5) * 0.032
    }
    const stitch = [1, 0.58, 0.99, 0.58, 1]
    panel.grid(
      4,
      seam.length,
      (u, j) => cloth(-Math.PI / 2 + offset(u, j), seam[j][0], 0.00115),
      (u) => tint(0xffffff, stitch[Math.round(4 * u)] * 0.85),
      false,
      false,
      (p, u, j) => printUV(layFlat(p.x, p.y, offset(u, j)), p.y * 1000, 'back'),
    )
    panel.tube(
      Array.from({ length: sleeveSegments + 1 }, (_, i) => armhole(s, (i * tau) / sleeveSegments)),
      0.0011,
      tint(colors.neck, 0.61),
      4,
    )
  }

  // The channels share a continuous print with the back panel. The outsides
  // drop towards the hips for access. Turn each lip in over the opening.
  for (let k = -1; k <= 1; k++) {
    const angle = (u: number) => (k + u - 0.5) * 0.695
    function pocket(u: number, t: number) {
      const a = angle(u)
      const bottom = 0.123 + 0.005 * Math.cos(a * 2)
      const top = 0.281 - 0.022 * a * a - 0.004 * Math.sin(u * Math.PI) ** 2
      const lift =
        0.0024 + Math.sin(u * Math.PI) ** 0.62 * (0.002 + 0.012 * Math.sin(t * Math.PI * 0.71) ** 0.79)
      return cloth(a - Math.PI / 2, bottom + t * (top - bottom), lift)
    }
    const rows = [0, 0.025, 0.085, 0.23, 0.47, 0.72, 0.9, 0.932, 0.946, 0.985, 1]
    const tones = [0.52, 0.79, 0.97, 0.99, 0.99, 0.96, 0.96, 0.6, 0.92, 0.89, 0.53]
    panel.grid(
      12,
      rows.length,
      (u, j) => pocket(u, rows[j]),
      (u, j) => {
        const edge = u === 0 || u === 1 ? 0.71 : 1
        return tint(0xffffff, edge * tones[j])
      },
      false,
      false,
      (p, u) => printUV(layFlat(p.x, p.y, angle(u)), p.y * 1000, 'back'),
    )
    panel.grid(
      12,
      2,
      (u, j) => (j ? cloth(angle(u) - Math.PI / 2, pocket(u, 1).y) : pocket(u, 1)),
      tint(colors.hem, 0.22),
    )
    // A row of paired flatlock stitches holds the folded pocket lip.
    for (let i = 0; i < 12; i++) {
      const thread = (u: number) => pocket((i + u) / 12, 0.949).add(v(0.00075 * k, 0, 0.00115))
      const tack = club && (i === 0 || i === 11)
      panel.line(
        thread(0.08),
        thread(0.72),
        tack ? 0.00086 : 0.00048,
        tack ? colors.trim : tint(colors.hem, 1.34),
        4,
      )
    }
    const binding = tint(colors.hem, 0.78)
    panel.tube(
      Array.from({ length: 13 }, (_, i) => pocket(i / 12, 1)),
      0.00155,
      binding,
      5,
    )
    panel.tube(
      rows.map((t) => pocket(0, t)),
      0.00128,
      binding,
      4,
    )
    if (k === 1) {
      panel.tube(
        rows.map((t) => pocket(1, t)),
        0.00128,
        binding,
        4,
      )
      // A narrow zipped valuables pocket sits on the outside of the right bag.
      const zipLine = (u: number, t: number) =>
        pocket(0.86 + u * 0.056, 0.22 + 0.62 * t).add(v(0.0013, 0, 0.0013))
      panel.grid(
        4,
        9,
        (u, j) => zipLine(u, j / 8),
        (u) => tint(colors.hem, u === 0.5 ? 0.23 : 0.68),
      )
      const pull = zipLine(0.5, 0.96)
      panel.line(pull, pull.clone().add(v(0.003, -0.009, 0.003)), 0.0025, 0xa9a7a4, 6)
      panel.line(
        pull.clone().add(v(0.003, -0.008, 0.003)),
        pull.clone().add(v(0.004, -0.023, 0.004)),
        0.0018,
        ink,
        5,
      )
    }
    // Paired reflective transfers at the side pockets.
    if (k)
      for (const offset of [0, 0.069]) {
        panel.grid(
          4,
          2,
          (u, j) =>
            pocket(0.29 + u * (offset ? 0.25 : 0.42), 0.118 + offset + j * 0.036).add(
              v(0.0013 * k, 0, 0.0013),
            ),
          offset ? colors.trim : 0xd7d8cb,
        )
      }
  }
  const upper = new Group()
  upper.name = 'Jersey'
  parent.add(upper)
  if (preview) for (const side of sides) sleeve(panel, side, armScale(style), armhole)
  const clothFinish = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: club ? 0.66 : 0.74,
    sheen: club ? 0.14 : 0.052,
    sheenColor: 0xfff4e3,
    sheenRoughness: 0.72,
  })
  const shirt = panel.mesh(upper, 'Jersey, pockets and binding', clothFinish)
  const material = shirt.material
  dress(material, style, colors, print)
  if (preview) material.side = DoubleSide
  return { upper, armhole, material, shirt }
}
