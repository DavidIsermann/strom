import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'
import { clamp, seeded } from '../world/path'

// The V coordinate also chooses the finish in a small linear-space material lookup.
const mineral = new Set([
  0x55575a, 0xaba699, 0x989588, 0xcac8c0, 0x817968, 0xb8b4a8, 0xcac7be, 0x605e51, 0xa89880, 0xbcb9ac,
  0xb0ada3, 0x96948a, 0x656765, 0x828480, 0xafada4, 0x80817c, 0x92908a, 0xd3cfc3, 0x96948b, 0x686c6b,
  0xa8a69e, 0x98958d, 0xcacbc6, 0x747877, 0x8b8880, 0x72695e, 0x827565, 0x998e7c, 0x89715c, 0x5a4f41,
  0xa49f94, 0xada99d, 0x8c8a83, 0xcec9bc, 0xa6a49b, 0xb5b0a5, 0xdbd7ce, 0x25292d,
])
export function band(paint: number) {
  return mineral.has(paint) ? 0.25 : 0.625
}

/** Linear-space grain, rolled edges and rivet heads. Mipmaps resolve fine rows into a band at distance. */
export function surface() {
  const n = 512,
    values = new Uint8Array(n * n * 4),
    random = seeded(1905)
  for (let y = 0; y < n; y++) {
    const v = y / n,
      edge = Math.abs(v - 0.125)
    for (let x = 0; x < n; x++) {
      const u = x / n
      let level =
        221 + (random() - 0.5) * 35 + 4 * Math.sin(u * 19 + v * 15) + 3 * Math.sin(u * 82 - v * 8)
      if (v >= 0.25 && v < 0.625) {
        const streak = Math.sin(v * 920 + Math.sin(u * 19) * 0.36)
        level += 33 * (random() - 0.5) + 6 * streak + 7 * Math.sin(16 * u + 3 * Math.sin(v * 34))
      }
      if (v < 0.25) {
        const a = ((x % 64) - 32) / 8,
          b = (edge - 0.074) * 64
        const r = a * a + b * b
        if (edge > 0.097) level += edge > 0.107 ? -28 : 18
        if (r < 1.38) level += r > 1 ? -96 : 16 - 80 * (a * 0.4 + b)
      }
      const m = clamp(level, 0, 255)
      values.set([m, m, m, 255], 4 * (x + y * n))
    }
  }
  const map = new DataTexture(values, n, n)
  map.wrapS = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  const channels = new DataTexture(
    new Uint8Array([
      255, 152, 42, 255, 255, 152, 42, 255, 255, 237, 0, 255, 255, 237, 0, 255, 255, 237, 0, 255, 255,
      135, 56, 255, 255, 135, 56, 255, 255, 135, 56, 255,
    ]),
    1,
    8,
  )
  channels.needsUpdate = true
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map,
    roughness: 1,
    metalness: 1,
    roughnessMap: channels,
    metalnessMap: channels,
  })
  material.addEventListener('dispose', () => {
    map.dispose()
    channels.dispose()
  })
  material.color.setScalar(255 / 221)
  return material
}
