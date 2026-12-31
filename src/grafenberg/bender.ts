import type { Surface } from '../world/geometry'
import { offset, type Section, type XYZ } from '../world/path'

// At these two exits the cycle path joins the tramway diagonally. Its
// outer edge stays paved through the width change up to the first kerb.
export function benderExit(s: number) {
  return (s >= 8077 && s < 8094) || (s >= 8736 && s < 8759)
}

// Start of the lowered OSM section and lateral position just inside the
// mapped footway. Through streets at 8732 and 8983 keep their asphalt.
export function benderDrive(start: number, sign: number) {
  if (sign > 0) {
    if (start === 8265) return 7.8
    if (start === 8911) return 7.3
  } else if (start === 8926) return -8.7
  return 0
}

type DriveEdge = { outer: number; edge: XYZ; driveEnd: boolean }

// Continue the lowered paving to the footway. The access road still
// passes under it and emerges behind it at the entrance to the yard.
export function paveDrive(
  stones: Surface,
  ground: (x: number, z: number) => number,
  a: Section,
  b: Section,
  u: DriveEdge,
  v: DriveEdge,
  end: number,
) {
  const rim = (p: Section) => {
    const q = offset(p, end)
    q.y = ground(q.x, q.z) + 0.075
    return q
  }
  const left = rim(a),
    right = rim(b)
  stones.quad(
    u.edge,
    left,
    right,
    v.edge,
    u.outer,
    a.distance,
    end - u.outer,
    b.distance - a.distance,
    0.87,
  )
  // Close the exposed edges down to the slabs, leaving shared seams open.
  function close(p: XYZ, q: XYZ) {
    stones.vertical(
      p,
      { ...p, y: p.y - 0.1 },
      { ...q, y: q.y - 0.1 },
      q,
      0,
      Math.hypot(p.x - q.x, p.z - q.z),
      0.6,
    )
  }
  close(left, right)
  if (u.driveEnd) close(u.edge, left)
  if (v.driveEnd) close(v.edge, right)
}

// DOP 349/5678 and 350/5678. Façade probes miss the open corners and
// driveways. Keep the slabs under the crossing streets, using the mapped
// footways and adjacent façades to estimate their depth in the shadows.
// [from, to, side, depth at start, depth at end], metres.
export const benderFrontages = [
  [8082, 8097, 1, 5, 8],
  [8097, 8115, 1, 8, 10],
  [8085, 8100, -1, 12, 9],
  [8100, 8115, -1, 9, 9],
  [8265, 8268, 1, 10, 10],
  [8724, 8736, 1, 5, 11],
  [8724, 8748, -1, 16, 14],
  [8904, 8916, 1, 11, 11],
  [8976, 8991, -1, 11, 11],
  [8979, 8994, 1, 12, 10],
]
