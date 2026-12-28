import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  Group,
  type BufferGeometry,
  type DataTexture,
  type MeshLambertMaterial,
  type InstancedBufferGeometry,
  type InterleavedBufferAttribute,
  type Mesh,
  type ShaderMaterial,
} from 'three'
import { expect, it } from 'vitest'
import { createFernhain } from '../../src/fernhain'
import { groveGrowth, haze, inner } from '../../src/fernhain/groves'
import survey from '../../src/fernhain/groves.csv?raw'
import roofs from '../../src/fernhain/roofs.json'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fallback } from '../../src/havel-terrain/fallback'
import { refine } from '../../src/havel-terrain/lod'
import { fitRoad } from '../../src/havel-terrain/road'
import { sections } from '../../src/havel-course'
import { circuits } from '../../src/world/course'

const course = circuits.havel
const assets = process.env.STROM_ASSETS
const dry = () => 10

function stage(ground: (x: number, z: number) => number = dry) {
  const part = createFernhain(course, ground)
  const trees = part.root.children[0] as Mesh<InstancedBufferGeometry, ShaderMaterial>
  const town = part.root.children[1] as Mesh<BufferGeometry, MeshLambertMaterial>
  const buffer = (trees.geometry.getAttribute('site') as InterleavedBufferAttribute).data
  return { ...part, trees, town, buffer }
}

it('keeps all recorded groups and surveyed roof lines out of the riding corridor', () => {
  // Every point of the closed 3D polyline is within 24 m of one of
  // these samples. Project onto all segments only close to the limit.
  const coarse = course.sections(48)
  function distance(x: number, z: number, limit: number) {
    for (const p of coarse) {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 <= (limit + 24) ** 2)
        return course.project({ x, z }).separation
    }
    return Infinity
  }
  let closest = Infinity,
    outer = Infinity,
    count = 0
  for (const line of survey.trim().split('\n')) {
    const [east, south, row] = line.split(',')
    for (const entry of row.split(' ')) {
      const x = Number(east) + parseInt(entry.slice(0, 2), 16)
      const z = Number(south) + parseInt(entry.slice(2, 4), 16)
      const h = parseInt(entry.slice(4, 6), 16),
        w = parseInt(entry.slice(6, 8), 16)
      if (!/^[a-f0-9]{8}[0-7]$/.test(entry) || h < 10 || h > 28 || w < 10 || w > 68) throw Error(entry)
      const radius = distance(x, z, (Number(entry[8]) < 4 ? 185 : 25) + w / 2)
      closest = Math.min(closest, radius - w / 2)
      if (Number(entry[8]) < 4) outer = Math.min(outer, radius - w / 2)
      count++
    }
  }
  expect(count).toBe(17200)
  expect(closest).toBeGreaterThan(18)
  expect(outer).toBeGreaterThan(180)
  expect(outer).toBeLessThan(185)
  let minRoof = Infinity
  for (const [, h, eave, ...ring] of roofs) {
    if (h < 90 || h < eave || ring.length < 6 || ring.length % 2) throw Error('Invalid roof')
    for (let i = 0; i < ring.length; i += 2) {
      minRoof = Math.min(minRoof, distance(ring[i], ring[i + 1], 635))
    }
  }
  expect(roofs.length).toBe(310)
  expect(minRoof).toBeGreaterThan(600)
  expect(minRoof).toBeLessThan(635)
  console.info({ count, closest, outer, minRoof })
}, 30000)

it('moves the draw window only outside visible range and handles cuts, invalid ground and disposal', () => {
  const part = stage()
  const { buffer, trees, town, root } = part
  const map = trees.material.uniforms.atlas.value as DataTexture
  expect(map.image.width).toBe(512)
  expect(map.image.data?.length).toBe(512 * 512 * 4)
  const owner = new Group()
  owner.add(root)
  const ids = (x: number, z: number) => {
    const entries = new Set<number>()
    for (let j = 0; j < trees.geometry.instanceCount; j++) {
      const a = buffer.array[j * 6],
        b = buffer.array[j * 6 + 2]
      if ((x - a) ** 2 + (z - b) ** 2 < 3250 ** 2) entries.add(a * 65536 + b)
    }
    return entries
  }
  for (const distance of [9790, 4300, 19520, course.length - 1]) {
    const p = course.at(distance),
      target = course.at(distance + 62)
    part.update(p.x, p.z, 1)
    const version = buffer.version
    const before = ids(target.x, target.z)
    part.update(target.x, target.z, 2)
    expect(buffer.version).toBe(version)
    part.update(-24000, 24000, 3)
    expect(trees.visible).toBe(false)
    part.update(target.x, target.z, 4)
    const after = ids(target.x, target.z)
    expect(after.size).toBe(before.size)
    expect([...before].every((id) => after.has(id))).toBe(true)
    expect(before.size).toBeGreaterThan(1500)
  }
  const resources = [trees.geometry, trees.material, town.geometry, town.material, map]
  let calls = 0
  for (const r of resources) r.addEventListener('dispose', () => calls++)
  part.setDusk?.(true)
  part.setDusk?.(false)
  part.dispose()
  part.dispose()
  expect(calls).toBe(resources.length)
  expect(owner.children).toHaveLength(0)
  expect(root.children).toHaveLength(0)
  expect(map.image.data).toBeNull()
  const wet = stage((x) => (x > 0 ? NaN : -0.1))
  expect(wet.trees.visible || wet.town.visible).toBe(false)
  wet.dispose()
}, 30000)

// The growth only uses scalars, so its GLSL runs on the CPU as it is.
const grown = new Function(
  'kind',
  'seed',
  'd',
  `const { sqrt } = Math
  const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v-a)/(b-a))); return t*t*(3-2*t) }
  ${groveGrowth.replace(/float (?=\w+ =)/g, 'const ')} return grown`,
) as (kind: number, seed: number, d: number) => number

it('grows groups from the foot instead of leaving whole crowns half covered', () => {
  for (const seed of [0, 0.5, 0.999]) {
    expect(grown(4, seed, inner.hidden)).toBe(0)
    expect(grown(4, seed, inner.complete + inner.stagger[1])).toBe(1)
    expect(grown(0, seed, inner.hidden)).toBe(1)
    for (const kind of [0, 4]) {
      expect(grown(kind, seed, haze.complete)).toBe(1)
      expect(grown(kind, seed, haze.hidden)).toBe(0)
      // The tallest group at 45 km/h, 60 frames per second and 900 lines.
      let last = grown(kind, seed, haze.hidden)
      for (let d: number = haze.hidden; d > inner.hidden; d -= 12.5 / 60) {
        const size = grown(kind, seed, d)
        expect((Math.abs(size - last) * 28 * 1.24 * 965) / d).toBeLessThan(0.5)
        last = size
      }
    }
  }
  // Only the leaves decide on the alpha of a pixel, never the distance.
  const part = stage()
  const alpha = /float alpha=(.*);/.exec(part.trees.material.fragmentShader)![1]
  expect(alpha.match(/[a-z]\w*(\.\w+)?/gi)).toEqual(['smoothstep', 'sampleLeaf.a'])

  // Eye of frame 25 of the recorded ride at 19.82 km. The groups at x = 833 and
  // x = 868 showed the dot screen with 82 and 86 % coverage.
  const eye = { x: 985.387, z: -1721.757 }
  part.update(eye.x, eye.z, 0)
  const sizes = []
  for (let i = 0; i < part.trees.geometry.instanceCount * 6; i += 6) {
    const [x, , z, , , kind] = part.buffer.array.slice(i, i + 6)
    const d = Math.hypot(x - eye.x, z - eye.z)
    if (kind < 4 || (Math.abs(d - 665) > 1 && Math.abs(d - 680) > 1)) continue
    const bearing = Math.atan2(x - eye.x, z - eye.z)
    if (Math.abs(bearing - 0.2) > 0.04) continue
    const seed = x * 0.27148 + z * 0.38867
    sizes.push(grown(kind, seed - Math.floor(seed), d) ** 2)
  }
  expect(sizes.map((v) => v.toFixed(2)).sort()).toEqual(['0.82', '0.86'])
  part.dispose()
}, 30000)

function measure(ground: (x: number, z: number) => number, mode: string) {
  const part = stage(ground)
  const { trees, town, root, buffer } = part
  expect(root.children.length).toBeLessThanOrEqual(4)
  expect(root.children.some((m) => m.castShadow)).toBe(false)
  const faces = town.geometry.index!.count / 3
  const points = town.geometry.getAttribute('position')
  expect(points.array.every(Number.isFinite)).toBe(true)
  expect(faces).toBeGreaterThan(4900)
  const bytes =
    buffer.array.byteLength +
    trees.geometry.index!.array.byteLength +
    trees.geometry.attributes.position.array.byteLength +
    town.geometry.index!.array.byteLength +
    Object.values(town.geometry.attributes).reduce((s, a) => s + a.array.byteLength, 0)
  const atlas = trees.material.uniforms.atlas.value.image.data.byteLength
  const gpu = bytes + Math.ceil((atlas * 4) / 3)
  // Geometry stays on CPU, plus a copy of the grove records by block. The
  // atlas is released upon upload. This counts both copies even before release.
  const combined = gpu + bytes + atlas + 17200 * 12
  expect(combined).toBeLessThan(5_000_000)
  let peak = 0
  const counts = []
  for (let m = 0; m < course.length; m += 3) {
    const p = course.at(m)
    part.update(p.x, p.z, m / 7)
    const tris = faces + trees.geometry.instanceCount * 2
    counts.push(tris)
    peak = Math.max(peak, tris)
  }
  const median = counts.sort((a, b) => a - b)[Math.floor(counts.length / 2)]
  console.info({ mode, groups: buffer.count, faces, median, peak, gpu, combined })
  expect(peak).toBeLessThanOrEqual(30000)
  expect(buffer.count).toBeGreaterThan(16000)
  part.dispose()
}

it(
  'stays within the geometry and memory budget with every site enabled',
  () => measure(dry, 'dry'),
  30000,
)

it.skipIf(!assets).each(['base', 'dgm'])(
  'fits the whole lap on the %s terrain sampler',
  async (mode) => {
    const grid = {
      points: course.points,
      distances: course.distances,
      sections,
      spans: course.geography.spans,
    }
    const field =
      mode === 'base'
        ? fallback(grid)
        : await decode(
            new Response(
              readFileSync(join(assets!, 'havel-terrain/grunewald-v1.bin')),
            ).body!.pipeThrough(new DecompressionStream('gzip')),
          )
    fitRoad(field, grid)
    refine(field)
    measure(sampler(field), mode)
  },
  120000,
)
