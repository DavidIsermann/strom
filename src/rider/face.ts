import { Color } from 'three'
import { Surface, sides, smooth, tau, tint, v } from './geometry'
import type { RiderStyle } from './index'

// Height, width, depth, centre, projection of nose, projection of lips (mm).
// Concentrate rings around the philtrum and the mouth. The whole face,
// including the nose, shares vertices and therefore continuous normals.
const skull = [
  [-117, 14, 18, -64],
  [-114, 27, 34, -55],
  [-109, 37, 48, -46],
  [-104, 43, 56, -40],
  [-99, 48, 59, -37],
  [-93, 53, 62, -32],
  [-87, 57, 65, -26],
  [-82, 59, 68, -22],
  [-79, 60, 70, -21],
  [-76, 61, 72, -20, 0, 0.8],
  [-73, 62, 73, -20, 0, 2.4],
  [-71, 62, 74, -19.5, 0, 2.8],
  [-69.5, 63, 75, -18, 0, 1.8],
  [-68.5, 63, 75, -18, 0, 0.1],
  [-67, 63, 75, -18, 0, 0.1],
  [-66, 63, 75, -18, 0, 2],
  [-64, 64, 76, -17, 0, 2.8],
  [-61, 65, 78, -15, 0, 1.5],
  [-57, 66, 79, -14],
  [-53, 67, 81, -12, 1],
  [-50, 68, 82, -11, 5],
  [-48, 69, 83, -10, 11],
  [-46, 69, 83, -10, 17],
  [-43, 70, 84, -9, 23],
  [-39, 71, 86, -8, 26],
  [-35, 72, 87, -7, 26],
  [-31, 73, 88, -6, 24],
  [-24, 74, 92, -3, 20],
  [-16, 75, 95, -1, 16],
  [-5, 77, 98, 1, 11],
  [9, 78, 100, 3, 7],
  [24, 80, 101, 5, 3],
  [43, 81, 101, 8],
  [66, 77, 95, 11],
  [89, 65, 80, 14],
  [115, 36, 53, 11],
]
const bell = (d: number, radius: number) => Math.exp(-((d / radius) ** 2))

export function portrait(skin: string, athlete?: RiderStyle['athlete']) {
  const face = new Surface()
  const woman = athlete === 'woman'
  const tone = new Color(skin)
  const hair = new Color(0x342622)
  const lips = tone.clone().multiply(woman ? new Color(1.02, 0.38, 0.47) : new Color(0.96, 0.54, 0.56))
  const stubble = tone.clone().multiply(new Color(0.49, 0.53, 0.61))
  const warm = tone.clone().multiply(new Color(1.09, 0.79, 0.8))
  const rows = skull.map(([y, width, depth, center, nose = 0, lip = 0]) => {
    // Smooth cheek planes independently of closely spaced lip stations.
    const blend = smooth((y + 93) / 10) * smooth((-y - 37) / 10)
    const taper = woman ? 1 - 0.125 * smooth((-y - 36) / 58) - 0.05 * smooth((-y - 94) / 18) : 1
    const w = (width + blend * (63 + 0.32 * (y + 69) - width)) * taper
    const d = depth + blend * (75 + 0.49 * (y + 69) - depth)
    const z = center + blend * (-18 + 0.42 * (y + 69) - center)
    return (u: number) => {
      const t = u / Math.PI - 1
      const angle = Math.PI * t * (0.45 + 0.55 * t * t)
      const x = w * Math.sin(angle),
        forward = Math.cos(angle)
      const a = Math.abs(x)
      const p = v(x, y, z - d * forward)
      // Shorten the lower jaw below the mouth, keeping the drinking point in place.
      if (woman) {
        p.y += 6 * smooth((-y - 77) / 40)
        p.z += 4 * smooth((-y - 83) / 30)
      }
      const color = tone.clone()
      if (forward > 0) {
        const cheek = bell(y + 35, 16) * bell(a - 42, 17)
        const jaw = bell(y + 74, 21) * bell(a - 47, 15)
        const mouth = smooth(((woman ? 25 : 27) - a) / 11)
        const lipLine = bell(y + 68, woman ? 8 : 7)
        const nostril = bell(y + 46, 2.1) * bell(a - 9, 3.8)
        const wing = bell(y + 43, 5) * bell(a - 12, 5)
        const tip = bell(y + 39, 8) * bell(a, 13)
        const chin = bell(y + 99, 11) * bell(a, 17)
        const philtrum = bell(y + 56, 6) * (bell(a - 4.1, 2.6) - 0.4 * bell(a, 2.2))
        const hollow = bell(y + 58, 14) * bell(a - 39, 12)
        p.z += -5 * cheek + 2.7 * hollow - 2 * jaw - 1.8 * chin - 1.6 * philtrum
        p.z -= nose * bell(a, 9.5 + 2 * bell(y + 36, 7)) + 11 * wing - 3 * nostril
        p.z -= lip * mouth + 1.8 * bell(y + 65, 12) * bell(a, 23)
        p.y += lipLine * (0.53 * bell(a - 6, 5) - 0.23 * bell(a, 3) - 0.49 * bell(a - 22, 6))
        color.lerp(warm, 0.7 * cheek + 0.7 * tip + 0.42 * wing)
        color.multiplyScalar(1 - 0.15 * hollow - 0.1 * jaw - 0.12 * bell(y + 82, 5) * bell(a, 20))
        if (woman) {
          // Higher cheekbone, softer masseter, a narrower nasal wing and a
          // slight rise at the corners of the mouth under the visor.
          p.z += 2.2 * jaw - 2.6 * cheek - 1.6 * hollow + 0.8 * philtrum
          p.z += nose * 0.15 * bell(a, 12) + 2.6 * wing
          p.z -= 0.42 * lip * mouth
          p.y += lipLine * (1.7 * bell(a - 21, 7) + 0.65 * bell(a - 6, 4))
          color.lerp(warm, 0.34 * cheek + 0.2 * chin)
        } else {
          const beard = smooth((-y - 49 - 0.48 * (62 - a)) / 22)
          color.lerp(stubble, 0.69 * beard + 0.24 * bell(y + 58, 5) * bell(a, 20))
        }
        color.lerp(lips, mouth * lipLine)
        if (y === -67 || y === -68.5) color.multiplyScalar(1 - 0.84 * smooth((26 - a) / 6))
        if (y === -66 || y === -69.5) color.multiplyScalar(1 - 0.39 * mouth)
        color.multiplyScalar(1 - 0.92 * nostril - 0.2 * bell(y + 49, 3) * bell(a, 17))
        color.multiplyScalar(1 - 0.29 * bell(y + 23, 12) * bell(a - 36, 29))
      }
      color.multiplyScalar(1 - 0.33 * smooth((-y - 94) / 23) - 0.16 * smooth((y + 20) / 22))
      const hairline = -64 + 38 * smooth((forward + 0.66) / 0.91)
      color.lerp(
        hair,
        Math.max(smooth((y - hairline) / 8) * smooth((0.34 - forward) / 0.23), smooth((y - 28) / 20)),
      )
      return { p: p.multiplyScalar(0.001), color }
    }
  })
  const count = 80
  const samples = rows.map((ring) => Array.from({ length: count }, (_, i) => ring((i * tau) / count)))
  const at = (u: number, j: number) => samples[j][Math.round((u * count) / tau)]
  face.grid(
    count,
    rows.length,
    (u, j) => at(u, j).p,
    (u, j) => at(u, j).color,
    true,
    true,
  )
  if (woman) face.oval(v(0, -0.107, -0.06), 0.017, 0.004, 0.021, tint(tone, 0.63), 14, 5)
  else face.oval(v(0, -0.113, -0.064), 0.021, 0.004, 0.021, stubble, 14, 5)
  for (const s of sides) {
    // The concha turns back on itself inside the rolled helix.
    const ear = [
      [0.067, 0.65],
      [0.076, 0.97],
      [0.083, 1],
      [0.088, 0.86],
      [0.086, 0.72],
      [0.081, 0.61],
      [0.085, 0.46],
      [0.08, 0.24],
      [0.078, 0.015],
    ]
    face.grid(
      20,
      ear.length,
      (a, j) => {
        const [x, r] = ear[j],
          f = r * Math.cos(a)
        return v(
          s * (x + 0.004 * f),
          -0.021 + 0.031 * f,
          0.007 + 0.018 * r * Math.sin(a) * (1 + 0.25 * f) + 0.008 * f,
        )
      },
      (_, j) => tint(warm, [0.73, 0.95, 1.07, 1, 0.8, 0.67, 0.91, 0.58, 0.45][j]),
      true,
      s < 0,
    )
    face.oval(v(s * 0.082, -0.024, -0.0045), 0.004, 0.006, 0.0038, warm, 9, 6)
    face.tube(
      [v(s * 0.083, -0.018, 0.007), v(s * 0.085, -0.012, 0.003), v(s * 0.086, -0.007, 0.003)],
      [0.0028, 0.0021, 0.0014],
      warm,
      6,
    )
  }
  return face
}
