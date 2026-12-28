type Parcels = readonly [number[][], number[]][]
type Surface = 'asphalt' | 'sidewalk' | 'mosaic' | 'motorway'
type Crossing = (z: number) => number
export type Paving = Record<Surface, Parcels>

/** The pavement data has 5 cm delta-encoded rings with holes. Index horizontal
 * ray crossings by metre, including only one end of each non-horizontal edge.
 * This keeps the lookup cheap for the tens of thousands of forest points. */
export function crossings(parcels: Parcels) {
  const rows = new Map<number, Crossing[]>()
  function edge(x: number, z: number, u: number, v: number) {
    if (z === v) return
    const a = Math.min(z, v),
      b = Math.max(z, v)
    const at = (y: number) => (y >= a && y < b ? x + (u - x) * ((y - z) / (v - z)) : -Infinity)
    for (let i = Math.floor(a / 20); i < Math.ceil(b / 20); i++) {
      const row = rows.get(i)
      if (row) row.push(at)
      else rows.set(i, [at])
    }
  }
  for (const [rings] of parcels) {
    let x = 0,
      z = 0
    for (const ring of rings) {
      x += ring[0]
      z += ring[1]
      const firstX = x,
        firstZ = z
      for (let i = 2; i < ring.length; i += 2) {
        const u = x + ring[i],
          v = z + ring[i + 1]
        edge(x, z, u, v)
        x = u
        z = v
      }
      edge(x, z, firstX, firstZ)
    }
  }
  return (x: number, z: number) => {
    const row = rows.get(Math.floor(z))
    if (!row) return false
    let inside = false
    for (const at of row) if (at(z * 20) > x * 20) inside = !inside
    return inside
  }
}
