import type { XYZ } from '../../src/world/path'
import { falloff, globe, haze, kinds, lightField, shoulder, stride } from '../../src/world/lamplight'

export type Lamp = XYZ & { kind: 0 | 1 | 2 }
type Field = ReturnType<typeof lightField>

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Share of a lens above the plane of a surface, as in lightOnPath. */
export const seen = (lamp: XYZ, p: XYZ, n: XYZ) =>
  step(-globe, globe, (lamp.x - p.x) * n.x + (lamp.y - p.y) * n.y + (lamp.z - p.z) * n.z)

/** Light of one lamp as in lightOnPath, without its fade. Unless a normal is
 * given, the surface is level ground. */
export function pool(lamp: Lamp, p: XYZ, n: XYZ = { x: 0, y: 1, z: 0 }) {
  const high = +(lamp.kind === kinds.high)
  const up = lamp.y - p.y
  const radial = Math.max(0, 1 - falloff[lamp.kind] * ((lamp.x - p.x) ** 2 + (lamp.z - p.z) ** 2))
  return (
    radial *
    radial *
    step(0, 2.8, up) *
    (1 - step(5.3 + 4.9 * high, 9 + 4 * high, up)) *
    seen(lamp, p, n)
  )
}

/** The lamps a pixel at this place visits, read from the uploaded texels. */
export function visited(field: Field, x: number, z: number): Lamp[] {
  const entry = field.entry(x, z)
  const first = Math.floor(entry / stride)
  const data = field.list.image.data as Float32Array
  return Array.from({ length: entry % stride }, (_, i) => {
    const [lx, y, lz, kind] = data.subarray(4 * (first + i))
    return { x: lx, y, z: lz, kind: kind as Lamp['kind'] }
  })
}

/** A fixed place with its share of light from street and pendant lamps. */
export function place(field: Field, p: XYZ) {
  let lamp = 0,
    pendant = 0
  for (const l of visited(field, p.x, p.z)) {
    if (l.kind === kinds.pendant) pendant += pool(l, p)
    else lamp += pool(l, p)
  }
  return {
    p,
    /** Warm light as the camera sees it from this distance. */
    spill: (range: number) =>
      range >= haze.lamp[1]
        ? 0
        : shoulder(
            lamp * (1 - step(...haze.lamp, range)) + pendant * (1 - step(...haze.pendant, range)),
          ),
    /** Steepest change per metre between eye and place. */
    slope: 1.5 * (lamp / (haze.lamp[1] - haze.lamp[0]) + pendant / (haze.pendant[1] - haze.pendant[0])),
  }
}

/** The previous five slots around the rider. Kept as a control: the ride
 * below has to flag their hand-off, otherwise it proves nothing. */
export function budget(lamps: readonly Lamp[], at: XYZ) {
  const near: { l: Lamp; d: number }[] = []
  for (const l of lamps) {
    const d = Math.hypot(l.x - at.x, l.z - at.z)
    if (d >= 85 || l.y < at.y - 1 || l.y > at.y + (l.kind === kinds.high ? 15 : 11)) continue
    near.push({ l, d })
  }
  near.sort((a, b) => a.d - b.d)
  const reach = near[5]?.d ?? 85
  const slots = near.slice(0, 5).map(({ l, d }) => ({ l, w: step(0, 10, reach - d) }))
  return (p: XYZ) => slots.reduce((sum, { l, w }) => sum + w * pool(l, p), 0)
}
