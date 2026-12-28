import { Group } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { centre as middle, court, openCourt, overlooked, site } from './court'
import { entrance } from './entrances'
import { garden } from './gardens'
import { Batch, Front, type Ground, type Plot } from './geometry'
import { detailReach, finishes } from './material'
import plots from './plots.json'

export function createWestend(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Berlin · Vorgärten am Rupenhorn, an der Heerstraße und in Eichkamp'
  const body = new Batch(),
    close = new Batch()
  const rows = (plots as Plot[])
    .flatMap((row) => {
      const f = new Front(row, ground)
      const estate = row[0] === site && row[2] === 1
      const plan = estate ? openCourt({ beds: row[7], gates: row[8] }) : { beds: row[7], gates: row[8] }
      const beds = plan.beds.map((values) => ({ gate: false, values }))
      const gates = plan.gates.map((values) => ({ gate: true, values }))
      return [...beds, ...gates].map(({ gate, values }) => {
        const a = values.map((n) => n * 0.01)
        const centre = gate ? a[0] : (a[0] + a[1]) * 0.5
        return { gate, a, centre, f, estate, station: row[0] + centre - f.length * 0.5 }
      })
    })
    .sort((a, b) => a.station - b.station)
  let built = false
  for (const { gate, a, centre, f, station, estate } of rows) {
    // The court shares both batches. Insert it in the order along the street,
    // so the two index windows stay as short as before.
    if (estate && !built && centre > middle) {
      built = true
      body.start(f, middle)
      close.start(f, middle)
      court({ kind: f.row[1], seed: 1, body, close, f })
      body.end()
      close.end()
    }
    const seed = Math.floor(station * 13.97)
    const low = estate && !gate && overlooked(a[0], a[1])
    const yard = { kind: f.row[1], seed, body, close, f, low }
    body.start(f, centre)
    close.start(f, centre)
    if (gate) entrance(yard, a)
    else garden(yard, a[0], a[1], a[2])
    body.end()
    close.end()
  }
  const surface = finishes()
  const batches = [
    body.build(root, surface.material, surface.depth, 141, true),
    close.build(root, surface.detail, surface.depth, detailReach, false),
  ]
  let disposed = false,
    lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number) {
    if (disposed || (x - lastX) ** 2 + (z - lastZ) ** 2 < 4) return
    lastX = x
    lastZ = z
    for (const b of batches) b.update(x, z)
    root.visible = root.children.some((mesh) => mesh.visible)
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk(enabled) {
      surface.dusk.value = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const b of batches) b.dispose()
      surface.dispose()
      root.removeFromParent()
      root.clear()
    },
  }
}
