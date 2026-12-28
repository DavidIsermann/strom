import { Mesh, PerspectiveCamera, Scene, Vector3, type InstancedBufferGeometry } from 'three'
import type { ShaderMaterial } from 'three'
import { expect, it } from 'vitest'
import { canopyAtlas } from '../fernhain/atlas'
import { silhouettes } from '../flusslicht/silhouettes'
import { treeGrowth } from '../trees/coverage'
import { rhine } from '../trees/transitions'
import { circuits } from '../world/course'
import { createUferferne } from '.'
import { bankFoot, bankGrowth, corridor, haze, horizon, outer, range } from './material'

// The hand-over only uses scalars, so its GLSL runs on the CPU as it is.
const library = `
  const { max, sqrt } = Math
  const mod = (a, b) => a - b * Math.floor(a / b)
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const smoothstep = (a, b, v) => { const t = clamp((v-a)/(b-a), 0, 1); return t*t*(3-2*t) }
`
const script = (glsl: string) => glsl.replace(/float (?=\w+ =)/g, 'const ')
type Size = { grown: number; rise: number; bottom: number }
const group = new Function(
  'style',
  'seed',
  'distanceM',
  'height',
  'ground',
  'bank',
  `${library}${script(bankGrowth + bankFoot)} return { grown, rise, bottom }`,
) as (style: number, seed: number, d: number, height: number, ground: number, bank: number) => Size
const grown = (style: number, seed: number, d: number) => group(style, seed, d, 20, 6, 0).grown
const neighbour = new Function(
  'vanishing',
  'd',
  `${library}${script(treeGrowth).replace('transformed *= grown;', '')} return grown`,
) as (vanishing: { x: number; y: number }, d: number) => number

const seeds = [0, 0.25, 0.5, 0.75, 0.999]
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

it('grows every kind of group between fixed distances without a jump', () => {
  for (const seed of seeds)
    for (const style of [0, 4, 8, 12]) {
      const near = style & 4 ? corridor : outer
      const end = style & 8 ? horizon : range
      expect(grown(style, seed, near.hidden)).toBe(0)
      expect(grown(style, seed, near.complete + near.stagger[1])).toBe(1)
      expect(grown(style, seed, end - haze.length)).toBe(1)
      expect(grown(style, seed, end)).toBe(0)
      // The tallest group at 45 km/h, 60 frames per second and 900 lines.
      let last = 0
      for (let d: number = end; d > near.hidden; d -= 12.5 / 60) {
        const size = grown(style, seed, d)
        expect((Math.abs(size - last) * 29 * 1.15 * 965) / d).toBeLessThan(0.5)
        last = size
      }
    }
})

it('keeps at least one full height where a group overlaps a tree of Nordgruen', () => {
  const vanishing = { x: rhine.fade.start, y: rhine.fade.end }
  for (const seed of seeds)
    for (let d = rhine.fade.start; d < rhine.fade.end; d++)
      expect(Math.max(neighbour(vanishing, d), grown(4, seed, d))).toBeGreaterThan(0.99)
})

it('keeps the foot at the water datum at every size of the crown', () => {
  for (const height of [7, 20, 29])
    for (const ground of [0.5, 6, 14])
      for (let d = 2890; d < horizon; d += 5) {
        const { grown, rise, bottom } = group(8, 0.4, d, height, ground, 1)
        if (grown <= 0.01) continue
        const foot = ground - rise * (bottom + 0.13)
        // A foot that already stands in the ground deeper than the datum stays.
        expect(foot).toBeLessThan(-0.8 + 1e-6)
        expect(foot).toBeGreaterThan(Math.min(-0.8, ground - 0.13 * rise) - 1e-6)
      }
})

/** One group on screen. Each pixel averages the atlas, like its mipmaps do. */
function draw(pixels: Uint8Array, id: number, height: number, veil: number) {
  const size = Math.ceil(height)
  let area = 0,
    partial = 0
  const colour = [0, 0, 0]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0]
      const n = 12
      for (let j = 0; j < n * n; j++) {
        const u = Math.floor(((x + ((j % n) + 0.5) / n) / height) * 128)
        const v = Math.floor(((y + (Math.floor(j / n) + 0.5) / n) / height) * 128)
        if (u > 127 || v > 127) continue
        const p = 4 * ((id % 4) * 128 + u + 512 * ((id >> 2) * 128 + v))
        for (let c = 0; c < 4; c++) sum[c] += pixels[p + c] / 255 / (n * n)
      }
      const leaves = smooth(0.105, 0.59, sum[3])
      const alpha = leaves * veil
      area += alpha
      // Only the veil keeps these pixels from being solid.
      if (leaves > 0.98 && alpha < 0.98) partial++
      for (let c = 0; c < 3; c++) colour[c] += (alpha * sum[c]) / Math.max(0.37, sum[3])
    }
  return { area, partial, colour: colour.map((c) => c / area) }
}

it('approximates the previous crown area and colour without a veil over the leaves', () => {
  const atlas = canopyAtlas()
  const pixels = atlas.image.data as Uint8Array
  let veiled = 0
  // The smallest groups gain a few per cent, as their gaps close sooner.
  // Typical heights on screen in the run-out, corridor and outer hand-over.
  for (const height of [9, 20, 44])
    for (const cover of [0.35, 0.6, 0.85]) {
      const total = { before: 0, after: 0 }
      for (let id = 0; id < 16; id++) {
        const before = draw(pixels, id, height, cover)
        const after = draw(pixels, id, height * Math.sqrt(cover), 1)
        veiled += before.partial
        expect(after.partial).toBe(0)
        total.before += before.area
        total.after += after.area
        after.colour.forEach((c, i) => expect(Math.abs(c - before.colour[i])).toBeLessThan(0.04))
      }
      expect(Math.abs(total.after / total.before - 1)).toBeLessThan(0.07)
    }
  expect(veiled).toBeGreaterThan(1000)
  atlas.dispose()
})

it('lets only the leaves and the bank decide on alpha, and stays out of the mirror', () => {
  const part = createUferferne(circuits.long, () => 6)
  const mesh = part.root as Mesh<InstancedBufferGeometry, ShaderMaterial>
  const alpha = /float alpha = (.*);/.exec(mesh.material.fragmentShader)![1]
  expect(alpha.match(/[a-z]\w*(\.\w+)?/gi)).toEqual(['max', 'foot', 'smoothstep', 't.a'])
  // The water draws its own simplified banks. No copy of these groups can
  // disagree with their size, and none costs a draw call.
  const world = new Scene().add(mesh)
  const mirror = silhouettes(new Vector3(0, 1, 0))
  const camera = new PerspectiveCamera()
  mirror.update(new Scene(), camera)
  const count = mirror.scene.children.length
  mirror.update(world, camera)
  expect(mirror.scene.children).toHaveLength(count)
  mirror.dispose()
  part.dispose()
})
