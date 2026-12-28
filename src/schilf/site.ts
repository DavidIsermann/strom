/** Local frame of the Fischereiamt, shared by the model, the quay wall and the
 * building mask. The origin is the SW corner of LoD2 DEBE04YY500005ou, U runs
 * along the long facade away from the lake and V towards the bridge. */
export const corner = { x: -2362.26, z: -2202.84 }
export const angle = Math.atan2(10.78, 22.78)
const c = Math.cos(angle),
  s = Math.sin(angle)

export function place(u: number, v: number) {
  return { x: corner.x + u * c - v * s, z: corner.z + u * s + v * c }
}

export function locate(x: number, z: number) {
  const dx = x - corner.x,
    dz = z - corner.z
  return { u: dx * c + dz * s, v: dz * c - dx * s }
}

/** Removes the generic solid of the Fischereiamt from Havelstadt. The disc
 * lies well inside the footprint, 7 m or more from every outer wall. */
export const exclusions = [{ ...place(12.6, -8.3), radius: 1 }]
