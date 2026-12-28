import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Mesh, Points } from 'three'
import { expect, it } from 'vitest'
import { createHavelwind } from '../../src/havelwind'
import { lanes, harbours } from '../../src/havelwind/layout'
import { harbourRange } from '../../src/havelwind/harbours'
import { range, wakeRange } from '../../src/havelwind/navigation'
import type { Circuit } from '../../src/world/course'
import { Path, clamp } from '../../src/world/path'

const dir = process.env.HAVELWIND_WATER
it.skipIf(!dir).each(['dgm', 'base'])('checks %s water and the view from the Grunewald loop', (mode) => {
  const data = JSON.parse(readFileSync(join(process.env.BERLIN_DATA ?? dir!, 'course.json'), 'utf8'))
  const course = new Path(data.route) as Circuit
  const wet = readFileSync(join(dir!, 'havel-terrain-' + mode + '-water.bin'))
  const ground = (x: number, z: number) => {
    const i = (Math.round(z) + 3584) * 6144 + Math.round(x) + 7168
    return wet[i >>> 3] & (1 << (i & 7)) ? -0.42 : 2
  }
  const stage = createHavelwind(course, ground)
  expect(stage.root.children).toHaveLength(harbours.length + lanes.length + 2)
  const groups = harbours.map(([name]) => stage.root.getObjectByName(name) as Mesh)
  stage.setDusk(true)
  let calls = 0,
    tris = 0,
    mirror = 0,
    worst = 0
  for (let s = 0; s < course.length; s += 2) {
    const { x, z } = course.at(s)
    stage.update(x, z, s / 8)
    // Upper bound even if every boat is at its nearest point simultaneously.
    // Include the common lens batch, a second pass for all opaque shapes and
    // reflected lights. Wakes are transparent and don't enter the mirror.
    let upper = 2
    for (const g of groups) {
      const { center, radius } = g.geometry.boundingSphere!
      if (Math.hypot(center.x - x, center.z - z) <= harbourRange + radius + 1) upper += 2
    }
    for (const [kind, u, v, a, b, radius] of lanes) {
      const dx = a - u,
        dz = b - v
      const t = clamp(((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz), 0, 1)
      const d = Math.abs(Math.hypot(x - u - t * dx, z - v - t * dz) - radius)
      if (d <= range[kind] + 1) upper += 2
      if (kind === 'salon' && d <= wakeRange + 1) upper++
    }
    if (upper > mirror) worst = s
    mirror = Math.max(mirror, upper)
    let draws = 0,
      triangles = 0
    stage.root.traverseVisible((m) => {
      if (m instanceof Mesh) {
        draws++
        triangles += Math.min(m.geometry.index!.count, m.geometry.drawRange.count) / 3
      }
      if (m instanceof Points) draws++
    })
    calls = Math.max(calls, draws)
    tris = Math.max(tris, triangles)
  }
  console.log({ mode, calls, mirror, worst, tris })
  expect(mirror).toBeLessThan(12)
  stage.dispose()
})
