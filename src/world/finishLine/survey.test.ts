import { mkdirSync, writeFileSync } from 'node:fs'
import { InstancedMesh, Mesh, Vector3, type Object3D } from 'three'
import { it, vi } from 'vitest'
import type { Circuit } from '../course'
import { passages } from '../../../tools/clearance/passages'

const { out, walkers } = vi.hoisted(() => ({
  out: process.env.STROM_FINISH_OUT,
  walkers: [] as number[][],
}))
// Reads the complete scenes once and stores what stands beside the road. See README.md.
const reach = 8,
  step = 0.05,
  cells = 320

/** Keep the part of a convex polygon where `side` is positive. */
function clip(points: Vector3[], side: (p: Vector3) => number) {
  const kept: Vector3[] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    const a = side(p),
      b = side(q)
    if (a >= 0) kept.push(p)
    if (a >= 0 !== b >= 0) kept.push(p.clone().lerp(q, a / (a - b)))
  })
  return kept
}

function inspection(course: Circuit) {
  const n = course.points.length
  const index = new Map(course.distances.map((s, i) => [s, i]))
  const solid = new Uint8Array(n * cells),
    floor = new Float32Array(n * cells).fill(-9),
    // The same without the terrain: what carries a foot on a bridge or on the quay.
    deck = new Float32Array(n * cells).fill(-9)
  let natural = false
  const normal = new Vector3(),
    u = new Vector3(),
    v = new Vector3()
  const sweep = passages(
    course,
    { left: reach, right: reach, floor: -1.5, height: 4.1 },
    (s, prism, { a, b, c }) => {
      const row = index.get(s)! * cells
      let inside = clip([a.clone(), b.clone(), c.clone()], (p) => p.z - prism.min.z)
      inside = clip(inside, (p) => prism.max.z - p.z)
      const bins = (part: Vector3[], visit: (bin: number, x: number) => void) => {
        if (!part.length) return
        const from = Math.floor((Math.min(...part.map((p) => p.x)) + reach) / step + 1e-6)
        const to = Math.floor((Math.max(...part.map((p) => p.x)) + reach) / step - 1e-6)
        for (let i = Math.max(0, from); i <= Math.min(cells - 1, to); i++)
          visit(row + i, (i + 0.5) * step - reach)
      }
      for (const [bit, low, high] of [
        [1, 0.35, 1.45],
        // A slim panel set low under a bridge reaches 2.88 m with its slanted cap.
        [2, 1.45, 2.96],
        [4, 2.96, 4.1],
      ])
        bins(
          clip(
            clip(inside, (p) => p.y - low),
            (p) => high - p.y,
          ),
          (i) => (solid[i] |= bit),
        )
      normal.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize()
      if (Math.abs(normal.y) < 0.7) return
      const z = (prism.min.z + prism.max.z) / 2
      const base = clip(
        clip(inside, (p) => p.y + 1.5),
        (p) => 0.35 - p.y,
      )
      const top = Math.max(...base.map((p) => p.y)),
        bottom = Math.min(...base.map((p) => p.y))
      bins(base, (i, x) => {
        const y = a.y - (normal.x * (x - a.x) + normal.z * (z - a.z)) / normal.y
        // Where a slope only grazes the segment, its plane runs on above what it covers here.
        const edge = (i % cells) * step - reach
        const strip = clip(
          clip(base, (p) => p.x - edge),
          (p) => edge + step - p.x,
        )
        const reached = strip.length ? Math.max(...strip.map((p) => p.y)) : top
        const height = Math.min(reached, Math.max(bottom, y))
        floor[i] = Math.max(floor[i], height)
        if (!natural) deck[i] = Math.max(deck[i], height)
      })
    },
  )
  const totals: Record<string, number> = {}
  const room = { bins: [] as number[][] }
  function scan(
    root: Object3D,
    options: { include?: (mesh: Mesh) => boolean; label?: string; terrain?: boolean } = {},
  ) {
    const { include = () => true, label = root.name } = options
    natural = !!options.terrain
    let used = false
    root.traverse((node) => {
      if (node instanceof Mesh && include(node) && !(node instanceof InstancedMesh && !node.count))
        used = true
    })
    if (!used) throw new Error('Empty geometry: ' + label)
    totals[label] = 1
    sweep(root, include)
  }
  return {
    scan,
    totals,
    wind: [],
    camera: [],
    body: [],
    get room() {
      mkdirSync(out!, { recursive: true })
      writeFileSync(`${out}/${course.id}.solid`, solid)
      writeFileSync(`${out}/${course.id}.floor`, new Uint8Array(floor.buffer))
      writeFileSync(`${out}/${course.id}.deck`, new Uint8Array(deck.buffer))
      writeFileSync(`${out}/${course.id}.people`, JSON.stringify(walkers.splice(0)))
      return room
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
// People are left out of the triangle sweep. Record where they stand and walk.
vi.mock('../../promenade-people/motion', async (original) => {
  const motion = await original<typeof import('../../promenade-people/motion')>()
  const createMotion: typeof motion.createMotion = (person, speed) => {
    walkers.push([person, ...(person.path ?? [])].flatMap(({ x, z }) => [x, z]))
    return motion.createMotion(person, speed)
  }
  return { ...motion, createMotion }
})
// Same scenes and mocks as the ordinary clearance test, but with the inspection above.
if (out) await import('../../../tools/clearance/live.test')
else it.skip('needs STROM_FINISH_OUT and STROM_ASSETS')
