export type Point = { x: number; y: number; z: number }

export type CityOptions = {
  exclude?: (x: number, z: number) => boolean
  route: Point[]
  eastBank: Point[]
  westBank: Point[]
  landmarks: { name: string; point: Point }[]
}

export type Roof = { outside: Point[]; holes: Point[][] }

export function readRoofs(row: number[]): Roof[] {
  const faces: Roof[] = []
  let i = 5
  while (i < row.length) {
    const n = row[i++]
    const ring: Point[] = []
    for (let k = 0; k < Math.abs(n); k++) {
      const x = row[0] + row[i++] / 10
      const z = row[1] + row[i++] / 10
      const y = row[4] < 0 ? (row[i++] - row[4]) / 10 : row[4] / 10
      ring.push({ x, z, y })
    }
    if (n > 0) faces.push({ outside: ring, holes: [] })
    else faces[faces.length - 1].holes.push(ring)
  }
  return faces
}

type Segment = { a: Point; b: Point }
const BIN = 64
const bin = (z: number) => Math.floor(z / BIN)

// Narrow buckets across the river keep queries local, even on densely sampled tracks.
function segments(line: Point[], padding: number) {
  const bins = new Map<number, Segment[]>()
  function put(a: Point, b: Point) {
    const edge = { a, b }
    for (let i = bin(Math.min(a.z, b.z) - padding); i <= bin(Math.max(a.z, b.z) + padding); i++) {
      let bucket = bins.get(i)
      if (!bucket) bins.set(i, bucket = [])
      bucket.push(edge)
    }
  }
  for (let i = 1; i < line.length; i++) put(line[i - 1], line[i])
  if (line.length === 1) put(line[0], line[0])
  return { bins, put }
}

function distanceSq(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
  return (a.x + t * dx - p.x) ** 2 + (a.z + t * dz - p.z) ** 2
}

function turn(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
}

function crosses(a: Point, b: Point, c: Point, d: Point, radius: number) {
  return (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0)
    || distanceSq(a, c, d) < radius ** 2 || distanceSq(b, c, d) < radius ** 2
    || distanceSq(c, a, b) < radius ** 2 || distanceSq(d, a, b) < radius ** 2
}

function onWater(bins: Map<number, Segment[]>, x: number, z: number) {
  let inside = false
  for (const { a, b } of bins.get(bin(z)) ?? []) {
    if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) {
      inside = !inside
    }
  }
  return inside
}

export function prepareSite({ route, eastBank, westBank, landmarks }: CityOptions) {
  // At the bend below Oberkassel the same latitude crosses the Rhine twice.
  // Use the entire water polygon instead of assuming one east/west interval per z.
  const west = westBank.slice()
  const water = eastBank.length > 1 && west.length > 1
  if (water && Math.abs(eastBank[0].z - west[0].z) < Math.abs(eastBank[0].z - west[west.length - 1].z)) {
    west.reverse()
  }
  const river = segments(water ? [...eastBank, ...west, eastBank[0]] : [], 0)
  const obstacles = segments(route, 6)
  // The course also names existing buildings (e.g. Mannesmann) as points of interest.
  // Reserve only the landmarks rendered separately.
  for (const { name, point } of landmarks) {
    if (/Rheinturm|Gehry|Neuer Zollhof|Schloss?turm|Lambertus|Landtag|Stadttor|Tonhalle/i.test(name)) {
      obstacles.put(point, point)
    }
  }
  for (const bank of [eastBank, westBank]) {
    for (let i = 1; i < bank.length; i++) obstacles.put(bank[i - 1], bank[i])
  }

  return (x: number, z: number, roofs: Roof[]) => {
    if (onWater(river.bins, x, z)) return null
    for (const { outside } of roofs) {
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
      for (const p of outside) {
        minX = Math.min(minX, p.x)
        minZ = Math.min(minZ, p.z)
        maxX = Math.max(maxX, p.x)
        maxZ = Math.max(maxZ, p.z)
      }
      for (let i = bin(minZ); i <= bin(maxZ); i++) {
        const bucket = obstacles.bins.get(i)
        if (!bucket) continue
        for (const { a, b } of bucket) {
          if (Math.max(a.x, b.x) < minX - 6 || Math.min(a.x, b.x) > maxX + 6
            || Math.max(a.z, b.z) < minZ - 6 || Math.min(a.z, b.z) > maxZ + 6) continue
          // The containment test also handles an isolated point inside a large footprint.
          let inside = false
          let p = outside[outside.length - 1]
          for (const q of outside) {
            if (crosses(p, q, a, b, 6)) return null
            if ((p.z > a.z) !== (q.z > a.z) && a.x < p.x + (q.x - p.x) * (a.z - p.z) / (q.z - p.z)) {
              inside = !inside
            }
            p = q
          }
          if (inside) return null
        }
      }
    }
    // Upper promenade levels differ from the lower towpath. Interpolate nearby
    // building/park anchors, falling back to the nominal 6 m away from the course.
    let height = 6, weight = 1
    for (const { point } of landmarks) {
      if (point.y <= 2 || point.y > 12) continue
      const d2 = (point.x - x) ** 2 + (point.z - z) ** 2
      const w = 45000 / (2500 + d2)
      height += point.y * w
      weight += w
    }
    return height / weight
  }
}
