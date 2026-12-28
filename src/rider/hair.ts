import {
  Bone,
  CatmullRomCurve3,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  type Group,
  type Quaternion,
} from 'three'
import { Surface, Y, section, sides, smooth, tau, tint, v, type Ring, type Paint } from './geometry'

const mm = (x: number, y: number, z: number) => v(x, y, z).multiplyScalar(0.001)
const chestnut = 0x503024
const elastic = 0x24202a

// Combed grain in strand space. Filter the fine highlights out at riding distance.
function hairFinish() {
  const width = 128,
    height = 32
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const u = i + 0.6 * Math.sin(j * 0.24 + i * 0.18)
      const fiber = 168 + 49 * Math.sin(2.84 * u) + 35 * Math.cos(1.43 * u) + 24 * Math.sin(0.55 * u)
      const offset = (j * width + i) * 4
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = i === 0 ? 255 : fiber
      pixels[offset + 3] = 255
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  const finish = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    map,
    bumpMap: map,
    bumpScale: 0.00032,
  })
  finish.addEventListener('dispose', () => map.dispose())
  return finish
}

/** One mesh. The roots follow the head and the tie slides along the nape.
 * The plait follows the upper back even when the head tilts to drink. */
export function braid(parent: Group, scale: number) {
  const hair = new Surface()
  function lock(rings: Ring[], tone: (a: number, j: number) => Paint, count: number) {
    hair.grid(
      count,
      rings.length,
      (a, j) => rings[j](a),
      tone,
      true,
      false,
      (_, a, j) => [0.02 + 0.97 * Math.abs(a / Math.PI - 1), j / (rings.length - 1)],
    )
  }
  hair.skin(0, 1, 0)
  // Gather the hair from behind the ears, below the helmet adjustment dial.
  const nape = [
    [0, 6, 14, 77, 42],
    [0, -5, 37, 74, 42],
    [0, -13, 54, 68, 40],
    [1, -24, 70, 59, 33],
    [2, -33, 82, 48, 26],
    [4, -43, 95, 35, 18],
    [8, -51, 106, 23, 12],
    [11, -55, 116, 15, 10],
  ]
  lock(
    nape.map(([x, y, z, w, h]) => section(mm(x, y, z), mm(w, 0, 0), mm(0, h, 0))),
    (a, i) => {
      hair.skin(0, 1, smooth((i - 1) / 6))
      return tint(
        chestnut,
        (0.79 + 0.2 * Math.cos(13 * a) + 0.16 * Math.sin(7 * a)) * (i === 7 ? 0.54 : 1),
      )
    },
    40,
  )
  for (const s of sides) {
    hair.skin(0, 1, 0)
    hair.tube(
      [
        mm(75 * s, 12, -20),
        mm(77 * s, -6, -17),
        mm(76 * s, -21, -15),
        mm(74 * s, -31, -15),
        mm((72 + s) * s, -41 + s * 3, -19),
      ],
      [0.005, 0.0037, 0.0024, 0.00125, 0.0002],
      tint(chestnut, 0.88),
      6,
    )
    const wisp = new CatmullRomCurve3([
      mm(68 * s, -17, 35),
      mm(65 * s, -35, 46),
      mm(51 * s, -50, 66),
      mm(34 * s, -56, 84),
      mm(21 * s, -57, 98),
    ])
    hair.tube(
      wisp.getPoints(8),
      [0.0035, 0.003, 0.0026, 0.002, 0.0018, 0.0015, 0.00125, 0.0007, 0.0002],
      (_a, j) => {
        hair.skin(0, 1, smooth(j / 8))
        return tint(chestnut, 0.72)
      },
      5,
    )
  }
  hair.skin(1, 2, 0)
  hair.tube(
    [mm(10, -55, 111), mm(12, -55, 115), mm(14, -55, 121)],
    [0.018, 0.0175, 0.018],
    elastic,
    16,
    0.65,
  )

  // Keep the plait over one shoulder, clear of the centre back graphic.
  const rise = (scale - 1) * 78
  const path = new CatmullRomCurve3([
    mm(12, -55, 116),
    mm(23, -62 + rise * 0.36, 144),
    mm(54, -69 + rise * 0.36, 176),
    mm(85, -77 + rise * 0.73, 207),
    mm(104, -93 + rise, 238),
    mm(111, -116 + rise * 1.35, 269),
    mm(111, -153 + rise * 1.55, 301),
    mm(103, -195 + rise * 0.9, 332),
  ])
  const samples = Array.from({ length: 65 }, (_, j) => {
    const t = j / 64
    const tangent = path.getTangentAt(t)
    const across = Y.clone().cross(tangent).normalize()
    const out = tangent.cross(across)
    const radius = (0.0114 - 0.004 * t) * (0.63 + 0.37 * smooth(t / 0.13) * smooth((1 - t) / 0.09))
    return { t, across, out, radius, center: path.getPointAt(t) }
  })
  // Three locks follow a figure eight in the normal plane. At each crossing
  // one goes over, the next under. Add a little variation along the grain.
  for (let k = 0; k < 3; k++) {
    lock(
      samples.map(({ t, across, out, radius, center }) => {
        const a = tau * (2.5 * t + k / 3)
        const point = center
          .clone()
          .addScaledVector(across, 1.18 * radius * Math.sin(a))
          .addScaledVector(out, 0.62 * radius * Math.sin(2 * a))
        return section(
          point,
          across.clone().multiplyScalar(radius),
          out.clone().multiplyScalar(0.82 * radius),
        )
      }),
      (a, j) => {
        const t = samples[j].t
        hair.skin(1, 2, smooth(t))
        const grain = 0.96 + 0.23 * Math.cos(5 * a + k) + 0.16 * Math.sin(3 * a + t * 5)
        return tint(chestnut, grain * (0.9 + 0.14 * k) * (1 - 0.38 * Math.cos(a) ** 2))
      },
      12,
    )
  }

  // A second narrow elastic and the loose, tapered ends beyond it.
  hair.skin(1, 2, 1)
  const tip = path.getPoint(1)
  const axis = path.getTangent(1)
  const end = (d: number) => tip.clone().addScaledVector(axis, d)
  hair.tube([end(-0.006), tip, end(0.006)], [0.012, 0.011, 0.0115], elastic, 14, 0.81)
  hair.tube([end(0.001), end(0.003)], 0.0117, 0xf2c495, 14, 0.81)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 2.1
    const z = Math.sin(i * 2.7) * 3.2
    const length = 50 + 10 * Math.cos(i * 1.72)
    const tail = [
      [x, 0, z, 4],
      [x * 1.4 - 2, -14, z + 7, 5],
      [x * 1.7 - 2, -27, z * 1.5 + 14, 4.3],
      [x * 1.9, -length * 0.86, z * 2 + 18, 2.1],
      [x * 1.8 + 4, -length, z * 2 + 19, 0.12],
    ]
    lock(
      tail.map(([x, y, z, r]) => section(tip.clone().add(mm(x, y, z)), mm(r, 0, 0), mm(0, r * 0.45, r))),
      (a) => tint(chestnut, 0.97 + 0.3 * Math.cos(3 * a + i) + 0.2 * Math.sin(i * 2.4)),
      7,
    )
  }
  const tie = new Bone(),
    swing = new Bone()
  hair.mesh(parent, 'Braided hair', hairFinish(), [new Bone(), tie, swing])
  let rest: Quaternion | undefined
  return (upper: Group, time: number, phase: number, active: number, sprint: number) => {
    // At rest record the head-to-jersey frame. Keep the free end with the
    // shoulder as the head turns, then add a small lag behind each pedal stroke.
    rest ??= upper.quaternion.clone().invert().multiply(parent.quaternion)
    tie.quaternion.copy(parent.quaternion).invert().multiply(upper.quaternion).multiply(rest)
    swing.quaternion.copy(tie.quaternion)
    swing.rotateX(0.009 * active * Math.sin(2 * phase - 0.77))
    swing.rotateY(
      0.005 * Math.sin(2.4 * time) + (0.026 + 0.015 * sprint) * active * Math.sin(phase - 1.42),
    )
  }
}
