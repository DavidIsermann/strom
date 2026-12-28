import { expect, it } from 'vitest'
import { shrubScale } from '../grunewald/geometry'
import { leafFront, leafBlend, leafSpot, treeGrowth } from './coverage'
import { shrubDistanceScale } from './geometry'

// Runs the GLSL of the handover on the CPU. It only uses scalars and vector
// components, so the declarations are all that has to be translated.
type Vec = { x: number; y: number; z: number }
type Front = (p: Vec, dx: Vec, dy: Vec, phase: number) => number
const library = `
  const { floor, abs, max, sqrt } = Math
  const fract = (v) => v - Math.floor(v)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const smoothstep = (a, b, v) => { const t = clamp((v-a)/(b-a), 0, 1); return t*t*(3-2*t) }
`
const script = (glsl: string) =>
  glsl
    .replace(
      /float (\w+)\(([^)]*)\)/g,
      (_, name, list) => `function ${name}(${list.replace(/\w+ (?=\w)/g, '')})`,
    )
    .replace(/float (?=\w+ =)/g, 'const ')
const front = new Function(`${library}${script(leafFront)}; return leafFront`)() as Front
const grown = new Function(
  'vanishing',
  'd',
  `${library}${script(treeGrowth).replace('transformed *= grown;', '')}; return grown`,
) as (vanishing: { x: number; y: number }, d: number) => number

const constant = (glsl: string, pattern: RegExp) => Number(pattern.exec(glsl)![1])
const clumps = constant(leafSpot('1.'), /joint \* \((\d+)/)
const tilt = /mat3\(([^)]*)\)/.exec(leafSpot('1.'))![1].split(',').map(Number)
const spot = (x: number, y: number, z: number): Vec => {
  const row = (i: number) => tilt[i] * x + tilt[i + 3] * y + tilt[i + 6] * z
  return { x: row(0), y: row(1), z: row(2) }
}
const overlap = constant(leafBlend, /treeBlend\*([\d.]+)/)
const smooth = (t: number) => t * t * (3 - 2 * t)

/** Share of each pixel of a crown that fills the frame, seen from the front or at an angle. */
function crown(pixels: number, phase: number, turn = 0, across = clumps) {
  const step = across / pixels
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const dx = spot(step * c, 0, step * s),
    dy = spot(0, -step, 0)
  return Float32Array.from({ length: pixels * pixels }, (_, i) => {
    const u = ((i % pixels) + 0.5) * step - across / 2
    return front(spot(u * c, (Math.floor(i / pixels) + 0.5) * step, u * s), dx, dy, phase)
  })
}
const share = (a: Float32Array, test: (v: number) => boolean) => a.filter(test).length / a.length
const mean = (a: Float32Array) => a.reduce((x, y) => x + y) / a.length

// Height on screen at the handover: a small tree, then the one at x = 1522 in
// frame 535 of the recorded ride.
it.each([110, 323])('opens a crown of %i pixels in clumps with thin edges', (pixels) => {
  for (const turn of [0, 0.7])
    for (const phase of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const cover = crown(pixels, phase, turn)
      // A uniform blend leaves every pixel in between, for the card to dither.
      expect(share(cover, (v) => v > 0.02 && v < 0.98)).toBeLessThan(pixels > 200 ? 0.13 : 0.32)
      expect(Math.abs(mean(cover) - phase)).toBeLessThan(0.06)
    }
})

// A Rhine shrub of 2.2 m is 30 pixels high at its handover 70 m away.
it.each([
  ['Rhine', shrubDistanceScale],
  ['Havel', shrubScale],
])('opens a shrub of 30 pixels in fewer, larger clumps: %s', (_, scale) => {
  const partial = (across: number) => {
    let sum = 0
    for (const turn of [0, 0.7])
      for (const phase of [0.35, 0.5, 0.65])
        sum += share(crown(30, phase, turn, across), (v) => v > 0.02 && v < 0.98) / 6
    return sum
  }
  expect(partial(clumps)).toBeGreaterThan(0.45)
  expect(partial(clumps / scale)).toBeLessThan(0.3)
  expect(leafSpot('detail.w')).toContain(`(${clumps}./detail.w)`)
})

it('starts empty, ends complete, and never closes a gap twice', () => {
  for (const pixels of [30, 110, 323]) {
    expect(Math.max(...crown(pixels, 0))).toBe(0)
    expect(Math.min(...crown(pixels, 1))).toBe(1)
    let last = crown(pixels, 0)
    for (let i = 1; i <= 25; i++) {
      const next = crown(pixels, i / 25)
      expect(next.every((v, k) => v >= last[k] - 1e-6)).toBe(true)
      last = next
    }
  }
})

it('spreads the handover over many frames of a fast ride', () => {
  // 18 m of the ride at 45 km/h and 60 frames per second.
  const frames = (18 / 12.5) * 60
  let last = 0,
    jump = 0
  for (let i = 1; i <= frames; i++) {
    const now = mean(crown(110, Math.min(1, smooth(i / frames) * overlap)))
    jump = Math.max(jump, now - last)
    last = now
  }
  expect(last).toBe(1)
  expect(jump).toBeLessThan(0.055)
})

it('keeps one of the two silhouettes complete at all times', () => {
  for (let i = 0; i <= 100; i++) {
    const far = smooth(i / 100)
    expect(Math.max(far, 1 - far) * overlap).toBeGreaterThanOrEqual(1)
  }
})

it.each([
  ['Havel, nearest trees', 0.76 * 220, 220, 25],
  ['Havel, farthest trees', 0.76 * 1100, 1100, 25],
  ['Havel, shrubs', (0.76 * 240) / 2.8, 240 / 2.8, 3],
  ['Krefeld', 480, 620, 20],
  ['Rhine', 1160, 1450, 20],
])('grows plants at the last visible distance without a jump: %s', (_, start, end, height) => {
  const vanishing = { x: start, y: end }
  expect(grown(vanishing, end)).toBe(0)
  expect(grown(vanishing, start)).toBe(1)
  // Pixels of height per frame at 45 km/h, 60 frames per second and 900 lines.
  const metres = 12.5 / 60,
    focal = 965
  let last = 0
  for (let d = end; d > start; d -= metres) {
    const size = grown(vanishing, d)
    expect(size).toBeGreaterThanOrEqual(last)
    expect(((size - last) * height * focal) / d).toBeLessThan(1.5)
    // The former blend covered this share of the full silhouette.
    const blend = Math.min(1, (1 - smooth((d - start) / (end - start))) * overlap)
    expect(size * size).toBeCloseTo(blend, 6)
    last = size
  }
})
