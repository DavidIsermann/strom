type Point = { x: number; y: number; z: number }
export type Exclusion = { x: number; z: number; radius: number }
export type Options = {
  route: Point[]
  eastBank: Point[]
  westBank: Point[]
  bridges: { name: string; points: Point[] }[]
  basins: Point[][]
}

type Edge = {
  x: number
  z: number
  u: number
  v: number
  left: number
  right: number
  top: number
  bottom: number
  radiusSq: number
}

function distanceSq(x: number, z: number, a: number, b: number, c: number, d: number) {
  const dx = c - a,
    dz = d - b
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
  return (a + t * dx - x) ** 2 + (b + t * dz - z) ** 2
}

function side(a: number, b: number, c: number, d: number, x: number, z: number) {
  return (c - a) * (z - b) - (d - b) * (x - a)
}

function crosses(edge: Edge, a: number, b: number, c: number, d: number) {
  const { x, z, u, v, radiusSq } = edge
  return (
    (side(a, b, c, d, x, z) * side(a, b, c, d, u, v) < 0 &&
      side(x, z, u, v, a, b) * side(x, z, u, v, c, d) < 0) ||
    distanceSq(x, z, a, b, c, d) <= radiusSq ||
    distanceSq(u, v, a, b, c, d) <= radiusSq ||
    distanceSq(a, b, x, z, u, v) <= radiusSq ||
    distanceSq(c, d, x, z, u, v) <= radiusSq
  )
}

function hit(edge: Edge, xyz: Float32Array, i: number, j: number, k: number) {
  const a = xyz[3 * i],
    b = xyz[3 * i + 2],
    c = xyz[3 * j],
    d = xyz[3 * j + 2],
    e = xyz[3 * k],
    f = xyz[3 * k + 2]
  if (
    Math.max(a, c, e) < edge.left ||
    Math.min(a, c, e) > edge.right ||
    Math.max(b, d, f) < edge.top ||
    Math.min(b, d, f) > edge.bottom
  )
    return false
  if (crosses(edge, a, b, c, d) || crosses(edge, c, d, e, f) || crosses(edge, e, f, a, b)) return true
  // A short segment can be completely enclosed by a roof triangle.
  const { x, z } = edge
  const s = side(a, b, c, d, x, z),
    t = side(c, d, e, f, x, z),
    r = side(e, f, a, b, x, z)
  return (s > 0 && t > 0 && r > 0) || (s < 0 && t < 0 && r < 0)
}

const bin = (z: number) => Math.floor(z / 64)

function waterBody(ring: Point[]) {
  const bins = new Map<number, [Point, Point][]>()
  let prev = ring.at(-1)!
  for (const p of ring) {
    for (let i = bin(Math.min(p.z, prev.z)); i <= bin(Math.max(p.z, prev.z)); i++) {
      let row = bins.get(i)
      if (!row) bins.set(i, (row = []))
      row.push([prev, p])
    }
    prev = p
  }
  return (x: number, z: number) => {
    let inside = false
    for (const [a, b] of bins.get(bin(z)) ?? []) {
      if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) inside = !inside
    }
    return inside
  }
}

/** Test full projected triangles, including facade relief and the closing lap segment. */
export function clearance(
  { route, eastBank, westBank, basins, bridges }: Options,
  exclusions: Exclusion[],
) {
  const bins = new Map<number, Edge[]>()
  function add(x: number, z: number, u: number, v: number, radius: number) {
    const edge = {
      x,
      z,
      u,
      v,
      left: Math.min(x, u) - radius,
      right: Math.max(x, u) + radius,
      top: Math.min(z, v) - radius,
      bottom: Math.max(z, v) + radius,
      radiusSq: radius ** 2,
    }
    for (let i = bin(edge.top); i <= bin(edge.bottom); i++) {
      let bucket = bins.get(i)
      if (!bucket) bins.set(i, (bucket = []))
      bucket.push(edge)
    }
  }
  function line(points: Point[], width: number, closed = false) {
    for (let i = closed ? 0 : 1; i < points.length; i++) {
      const a = points.at(i - 1)!,
        b = points[i]
      add(a.x, a.z, b.x, b.z, width)
    }
  }
  line(route, 3.05, true)
  for (const { name, points } of bridges) {
    // Also protect the space under the decks where the course changes levels.
    line(points, name === 'Drehbrücke' ? 5 : name === 'Flughafenbrücke' ? 17 : 13)
  }
  const rings = basins.slice()
  if (eastBank.length > 1 && westBank.length > 1) {
    const end = eastBank.at(-1)!
    const d = (p: Point) => (p.x - end.x) ** 2 + (p.z - end.z) ** 2
    rings.push([
      ...eastBank,
      ...(d(westBank[0]) < d(westBank.at(-1)!) ? westBank : westBank.slice().reverse()),
    ])
  }
  for (const ring of rings) line(ring, 0.3, true)
  const water = rings.map(waterBody)

  return (
    xyz: Float32Array,
    indices: Uint32Array,
    first: number,
    count: number,
    start: number,
    end: number,
    cx: number,
    cz: number,
  ) => {
    // The custom sites use circles around cadastral centres. Testing facade
    // corners here would also erase adjacent row houses at the market.
    for (const { x, z, radius } of exclusions) {
      if ((cx - x) ** 2 + (cz - z) ** 2 <= radius ** 2) return false
    }
    if (water.some((contains) => contains(xyz[3 * first], xyz[3 * first + 2]))) return false
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity
    for (let i = first * 3; i < (first + count) * 3; i += 3) {
      left = Math.min(left, xyz[i])
      right = Math.max(right, xyz[i])
      top = Math.min(top, xyz[i + 2])
      bottom = Math.max(bottom, xyz[i + 2])
    }
    for (let i = bin(top); i <= bin(bottom); i++) {
      for (const edge of bins.get(i) ?? []) {
        if (edge.left > right || edge.right < left || edge.top > bottom || edge.bottom < top) continue
        for (let j = start; j < end; j += 3) {
          if (hit(edge, xyz, indices[j], indices[j + 1], indices[j + 2])) return false
        }
      }
    }
    return true
  }
}
