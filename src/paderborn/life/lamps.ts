import { Group } from 'three'
import type { Circuit } from '../../world/course'
import type { XYZ } from '../../world/path'
import type { Stage } from '../../world/renderer'
import { kind, Part, Sections, streetMaterial } from './kit'
import { lamps as rows } from './life.json'
import type { Level } from './level'
import { ranges, SECTION } from './ranges'

const mast = 0x34393a,
  steel = 0x8b908e,
  glow = 0xf3ecd9
const rad = Math.PI / 180

/** Post-top lantern of the old town. */
function lantern(p: Part): number {
  p.round(
    0,
    0,
    [
      [-0.5, 0.07],
      [3.72, 0.045],
    ],
    mast,
    6,
  )
  p.round(
    0,
    0,
    [
      [3.72, 0.13],
      [4.12, 0.19],
    ],
    glow,
    8,
    kind.lens,
  )
  p.round(
    0,
    0,
    [
      [4.12, 0.27],
      [4.2, 0.25],
      [4.36, 0.06],
      [4.42, 0.001],
    ],
    mast,
    8,
  )
  p.detail(1, () =>
    p.round(
      0,
      0,
      [
        [3.62, 0.05],
        [3.72, 0.16],
      ],
      mast,
      8,
    ),
  )
  p.detail(2, () => {
    p.round(
      0,
      0,
      [
        [-0.3, 0.12],
        [0.62, 0.1],
        [0.7, 0.07],
      ],
      mast,
      8,
    )
    for (const [u, v] of [
      [0.16, 0.06],
      [-0.06, 0.16],
      [-0.16, -0.06],
      [0.06, -0.16],
    ])
      p.beam([u, 3.72, v], [u * 1.35, 4.13, v * 1.35], 0.016, mast)
  })
  return 3.68
}

/** Six metre mast with a short arm over the kerb. */
function street(p: Part): number {
  p.round(
    0,
    0,
    [
      [-0.5, 0.085],
      [5.72, 0.045],
    ],
    steel,
    6,
  )
  p.beam([0, 5.66, 0.02], [0, 5.86, -0.75], 0.055, steel)
  p.box(0, 5.8, -1.05, 0.27, 0.1, 0.72, 0x5b6061)
  p.box(0, 5.775, -1.08, 0.2, 0.026, 0.52, glow, kind.lens)
  p.detail(2, () => {
    p.round(
      0,
      0,
      [
        [-0.3, 0.11],
        [0.5, 0.105],
        [0.56, 0.08],
      ],
      steel,
      8,
    )
    p.box(0, 0.7, -0.084, 0.09, 0.34, 0.02, 0x6d7271)
  })
  return 5.72
}

/** Low mushroom head beside paths through the green. */
function park(p: Part): number {
  p.round(
    0,
    0,
    [
      [-0.5, 0.07],
      [4.02, 0.045],
    ],
    mast,
    6,
  )
  p.round(
    0,
    0,
    [
      [3.99, 0.2],
      [4.05, 0.24],
    ],
    glow,
    8,
    kind.lens,
  )
  p.round(
    0,
    0,
    [
      [4.05, 0.34],
      [4.12, 0.33],
      [4.19, 0.08],
    ],
    mast,
    10,
  )
  p.detail(2, () => {
    p.round(
      0,
      0,
      [
        [-0.3, 0.1],
        [0.45, 0.095],
        [0.5, 0.06],
      ],
      mast,
      8,
    )
    p.round(
      0,
      0,
      [
        [3.74, 0.05],
        [3.99, 0.14],
      ],
      mast,
      8,
    )
  })
  return 3.95
}

const designs = [lantern, street, park]

/** Only where OpenStreetMap maps a lamp or tags the way as lit. */
export function streetLights(course: Circuit, level: Level): Stage & { lamps: XYZ[] } {
  const root = new Group()
  root.name = 'Paderborn · Straßenlaternen'
  const sections = new Sections(SECTION)
  const lights: XYZ[] = []
  for (const [x, z, style, yaw] of rows.map(([x, z, s, yaw]) => [x / 10, z / 10, s, yaw * rad])) {
    const { distance } = level.locate(x, z)
    const p = new Part(sections.at(distance), x, level(x, z), z, yaw)
    const h = designs[style](p)
    const [lx, ly, lz] = p.point(0, h, style === 1 ? -1.08 : 0)
    lights.push({ x: lx, y: ly, z: lz })
  }
  const { material, setDusk } = streetMaterial()
  const cells = sections.build(root, material, 'Laternen', ranges.lamps, ranges.lampShadow)
  cells.update(course.points[0].x, course.points[0].z)
  return {
    root,
    lamps: lights,
    setDusk,
    update: cells.update,
    dispose() {
      root.removeFromParent()
      cells.dispose()
      material.dispose()
      root.clear()
    },
  }
}
