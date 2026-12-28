import * as THREE from 'three'
import { seeded } from '../world/path'

/**
 * Two independent, periodic *slopes*, packed as RG and BA. Integer wave
 * vectors keep the derivatives continuous across the repeat. Summing slopes
 * before normalising also lets the mip chain average out unresolved waves.
 */
export function waveSlopes() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const random = seeded(0x71ae)
  const cosine = Float32Array.from({ length: size }, (_, i) => Math.cos((i * 2 * Math.PI) / size))
  const modes = 80
  for (let band = 0; band < 2; band++) {
    const slopes = new Float32Array(size * size * 2)
    for (let i = 0; i < modes; i++) {
      const frequency = 10 + 26 * random()
      const angle = (random() + random() - 1) * (band ? 2.5 : 1.65)
      const kx = Math.round(Math.cos(angle) * frequency)
      const kz = Math.round(Math.sin(angle) * frequency)
      const phase = Math.floor(random() * size)
      const scale = 1 / (frequency * Math.sqrt(modes / 2))
      const x = kx * scale,
        z = kz * scale
      for (let j = 0, index = 0; j < size; j++) {
        let p = phase + j * kz
        for (let k = 0; k < size; k++, p += kx) {
          const s = cosine[p & (size - 1)]
          slopes[index++] += s * x
          slopes[index++] += s * z
        }
      }
    }
    for (let i = 0; i < slopes.length; i++) {
      const channel = (i >> 1) * 4 + band * 2 + (i & 1)
      pixels[channel] = THREE.MathUtils.clamp(Math.round(127.5 + 44 * slopes[i]), 0, 255)
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
