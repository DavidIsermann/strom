import { mkdirSync, writeFileSync } from 'node:fs'
import { InstancedMesh, Mesh, type Object3D, type Triangle } from 'three'
import { it, vi } from 'vitest'
import { passages } from '../../../tools/clearance/passages'
import type { Circuit } from '../course'
import { across, columns, grid, reach, slice, span, starts } from './survey.fixture'

// Reads the complete scenes once and stores everything that stands or lies beside the road. See README.md.
const { out, walkers } = vi.hoisted(() => ({
  out: process.env.STROM_CROWD_OUT,
  walkers: [] as { action: string; line: number[] }[],
}))

type Corner = [x: number, y: number, z: number]
/** Keep the part of a convex polygon on one side of `at` along its z axis. */
function cut(points: Corner[], at: number, sign: number) {
  const kept: Corner[] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    const a = sign * (p[2] - at),
      b = sign * (q[2] - at)
    if (a >= 0) kept.push(p)
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b)
      kept.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), at])
    }
  })
  return kept
}

// Both Paderborn scenes use the same terrain and driving line. With STROM_FALLBACK=1
// the second pass adds its walls and ground surfaces to the first pass in memory.
let paderborn: { solid: Uint32Array; deck: Float32Array } | undefined

function inspection(course: Circuit) {
  const first = starts(course)
  const rows = first[first.length - 1]
  const edge = new Map(course.distances.map((s, i) => [s, i]))
  const combine = course.id === 'haxterberg' && process.env.STROM_FALLBACK === '1'
  const previous = combine ? paderborn : undefined
  const solid = previous?.solid ?? new Uint32Array(rows * columns)
  const deck = previous?.deck ?? new Float32Array(rows * columns).fill(-9)
  if (combine) paderborn = { solid, deck }
  function fill(cell: number, low: number, high: number) {
    const from = Math.max(0, slice(low)),
      to = Math.min(31, slice(high))
    for (let k = from; k <= to; k++) solid[cell] |= 1 << k
  }
  function visit(s: number, _: unknown, { a, b, c }: Triangle) {
    const i = edge.get(s)!
    const count = first[i + 1] - first[i]
    const corners: Corner[] = [a, b, c].map(({ x, y, z }) => [x, y, z])
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z
    const vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const level = Math.abs(ny) > 0.7 * Math.hypot(nx, ny, nz)
    const z0 = Math.max(0, Math.floor(Math.min(a.z, b.z, c.z) / span)),
      z1 = Math.min(count - 1, Math.floor(Math.max(a.z, b.z, c.z) / span))
    for (let row = z0; row <= z1; row++) {
      const part = cut(cut(corners, row * span, 1), (row + 1) * span, -1)
      if (!part.length) continue
      let left = Infinity,
        right = -Infinity,
        low = Infinity,
        high = -Infinity
      for (const [x, y] of part) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        low = Math.min(low, y)
        high = Math.max(high, y)
      }
      const from = Math.max(0, Math.floor((left + reach) / across)),
        to = Math.min(columns - 1, Math.floor((right + reach) / across))
      const z = (row + 0.5) * span
      for (let column = from; column <= to; column++) {
        const cell = (first[i] + row) * columns + column
        if (!level) {
          fill(cell, low, high)
          continue
        }
        const x = (column + 0.5) * across - reach
        const plane = a.y - (nx * (x - a.x) + nz * (z - a.z)) / ny
        const y = Math.min(high, Math.max(low, plane))
        fill(cell, y, y)
        if (y < grid.floor) deck[cell] = Math.max(deck[cell], y)
      }
    }
  }
  const sweep = passages(
    course,
    { left: reach, right: reach, floor: grid.low, height: grid.high },
    visit,
  )
  const totals: Record<string, number> = {}
  const room = { bins: [] as number[][] }
  function scan(
    root: Object3D,
    options: { include?: (mesh: Mesh) => boolean; label?: string; terrain?: boolean } = {},
  ) {
    const { include = () => true, label = root.name } = options
    let used = false
    root.traverse((node) => {
      if (node instanceof Mesh && include(node) && !(node instanceof InstancedMesh && !node.count))
        used = true
    })
    if (!used) throw new Error('Empty geometry: ' + label)
    totals[label] = 1
    // The height sampler describes the terrain exactly, also under a road or a wall.
    if (!options.terrain) sweep(root, include)
  }
  return {
    scan,
    totals,
    wind: [],
    camera: [],
    body: [],
    room,
    saveSurvey(fallback: boolean) {
      const name = course.id + (fallback ? '-offline' : '')
      mkdirSync(out!, { recursive: true })
      writeFileSync(`${out}/${name}.solid`, new Uint8Array(solid.buffer))
      writeFileSync(`${out}/${name}.deck`, new Uint8Array(deck.buffer))
      writeFileSync(`${out}/${name}.people`, JSON.stringify(walkers.splice(0)))
    },
  }
}

vi.mock('../../../tools/clearance/inspection', () => ({
  rider: { left: 0.85, right: 0.85, floor: 0.09, height: 2.2 },
  inspection,
}))
vi.mock('../../trees/atlas', async (original) => ({
  ...(await original<typeof import('../../trees/atlas')>()),
  paintAtlas: () => ({ dispose() {} }),
}))
// People are left out of the triangle sweep. Record where they stand, sit and walk.
vi.mock('../../promenade-people/motion', async (original) => {
  const motion = await original<typeof import('../../promenade-people/motion')>()
  const createMotion: typeof motion.createMotion = (person, speed) => {
    const line = [person, ...(person.path ?? [])].flatMap(({ x, z }) => [x, z])
    walkers.push({ action: person.action, line })
    return motion.createMotion(person, speed)
  }
  return { ...motion, createMotion }
})
// Same scenes and mocks as the ordinary clearance test, but with the inspection above.
if (out) await import('../../../tools/clearance/live.test')
else it.skip('needs STROM_CROWD_OUT and STROM_ASSETS')
