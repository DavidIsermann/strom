import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'

// The main material uses a second UV to select roughness and metalness per surface.
export const asphalt = 0x525354
export const concrete = 0xa39e92
export const stone = 0xb5afa3
export const curb = 0x928e84
export const metal = 0x596971
export const glazing = 0x465b68
export const bodywork = 0xdee0e0

const finishes = [
  { colors: [], rough: 0.6, metal: 0.19 }, // painted structural steel
  { colors: [asphalt, 0x72685a, 0x85817a], rough: 0.96, metal: 0 },
  { colors: [concrete, stone, curb, 0x6a6b69, 0xaaa79c, 0x858481, 0x5c5b53], rough: 0.9, metal: 0 },
  { colors: [metal, 0x94948e, 0x78818a, 0x7d8383], rough: 0.37, metal: 0.36 },
  { colors: [glazing], rough: 0.2, metal: 0.29 },
  { colors: [bodywork], rough: 0.28, metal: 0.16 },
]

const lookup = new Map<number, number>()
for (const [i, finish] of finishes.entries()) {
  for (const hex of finish.colors) lookup.set(hex, i)
}
export function finishIndex(hex: number) {
  return lookup.get(hex) ?? 0
}

export function bridgeSurface() {
  const values = finishes.flatMap((f) => [255, Math.round(255 * f.rough), Math.round(255 * f.metal), 255])
  const properties = new DataTexture(new Uint8Array(values), finishes.length, 1)
  properties.channel = 1
  properties.needsUpdate = true

  // Seeded, periodic aggregate and mottling. Mips suppress shimmer at grazing angles.
  let seed = 1969
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  const size = 256
  const data = new Uint8Array(size * size * 4)
  const coarse = Array.from({ length: 256 }, noise)
  const field = (x: number, y: number) => coarse[(x & 15) + 16 * (y & 15)]
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / 16,
      y = Math.floor(i / size) / 16
    const a = Math.floor(x),
      b = Math.floor(y)
    const row = (j: number) => field(a, j) * (1 - x + a) + field(a + 1, j) * (x - a)
    const cloud = row(b) * (1 - y + b) + row(b + 1) * (y - b)
    const value = Math.min(255, Math.round(215 + noise() * 62 + noise() * 30 + cloud * 37))
    data.set([value, value, value, 255], i * 4)
  }
  const grain = new DataTexture(data, size, size)
  grain.wrapS = grain.wrapT = RepeatWrapping
  grain.generateMipmaps = true
  grain.minFilter = LinearMipmapLinearFilter
  grain.magFilter = LinearFilter
  grain.anisotropy = 4
  grain.needsUpdate = true
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: grain,
    metalness: 1,
    roughness: 1,
    metalnessMap: properties,
    roughnessMap: properties,
  })
  material.color.setScalar(255 / 215)
  material.addEventListener('dispose', () => {
    grain.dispose()
    properties.dispose()
  })
  return material
}

export function finishCoordinate(id: number) {
  return Math.round(((id + 0.5) * 255) / finishes.length)
}

/** Staggered courses of pale facing stone with narrow mortar joints. */
export function pierSurface() {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  let seed = 1957
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 64)
    const v = y % 64
    for (let x = 0; x < size; x++) {
      const shifted = x + 64 * (row % 2)
      const u = shifted % 128
      const block = row * 4 + (Math.floor(shifted / 128) % 4)
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const normal = (seed / 4294967296 - 0.5) * 53
      const joint = u < 2 || v < 2 ? -74 : v === 2 || u === 2 ? 19 : 0
      const fleck = 11 * Math.sin(block * 17.27)
      const level = Math.min(249, 202 + normal + fleck + joint)
      const i = 4 * (y * size + x)
      pixels[i] = level
      pixels[i + 1] = level
      pixels[i + 2] = level - fleck * 0.44
      pixels[i + 3] = 255
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  const surface = new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.91 })
  surface.addEventListener('dispose', () => map.dispose())
  return surface
}
