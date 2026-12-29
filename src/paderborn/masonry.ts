import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

/** Layers of the texture and the metres that one repeat covers. Stones and tiles have
 * the same size as on the landmarks, see src/kaiserswerth/fabric.ts. */
export const SHEETS = { brick: 0, stone: 1, plaster: 2, tile: 3 } as const
export const REPEAT = [4, 4.76, 3, 3.45] as const
/** 32 courses of German standard brick: 7.1 cm plus the bed joint, a stretcher is 25 cm. */
export const BRICK_RISE = 32 * 0.078
const SIZE = 512

type Relief = (x: number, y: number) => { height: number; tone: number; joint: number }

/** Repeating noise on a grid of n cells per side. */
function field(seed: number, n: number) {
  let state = seed
  const values = Float32Array.from({ length: n * n }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296 - 0.5
  })
  const at = (i: number, j: number) => values[(((j % n) + n) % n) * n + (((i % n) + n) % n)]
  const smooth = (x: number, y: number) => {
    const u = (x * n) / SIZE,
      v = (y * n) / SIZE
    const i = Math.floor(u),
      j = Math.floor(v)
    const s = (u - i) ** 2 * (3 - 2 * (u - i)),
      t = (v - j) ** 2 * (3 - 2 * (v - j))
    return (
      (1 - t) * ((1 - s) * at(i, j) + s * at(i + 1, j)) +
      t * ((1 - s) * at(i, j + 1) + s * at(i + 1, j + 1))
    )
  }
  return { at, smooth }
}

const ramp = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function reliefs(): Relief[] {
  const grit = field(1184, SIZE),
    fine = field(77, 128),
    patch = field(5, 32),
    cloud = field(911, 8)
  const units = field(31, 64)
  const brick: Relief = (x, y) => {
    // Header and stretcher courses alternate, 32 courses of 16 stretchers.
    const row = Math.floor(y / 16)
    const header = row % 2
    const width = header ? 16 : 32
    const u = x + (header ? 8 : row % 4 === 0 ? 16 : 0) + 1.2 * fine.smooth(x, y)
    const v = (y % 16) + 1.4 * fine.smooth(x + 90, y)
    const column = Math.floor(u / width) % (SIZE / width)
    const edge = Math.min(u - Math.floor(u / width) * width, v)
    const far = Math.min(width - (u - Math.floor(u / width) * width), 16 - v)
    const inside = ramp(0.6, 2.4, Math.min(edge, far + 0.4))
    const own = units.at(column, row + header * 29)
    const burnt = own < -0.4 ? -0.08 : 0
    return {
      height: inside * (2.3 + own) + 0.5 * grit.at(x, y) * inside,
      tone: 0.5 + 0.24 * own + burnt + 0.09 * fine.smooth(x, y) + 0.07 * grit.at(x, y),
      joint: 1 - inside,
    }
  }
  // Coursed quarry stone: each course has its own height, each stone its own length.
  const heights = [34, 26, 40, 28, 36, 30, 42, 24, 34, 38, 28, 32, 40, 26, 30, 24]
  const courses = heights.reduce<number[]>((list, h) => [...list, list.at(-1)! + h], [0])
  const joints = heights.map((_, k) => {
    const stops = [0]
    while (stops.at(-1)! < SIZE - 74)
      stops.push(stops.at(-1)! + 40 + 52 * (units.at(stops.length, k) + 0.5))
    return stops
  })
  const stone: Relief = (x, y) => {
    const v = (y + 5 * patch.smooth(x, y) + 2.5 * fine.smooth(x, y) + SIZE) % SIZE
    let k = 0
    while (k < 15 && v >= courses[k + 1]) k++
    const u = (x + 7 * patch.smooth(x + 200, y) + 2.5 * fine.smooth(x, y + 60) + 41 * k) % SIZE
    const stops = joints[k]
    let j = 0
    while (j + 1 < stops.length && u >= stops[j + 1]) j++
    const right = stops[j + 1] ?? SIZE
    const a = Math.min(u - stops[j], right - u),
      b = Math.min(v - courses[k], courses[k + 1] - v)
    // Broken corners rather than sharp rectangles.
    const edge = Math.min(a, b, (a + b) * 0.52)
    const inside = ramp(0.9, 3.6, edge)
    const own = units.at(j + 7, k + 11)
    return {
      height:
        inside * (3.2 + 2 * own) +
        ramp(2, 11, edge) * 1.6 +
        2.6 * fine.smooth(x, y) +
        0.8 * grit.at(x, y),
      tone:
        0.5 + 0.22 * own + 0.16 * fine.smooth(x, y) + 0.1 * patch.smooth(x, y) + 0.09 * grit.at(x, y),
      joint: 1 - inside,
    }
  }
  const plaster: Relief = (x, y) => {
    // Floated by hand, with a grain of 1 to 2 mm and a few hairline cracks.
    const crack = Math.abs(patch.smooth(x, y) + 0.35 * fine.smooth(x, y) + cloud.smooth(x, y) - 0.24)
    const line = (1 - ramp(0.004, 0.02, crack)) * ramp(0.05, 0.25, cloud.smooth(y, x))
    return {
      height: 1.1 * grit.at(x, y) + 1.7 * fine.smooth(x, y) + 2.4 * patch.smooth(x, y) - line,
      tone:
        0.5 +
        0.1 * grit.at(x, y) +
        0.09 * fine.smooth(x, y) +
        0.07 * patch.smooth(x, y) +
        0.05 * cloud.smooth(x, y),
      joint: line,
    }
  }
  const tile: Relief = (x, y) => {
    // Clay pantiles in 16 rows. y grows up the slope, every tile covers the next one below.
    const row = Math.floor(y / 32),
      column = Math.floor(x / 32)
    const u = (x % 32) / 32,
      v = (y % 32) / 32
    const own = units.at(column + 3, row + 40)
    const wave = Math.sin(u * 2 * Math.PI) + 0.35 * Math.sin(u * 4 * Math.PI)
    return {
      height: 5.4 * wave - 6 * v + 0.5 * own + 0.6 * grit.at(x, y),
      tone: 0.52 + 0.2 * own + 0.055 * wave - 0.2 * ramp(0.86, 1, v) + 0.08 * fine.smooth(x, y),
      joint: ramp(0.9, 1, v),
    }
  }
  return [brick, stone, plaster, tile]
}

/** RG slope of the surface, B tone around one half, A joints. */
export async function masonry(step: () => Promise<void> | void) {
  const pixels = new Uint8Array(4 * SIZE * SIZE * 4)
  const height = new Float32Array(SIZE * SIZE)
  for (const [layer, relief] of reliefs().entries()) {
    const start = layer * SIZE * SIZE * 4
    for (let y = 0, i = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++, i++) {
        const point = relief(x, y)
        height[i] = point.height
        pixels[start + 4 * i + 2] = Math.min(255, Math.max(0, 255 * point.tone))
        pixels[start + 4 * i + 3] = 255 * point.joint
      }
    for (let y = 0, i = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++, i++) {
        const row = y * SIZE
        const dx = height[row + ((x + 1) % SIZE)] - height[row + ((x + SIZE - 1) % SIZE)]
        const dy = height[((y + 1) % SIZE) * SIZE + x] - height[((y + SIZE - 1) % SIZE) * SIZE + x]
        pixels[start + 4 * i] = Math.min(255, Math.max(0, 127.5 - 24 * dx))
        pixels[start + 4 * i + 1] = Math.min(255, Math.max(0, 127.5 - 24 * dy))
      }
    await step()
  }
  const map = new DataArrayTexture(pixels, SIZE, SIZE, 4)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
