import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { clamp, seeded } from '../world/path'

const size = 256
const cells = 12
/** Edge length of one tile in metres. Blocks measure about 0.6 m. */
export const tile = 7.2

/** Loose riprap from above: one tone per block, a lit rim and dark gaps. Seamless. */
function pattern() {
  const rand = seeded(81226)
  const blocks = Array.from({ length: cells * cells }, () => ({
    x: 0.12 + 0.76 * rand(),
    y: 0.12 + 0.76 * rand(),
    tone: rand(),
    lean: rand() * 2 * Math.PI,
  }))
  const pixels = new Uint8Array(size * size * 4)
  for (let v = 0; v < size; v++)
    for (let u = 0; u < size; u++) {
      const x = (u * cells) / size
      const y = (v * cells) / size
      let [first, second, light] = [9, 9, 0]
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
        for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
          const b = blocks[((j + cells) % cells) * cells + ((i + cells) % cells)]
          const dx = x - i - b.x
          const dy = y - j - b.y
          const d = Math.hypot(dx, dy)
          if (d < first) {
            second = first
            first = d
            light = 0.62 + 0.3 * b.tone + 0.3 * (dx * Math.cos(b.lean) + dy * Math.sin(b.lean))
          } else if (d < second) second = d
        }
      const gap = clamp((second - first) * 4.5, 0, 1)
      const value = 255 * clamp((light + 0.08 * (rand() - 0.5)) * (0.4 + 0.6 * gap), 0, 1)
      pixels.set([value, value, value, 255], 4 * (v * size + u))
    }
  const map = new DataTexture(pixels, size, size)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  releaseAfterUpload(map)
  return map
}

export function stones() {
  const map = pattern()
  const material = new MeshLambertMaterial({
    name: 'Hafenmund · Wasserbausteine',
    map,
    vertexColors: true,
    // Distant terrain triangles stick out of the bank by up to the size of their cell. With the
    // scene's near plane this bias equals 1 m at 100 m, 4 m at 200 m and 9 m at 300 m.
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -200,
  })
  return {
    material,
    dispose() {
      map.dispose()
      material.dispose()
    },
  }
}
