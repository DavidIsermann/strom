import type { Exclusion, Ground, Tree } from '../grunewald/plan'
import survey from './jaffe.json'
import { apron, tracks } from './yard'

type Spot = { x: number; z: number }
const near = (a: Spot, x: number, z: number, r: number) => (a.x - x) ** 2 + (a.z - z) ** 2 < r * r

// Construct the list once. Almost all of the Grunewald is outside this small rail yard.
const ballast = 1.6
const edges = apron.map((p, i) => [p, apron[(i + 1) % apron.length]] as const)
const lines = [
  ...edges.map(([a, b]) => [a, b, 0] as const),
  ...tracks.flatMap((t) => t.slice(1).map((q, i) => [t[i], q, ballast] as const)),
]
const points = [...apron, ...tracks.flat()]
const xs = points.map(([x]) => x)
const zs = points.map(([, z]) => z)
const left = Math.min(...xs) - ballast
const right = Math.max(...xs) + ballast
const top = Math.min(...zs) - ballast
const bottom = Math.max(...zs) + ballast

// Young stems on the right bank. Their crowns were fitted between the fence
// and the tracks for this ratio, see tools/messewest/yard.py.
const bankStem = 0.017
const bankMargin = 0.3

/** Inside the paved yard or on the ballast of a throat track. */
export function occupied(x: number, z: number, margin = 0) {
  if (x < left - margin || x > right + margin || z < top - margin || z > bottom + margin) return false
  let inside = false
  for (const [[a, b], [c, d]] of edges)
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside
  if (inside) return true
  return lines.some(([[a, b], [c, d], reach]) => {
    const u = c - a,
      v = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
    return near({ x: a + u * t, z: b + v * t }, x, z, reach + margin)
  })
}

/**
 * Complete the registered oaks along Jafféstraße and the scrub behind the
 * fence, and the young trees on the bank of the cutting to the right. The
 * result belongs to the shared forest batches, before street wells are
 * fitted. Keep the clearances of the scene, including every lamp post.
 */
export function plantJaffe(
  planned: readonly Tree[],
  ground: Ground,
  blocked: readonly Exclusion[],
): Tree[] {
  const trees = planned.filter((t) => !occupied(t.x, t.z))
  // Only the neighbourhood matters, not the 60,000 trees of the forest.
  const local = (p: Spot) => p.x > 840 && p.x < 1130 && p.z > -1945 && p.z < -1370
  const discs = blocked.filter(local)
  const stems = trees.filter((t) => local(t) && t.species !== 'S')
  const bushes = trees.filter((t) => local(t) && t.species === 'S')
  const loads = survey.loads.map((l) => ({
    x: l[1] as number,
    z: l[2] as number,
    r: (l[3] as number) / 2,
  }))
  function add(x: number, z: number, height: number, diameter: number, margin = diameter ? 1.9 : 0.8) {
    const bush = !diameter
    if (discs.some((d) => near(d, x, z, d.radius + margin))) return
    if (stems.some((t) => near(t, x, z, bush ? 1.3 : 4.4))) return
    if (bush && bushes.some((t) => near(t, x, z, 1.6))) return
    if (loads.some((l) => near(l, x, z, l.r + 1.6))) return
    const y = ground(x, z)
    if (!Number.isFinite(y) || y < 0.24) return
    const tree: Tree = { x, z, y, height, diameter, species: bush ? 'S' : 'L' }
    trees.push(tree)
    ;(bush ? bushes : stems).push(tree)
  }
  for (const [x, z, h, girth] of survey.oaks) add(x, z, h, girth / 100 / Math.PI)
  for (const [x, z, h] of survey.grove) add(x, z, h, 0.14)
  for (const [x, z, h] of survey.scrub) add(x, z, h, 0)
  for (const [x, z, h] of survey.bank) add(x, z, h, h * bankStem, bankMargin)
  return trees
}
