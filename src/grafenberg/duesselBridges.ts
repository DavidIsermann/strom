import type { Group } from 'three'
import { clamp, mix, type XYZ } from '../world/path'
import type { Field } from './field'
import { site } from './site'

const bridgeRange = 365
const railingRange = 220
const concrete = 0xaaa79c
const asphalt = 0x57595b
const steel = 0x475358
const shadow = 0x77766f
const up = (p: XYZ, height: number) => ({ ...p, y: p.y + height })
const footing = (p: XYZ) => ({ ...p, y: 9.55 })

// Corners of OSM 1571900599 and 1571985065 in scene metres, left and
// right on the near bank, then on the far bank. The road crosses obliquely:
// the two ends of each arch must follow the banks, not the road normal.
const crossings = [
  {
    name: 'Otto-Petersen-Straße',
    near: [3231.53, -1332.55, 3214.1, -1339.51],
    far: [3247.09, -1306.93, 3229.63, -1314.05],
    road: true,
  },
  {
    name: 'Düsselsteg',
    near: [3415.56, -1169.66, 3413.35, -1171.38],
    far: [3405.14, -1156.84, 3402.77, -1158.79],
    road: false,
  },
]

export function duesselBridges(root: Group, ground: Field['ground']) {
  return crossings.map(({ name, near, far, road }) => {
    const centre = { x: (near[0] + far[2]) / 2, z: (near[1] + far[3]) / 2, y: 0 }
    const { faces, trim: rail, finish } = site(name, centre, 0, bridgeRange, railingRange)
    const length = road ? 30 : 16.5
    // DOM1 over the water. Lower the first end of the footbridge to meet
    // the smoothed riding shoulder. The DGM itself only contains the bed.
    function deck(s: number, u: number): XYZ {
      const t = s / length
      const x = mix(mix(near[0], near[2], u), mix(far[0], far[2], u), t)
      const z = mix(mix(near[1], near[3], u), mix(far[1], far[3], u), t)
      const y = road ? 13.56 + 0.06 * 4 * t * (1 - t) : mix(11.93, 12.32, t) + 0.35 * 4 * t * (1 - t)
      return { x: x - centre.x, y, z: z - centre.z }
    }
    // Continue over the sloping cut until the surveyed approaches are
    // back on dry ground. Spread the two paved edges to the mapped walks.
    function top(s: number, u: number) {
      // DGM1 along Otto-Petersen-Straße rises from 12.86 to 13.49 m.
      // Taper the east margin where the riding bed approaches the street.
      const edge = u === 0 && road ? 0.17 * clamp((-s - 22) / 12, 0, 1) : u
      const p = deck(s, edge)
      if (s < 0) {
        const height = 13.56 + s * 0.017
        const base = ground(p.x + centre.x, p.z + centre.z) + (u === 0 ? -0.08 : 0.042)
        const weight = u === 0 ? clamp((s + 13) / 5, 0, 1) : clamp((s + 44) / 16, 0, 1)
        p.y = mix(base, height, weight)
      } else if (s > length) {
        const span = road ? 14 : 4.5
        const foot = deck(length + span, u)
        const t = (s - length) / span
        p.y = mix(deck(length, u).y, ground(foot.x + centre.x, foot.z + centre.z) + 0.04, t * t)
      }
      return p
    }
    const steps = road ? 16 : 10
    const start = (2 * length) / steps,
      end = ((steps - 2) * length) / steps
    const rows = [
      ...(road ? [-44, -40, -36, -32, -28, -24, -20, -16, -12, -10, -7.6, -3.9, -2] : []),
      ...Array.from({ length: steps + 1 }, (_, i) => (length * i) / steps),
      ...(road ? [33, 36, 40, 44] : [18.5, 21]),
    ]
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i]
      const strip = (l: number, r: number, color: number) =>
        faces.quad(top(a, l), top(a, r), top(b, r), top(b, l), color)
      if (road) {
        strip(0, 0.19, b <= -10 ? 0x78884c : concrete)
        strip(0.19, 0.75, asphalt)
        strip(0.75, 1, concrete)
      } else strip(0, 1, asphalt)

      // An arched soffit on the street bridge, a simple slab on the
      // smaller crossing. Close both abutments down into the bank.
      const opening = a >= start && b <= end
      function bottom(s: number, u: number) {
        const p = top(s, u)
        if (!opening) return footing(p)
        const t = (2 * s - start - end) / (end - start)
        return up(p, road ? -0.57 - 2.9 * t * t : -0.33)
      }
      for (const u of [0, 1]) {
        faces.quad(top(a, u), top(b, u), bottom(b, u), bottom(a, u), b <= -10 ? 0x79854c : concrete)
      }
      if (opening) {
        faces.quad(bottom(a, 0), bottom(b, 0), bottom(b, 1), bottom(a, 1), shadow)
        for (const s of [a, b])
          if (s === start || s === end) {
            const left = bottom(s, 0),
              right = bottom(s, 1)
            faces.quad(left, right, footing(right), footing(left), shadow)
          }
      }
    }
    // Footpath from the north approach to the riverside path (sites 317).
    // Keep its mouth open before the railing and land outside the riding bed.
    if (road) {
      const a = top(-7.6, 0),
        b = top(-3.9, 0)
      const foot = (x: number, z: number) => ({
        x: x - centre.x,
        z: z - centre.z,
        y: ground(x, z) + 0.054,
      })
      const c = foot(3240.45, -1331.9),
        d = foot(3241.34, -1334.1)
      faces.quad(a, b, c, d, 0xb9ac91)
      for (const [p, q] of [
        [a, d],
        [b, c],
      ])
        faces.quad(p, q, up(q, -1.45), up(p, -1.45), concrete)
    }
    for (const u of [0.03, 0.97]) {
      let last: XYZ | undefined
      for (let i = road ? 0 : 1; i <= steps; i++) {
        const p = deck((length * i) / steps, u)
        rail.beam(p, up(p, 1.14), 0.045, steel, false)
        if (last)
          for (const h of [0.31, 0.72, 1.12])
            rail.beam(up(last, h), up(p, h), h === 1.12 ? 0.055 : 0.023, steel, false)
        last = p
      }
    }
    const bridge = finish()
    root.add(bridge.root)
    return bridge.update
  })
}
