import { Group } from 'three'
import { createPeople, type Pedestrian } from '../../promenade-people'
import type { Face } from '../../portraits'
import type { Circuit } from '../../world/course'
import { disposeGroup } from '../../world/geometry'
import { offset, seeded, type XYZ } from '../../world/path'
import type { Stage } from '../../world/renderer'
import type { Field } from '../lakeField'
import { kind, Part, Sections, streetMaterial } from '../life/kit'
import { ranges, SECTION } from '../life/ranges'
import { forecourts, outline, pavedLevel } from './ground'
import { bench, bin, bollard, hedges, picnic, promenade, signals, stands, walks } from './sites.json'

const DEGREE = Math.PI / 180
const iron = 0x343e42,
  zinc = 0x919a9b,
  wood = 0x956b44
const SEATED_EVERY = 3
const RUNNER_EVERY = 5

export function passers(course: Circuit, ground: Field['ground']) {
  const people: Pedestrian[] = []
  const level = pavedLevel(ground)
  function add(path: XYZ[]) {
    if (people.length % 2) path.reverse()
    const [a, b] = path
    people.push({
      ...a,
      path,
      heading: Math.atan2(a.x - b.x, a.z - b.z),
      action: people.length % RUNNER_EVERY === 0 ? 'run' : 'walk',
    })
  }
  for (const row of walks) {
    const points = outline(row)
    const path: XYZ[] = []
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const n = Math.ceil(a.distanceTo(b) / 0.8)
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const { x, y: z } = a.clone().lerp(b, j / n)
        path.push({ x, z, y: level(x, z) })
      }
    }
    if (path.length > 1) add(path)
  }
  for (const [a, b, r] of promenade)
    add(Array.from({ length: b - a + 1 }, (_, i) => offset(course.at(a + i, 3.8), r)))
  for (const [east, south, yaw] of bench.filter((_, i) => i % SEATED_EVERY === 0)) {
    const x = east / 10,
      z = south / 10
    people.push({ x, z, y: ground(x, z), heading: yaw * DEGREE, action: 'sit' })
  }
  return people
}

export function strollers(course: Circuit, ground: Field['ground'], faces?: Face[]): Stage {
  const crowd = createPeople(passers(course, ground), faces)
  crowd.root.name = 'Seentour · Spaziergänger und Läufer'
  crowd.update(0, 0, 0)
  return crowd
}

export function roadside(course: Circuit, ground: Field['ground']): Stage {
  const root = new Group()
  root.name = 'Seentour · Straßenmöbel und Vorgärten'
  const sections = new Sections(SECTION)
  const { material, setDusk } = streetMaterial()
  const part = ([east, south, yaw]: number[]) => {
    const x = east / 10,
      z = south / 10
    const batch = sections.at(course.project({ x, z }).distance)
    return new Part(batch, x, ground(x, z), z, yaw * DEGREE)
  }
  for (const row of bench) {
    const p = part(row)
    const slat = [wood, 0x697479, 0xaaa18f][row[4]]
    for (const u of [-0.66, 0.66]) {
      p.box(u, -0.22, 0, 0.09, 0.62, 0.39, iron)
      if (row[3]) p.beam([u, 0.32, 0.19], [u, 0.84, 0.31], 0.045, iron)
    }
    for (const v of [-0.16, 0, 0.16]) p.box(0, 0.4, v, 1.76, 0.055, 0.146, slat)
    if (row[3])
      for (const h of [0.57, 0.73]) p.box(0, h, 0.22 + (h - 0.57) * 0.25, 1.76, 0.12, 0.043, slat)
  }
  for (const row of bin) {
    const p = part(row)
    p.box(0, -0.16, 0.18, 0.06, 1.2, 0.06, iron)
    p.round(
      0,
      0,
      [
        [0.33, 0.16],
        [0.92, 0.2],
      ],
      0x505c52,
    )
    p.detail(1, () =>
      p.round(
        0,
        0,
        [
          [0.92, 0.22],
          [0.97, 0.21],
          [1.02, 0.075],
        ],
        iron,
      ),
    )
  }
  for (const row of bollard) {
    const p = part(row)
    p.round(
      0,
      0,
      [
        [-0.2, 0.066],
        [0.85, 0.06],
        [0.9, 0.03],
      ],
      iron,
    )
    p.detail(1, () =>
      p.round(
        0,
        0,
        [
          [0.69, 0.068],
          [0.79, 0.068],
        ],
        0xe6e1d5,
      ),
    )
  }
  for (const row of picnic) {
    const p = part(row)
    for (const v of [-0.66, 0.66]) {
      p.box(0, 0.42, v, 1.8, 0.06, 0.27, wood)
      for (const u of [-0.62, 0.62]) p.beam([u, -0.15, v], [u, 0.72, v * 0.25], 0.076, 0x654730)
    }
    for (const v of [-0.25, 0, 0.25]) p.box(0, 0.72, v, 1.8, 0.06, 0.235, wood)
  }
  for (const row of stands) {
    const p = part(row),
      n = row[3]
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.9
      for (const v of [-0.36, 0.36]) p.beam([u, -0.26, v], [u, 0.81, v], 0.045, zinc)
      p.beam([u, 0.8, -0.37], [u, 0.8, 0.37], 0.047, zinc)
    }
  }
  for (const row of signals) {
    const p = part(row)
    p.round(
      0,
      0,
      [
        [-0.32, 0.068],
        [3.3, 0.052],
      ],
      zinc,
    )
    p.box(0, 2.38, -0.16, 0.35, 0.91, 0.2, iron)
    for (const [i, tone] of [0x2ceb89, 0x42351a, 0x472226].entries()) {
      const h = 2.44 + i * 0.29
      p.box(0, h, -0.27, 0.175, 0.175, 0.018, tone, i === 0 ? kind.go : kind.matt)
      p.detail(2, () => p.box(0, h + 0.18, -0.33, 0.22, 0.016, 0.14, iron))
    }
    p.detail(1, () => p.box(0, 1.02, -0.1, 0.13, 0.21, 0.11, 0xe1b223))
  }
  const random = seeded(595)
  for (const [height, ...coords] of hedges) {
    const points = outline(coords)
    const batch = sections.at(course.project({ x: points[0].x, z: points[0].y }).distance)
    const color = [0x495d32, 0x405427, 0x38492a, 0x566637][Math.floor(random() * 4)]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const n = Math.ceil(a.distanceTo(b) / 1.8)
      const yaw = Math.atan2(a.y - b.y, b.x - a.x)
      for (let j = 0; j < n; j++) {
        const { x, y: z } = a.clone().lerp(b, (j + 0.5) / n)
        const p = new Part(batch, x, ground(x, z), z, yaw)
        const w = a.distanceTo(b) / n + 0.13,
          h = (height / 10) * (0.95 + 0.08 * random())
        p.box(0, -0.28, 0, w, h + 0.22, 0.68, color, kind.leaf)
        p.detail(1, () => p.box(0, h - 0.09, 0, w - 0.04, 0.095, 0.56, color, kind.leaf))
        p.detail(2, () => {
          for (let k = 0; k < 6; k++)
            p.box(
              (random() - 0.5) * w * 0.9,
              h - 0.053,
              (random() - 0.5) * 0.51,
              0.12,
              0.065 + random() * 0.06,
              0.1,
              color,
              kind.leaf,
              random(),
            )
        })
      }
    }
  }
  const cells = sections.build(
    root,
    material,
    'Hecken und Straßenmöbel',
    ranges.street,
    ranges.streetShadow,
  )
  const paving = forecourts(root, material, ground)
  function update(x: number, z: number) {
    cells.update(x, z)
    paving(x, z)
  }
  update(0, 0)
  return {
    root,
    update,
    setDusk,
    dispose() {
      disposeGroup(root)
    },
  }
}
