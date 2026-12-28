import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Vector3 } from 'three'
import { Layer } from '../hecken/batch'
import type { Ground } from '../deichweg/profile'
import { offset, seeded, type Path } from '../world/path'

// A compact variation of the field hedge atlas. The existing hedge shader
// reads a bent normal, value and coverage. Keep the borders transparent.
export function gardenAtlas() {
  const n = 64,
    width = 4 * n
  const pixels = new Uint8ClampedArray(width * width * 4)
  const rand = seeded(9104)
  for (let tile = 0; tile < 16; tile++) {
    const start = ((tile % 4) + Math.floor(tile / 4) * width) * n
    const flower = tile >= 8 && tile < 12
    if (tile === 15) {
      for (let j = 0; j < n * n; j++)
        pixels.set(
          [127, 127, 120 + rand() * 110, 255],
          4 * (start + (j % n) + Math.floor(j / n) * width),
        )
      continue
    }
    function leaf(x: number, y: number, a: number, r: number, t: number, light: number) {
      const size = Math.ceil(r + t),
        c = Math.cos(a),
        s = Math.sin(a)
      for (let j = Math.max(2, Math.floor(y) - size); j <= Math.min(n - 3, y + size); j++)
        for (let i = Math.max(2, Math.floor(x) - size); i <= Math.min(n - 3, x + size); i++) {
          const u = ((i - x) * c + (j - y) * s) / r,
            v = ((j - y) * c - (i - x) * s) / t
          const d = u * u + v * v
          if (d > 1) continue
          const value = light * (1 - 0.23 * d + 0.1 * u + 0.12 * rand()) + (Math.abs(v) < 0.12 ? 23 : 0)
          pixels.set(
            [127 - 61 * s * v + 28 * c, 127 + 61 * c * v + 28 * s, value, 255],
            4 * (start + j * width + i),
          )
        }
    }
    if (flower) {
      // Small compound flower heads, with individual four-petal florets.
      for (let j = 0; j < 52; j++) {
        const a = j * 2.4,
          r = 22 * Math.sqrt(1 - j / 52)
        const x = 32 + r * Math.cos(a),
          y = 32 + r * Math.sin(a)
        for (let k = 0; k < 4; k++) {
          const t = a + (k * Math.PI) / 2
          leaf(x + 2 * Math.cos(t), y + 2 * Math.sin(t), t, 3.8, 2.4, 135 + 1.6 * y + rand() * 21)
        }
      }
    } else {
      const slender = tile >= 4
      for (let j = 0; j < 7; j++) {
        const dx = (j % 2 ? 1 : -1) * (22 - j * 2.3),
          dy = 17 + rand() * 10
        const base = 3 + j * 5.2
        leaf(32 + dx / 2, base + dy / 2, Math.atan2(dy, dx), Math.hypot(dx, dy) / 2, 0.85, 89)
        for (let k = 1; k <= 10; k++) {
          const u = k / 10,
            a = Math.atan2(dy, dx) + (k % 2 ? 1 : -1) * (0.48 + rand())
          leaf(
            32 + dx * u + 3 * Math.cos(a),
            base + dy * u + 3 * Math.sin(a),
            a,
            4 + rand() * 3,
            slender ? 1.56 : 3.3,
            103 + 11 * j + rand() * 64,
          )
        }
      }
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), width, width)
  map.name = 'Langst · Liguster, Weiden und Hortensien'
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** Each run follows a particular garden boundary. A break in the hedge
 * lines up with a Landwege driveway, stile or the existing tree canopy. */
export function gardens(path: Path, ground: Ground, city: boolean) {
  const leaves = new Layer('Langst · Bauerngärten', 105, true)
  const bark = new Color(0x766049)
  // Two canes rise through the hedge and curl over one end of the fan.
  function rose(s: number, d: number, side: number, tint: number) {
    const at = path.at(s),
      p = offset(at, -d)
    const frame = { at, edge: d - 0.47, side: -1, height: 2.57, floor: ground(p.x, p.z) }
    const green = new Color(0x506735),
      bloom = new Color(tint)
    const rand = seeded(Math.round(100 * s))
    for (const spread of [0.36, 1.05]) {
      const points = []
      for (let j = 0; j <= 10; j++) {
        const t = j / 10
        const x = side * (spread * (0.43 + 0.75 * t) - 0.27 * t ** 6 + 0.068 * Math.sin(j * 2.7))
        const a = new Vector3(x, 0.41 + 1.86 * t, d - 0.11 + 0.06 * Math.cos(j))
        points.push(a)
        if (j < 3) continue
        for (const sign of [-1, 1]) {
          const b = a
            .clone()
            .add(new Vector3(sign * (0.2 + 0.22 * rand()), 0.2 - 0.29 * t ** 4, 0.15 - rand() * 0.35))
          const normal = new Vector3(sign * 0.32, 0.45, -1).normalize()
          leaves.spray(frame, a, b, 0.56, 1.32, normal, green, Math.floor(rand() * 4), 0.27, rand())
          if (rand() < 0.43) {
            const end = b.clone().add(new Vector3(0.016, 0.11, -0.09))
            leaves.spray(frame, b, end, 0.174, 0, normal, bloom, 8 + (j % 4), 0.21, rand())
          }
        }
      }
      leaves.cane(frame, points, 0.021, bark, rand())
    }
    leaves.finishPlant(frame)
  }
  function bed(
    from: number,
    to: number,
    near: number,
    far: number,
    height: number,
    tint: number,
    flowers = 0,
  ) {
    const rand = seeded(Math.round(from * 101))
    const count = Math.ceil(Math.hypot(to - from, near - far) / Math.min(0.89, height * 0.65))
    const scale = Math.min(1, height * 0.77)
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        at = path.at(from + (to - from) * t)
      const d = near + (far - near) * t
      const { x, z } = offset(at, -d)
      const h = height * (0.84 + rand() * 0.16 + 0.055 * Math.sin(i * 1.6))
      const frame = { at, edge: d - 0.66 * scale, side: -1, height: h, floor: ground(x, z) }
      const base = new Vector3(0, -0.17, d)
      leaves.cane(
        frame,
        [base, new Vector3(0.06, h * 0.43, d - 0.07), new Vector3(-0.12, h * 0.96, d)],
        0.043,
        bark,
        rand(),
      )
      const colour = new Color(tint).multiplyScalar(0.69 + 0.37 * rand())
      for (let j = 0; j < 13; j++) {
        const a = j * 2.4 + rand() * 0.53,
          c = Math.cos(a),
          s = Math.sin(a)
        const u = (j % 3) * 0.31 + 0.46 + rand() * 0.13
        const end = new Vector3(c * 0.67 * scale, u * h, d + s * 0.61 * scale)
        const start = new Vector3(c * 0.16 * scale, Math.max(-0.17, (u - 0.8) * h), d)
        const normal = new Vector3(c, 0.28 + 0.69 * u, s).normalize()
        leaves.spray(
          frame,
          start,
          end,
          scale * (1.16 + rand() * 0.47),
          a + 1.57,
          normal,
          colour,
          Math.floor(rand() * 7),
          0.38,
          rand(),
        )
      }
      if (flowers) {
        const bloom = new Color(flowers)
        const top = { ...frame, height: h + 0.28, edge: frame.edge - 0.18 }
        for (let j = 0; j < 7; j++) {
          const x = (rand() - 0.5) * scale * 1.23,
            y = h * (0.46 + 0.47 * rand()),
            z = d - scale * (0.39 + rand() * 0.3)
          const r = 0.17 + 0.13 * rand()
          const norm = new Vector3(x, 0.41, -0.91).normalize()
          leaves.spray(
            top,
            new Vector3(x, y, z),
            new Vector3(x + 0.016, y + r * 0.79, z - r * 0.52),
            r,
            0,
            norm,
            bloom,
            8 + (j % 4),
            0.27,
            rand(),
          )
        }
      }
      leaves.finishPlant(frame)
    }
  }
  if (city) {
    bed(8032, 8037, 10.3, 10.6, 1.19, 0x697947)
    bed(8054, 8056, 8.85, 8.92, 0.98, 0x698348, 0xecc39f)
    bed(8064, 8073, 9.12, 8.45, 1.56, 0x506c3b)
    bed(8082, 8086, 10.3, 10.8, 0.99, 0x627d41, 0xe998ab)
    bed(8114, 8119, 9.4, 10.56, 1.59, 0x576c36)
    bed(8123, 8131, 7.79, 7.86, 1.16, 0x657c3f, 0xeeb6bc)
    rose(8126.5, 7.53, 1, 0xf48276)
    bed(8139, 8145, 9.36, 8.12, 1.36, 0x567035)
    bed(8150, 8155, 7.81, 7.78, 0.91, 0x657c43, 0xa0ade3)
    bed(8166, 8175, 8.6, 9, 1.14, 0x517046, 0xe1dfb8)
    bed(8197, 8207, 9.79, 9.43, 1.46, 0x557039)
    bed(8220, 8222, 15, 8.3, 1.75, 0x4d6939)
    bed(8222, 8236, 8.3, 9.84, 1.35, 0x586938)
    bed(8247, 8248, 10.02, 10.4, 0.93, 0x5d773c, 0xd18d94)
    bed(8257, 8265, 12, 10.88, 1.92, 0x486935)
    bed(8268, 8276, 9.62, 9.52, 1.08, 0x6a8044, 0xeee7c6)
    bed(8288, 8294, 9.13, 8.98, 1.25, 0x5f7937)
    rose(8293.64, 8.67, -1, 0xe6a069)
    // The hedge wraps the low corner of the Hilgershof. Its wall light and
    // short return remain inside the bend, behind the public bench.
    bed(8518.8, 8519.4, 14.18, 10.95, 1.81, 0x516433)
    bed(8519.4, 8527, 10.95, 10.68, 1.79, 0x4a6533)
    bed(8526.5, 8532, 9.45, 9.91, 1.07, 0x697c38, 0xe89ba8)
    bed(8540, 8547, 8.33, 9, 1.42, 0x576d34)
    bed(8551, 8556, 11.55, 9.2, 1.02, 0x547133, 0xd6da96)
    bed(8565, 8574, 8.39, 8.63, 1.12, 0x5c773b, 0xb6bfe6)
    rose(8569, 8.31, -1, 0xeee7c1)
    bed(8585, 8593, 8.07, 8.21, 1.15, 0x506e3b)
  }
  // The actual field boundary at the ferry also exists without Nordstadt.
  bed(9062, 9079, 9.5, 9.83, 1.58, 0x4a6838)
  bed(9087, 9097, 10.03, 10.44, 1.39, 0x617c37)
  bed(9109, 9125, 10.7, 10.29, 1.25, 0x4f7035)
  bed(9149, 9154, 13.2, 14.57, 1.93, 0x506638)
  bed(9160, 9168, 14.4, 13.36, 1.95, 0x495d32)
  return leaves.build()
}
