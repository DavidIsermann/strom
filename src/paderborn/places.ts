import * as T from 'three'
import { overpasses } from '../paderborn-course'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset } from '../world/path'
import type { Field } from './field'

/** The motorway bridges and the much shorter B 64 crossing each carry two separate decks.
 * Follow the surveyed longitudinal slope. Seat both abutments and each pier on local ground. */
function viaducts(root: T.Group, objects: StreetObjects, course: Circuit, { ground }: Field) {
  const decks = new Surface()
  for (const [i, { axes }] of overpasses.entries()) {
    const b64 = i === 1
    for (const axis of axes) {
      const short = axis.length < 50
      const half = short ? 5.3 : 5
      const depth = short ? 0.78 : 1.65
      const steps = axis.sections(3)
      for (let i = 1; i < steps.length; i++) {
        const a = steps[i - 1],
          b = steps[i]
        decks.strip(a, b, -half, half)
        decks.strip(a, b, half, -half, -depth)
        for (const side of [-half, half]) {
          decks.vertical(
            offset(a, side),
            offset(a, side, -depth),
            offset(b, side, -depth),
            offset(b, side),
            a.distance,
            b.distance,
          )
          const r = side * 0.97
          objects.beam(offset(a, r, 0.8), offset(b, r, 0.8), 0.08, 0x686966, false)
          objects.beam(offset(a, r), offset(a, r, 0.8), 0.055, 0x777976, false)
        }
        // OSM way 1388842554 on the eastern deck of the B 64. Height from the DOM1.
        if (b64 && axis === axes[0])
          for (const r of [half - 0.12, half])
            decks.vertical(
              offset(a, r, 1.8),
              offset(a, r),
              offset(b, r),
              offset(b, r, 1.8),
              a.distance,
              b.distance,
            )
      }

      // End walls fill the whole cross section down to the lower bank. Interior piers
      // stop under the slab. Leave a clear span at the crossing for both riding lines.
      const spans = Math.ceil(axis.length / 36)
      for (let i = 0; i <= spans; i++) {
        const p = axis.at((i * axis.length) / spans)
        const end = i === 0 || i === spans
        if (!end && course.project(p).separation < 14) continue
        const w = end ? 2 * half : 4.3
        const yaw = Math.atan2(p.dx, p.dz)
        const floor =
          Math.min(
            ...[-w / 2, 0, w / 2].map((r) => {
              const q = offset(p, r)
              return ground(q.x, q.z)
            }),
          ) - 1.5
        const top = p.y - (end ? 0.01 : depth)
        if (floor < top)
          objects.box({ ...p, y: (floor + top) / 2 }, w, top - floor, end ? 3 : 1.65, yaw, 0xaaa79c)
        if (!end) objects.box(offset(p, 0, -depth - 0.63), 6.4, 1.32, 2.3, yaw, 0x98958b)
      }
    }
  }
  decks.build(
    root,
    new T.MeshStandardMaterial({ color: 0x969892, side: T.DoubleSide }),
    'A 33 und B 64',
    true,
  )
}

export function places(course: Circuit, field: Field) {
  const root = new T.Group()
  root.name = 'Paderborn · Autobahnbrücken'
  const objects = new StreetObjects()
  viaducts(root, objects, course, field)
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.8 }))
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
