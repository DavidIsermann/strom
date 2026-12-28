import { Group, Mesh, type BufferGeometry } from 'three'
import { Alignment, type Options } from './alignment'
import { deck, detail, detailLength } from './deck'
import { bridgeDusk, type BridgeStage } from './dusk'
import { Batch, Spans } from './geometry'
import { lights } from './lighting'
import { createTraffic } from './traffic'
import { bridgeSurface, pierSurface } from './surface'
import { supports, suspension } from './structure'

export { bridgeRailMask } from './alignment'

/** Geometry in scene metres. Camera positions are on the horizontal x/z plane. */
export function createBridges({ route, bridges }: Options): BridgeStage {
  const root = new Group()
  root.name = 'Düsseldorfer Brückenfamilie'
  const surface = bridgeSurface()
  const dusk = bridgeDusk(root, surface)
  const piers = pierSurface()
  const masonry = new Batch()
  const geometry: BufferGeometry[] = []
  const ranges: { mesh: Mesh; x: number; z: number; distanceSq: number }[] = []

  function add(batch: Batch, parent: Group, name: string, range = Infinity, material = surface) {
    if (batch.empty) return
    const geo = batch.geometry()
    const mesh = new Mesh(geo, material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    geometry.push(geo)
    if (Number.isFinite(range)) {
      const { center, radius } = geo.boundingSphere!
      ranges.push({ mesh, x: center.x, z: center.z, distanceSq: (radius + range) ** 2 })
      mesh.visible = false
    }
  }

  const lines: Alignment[] = []
  for (const bridge of bridges) {
    if (bridge.points.length < 2) continue
    const line = new Alignment(bridge, route)
    lines.push(line)
    const group = new Group()
    group.name = bridge.name
    root.add(group)
    const silhouette = new Batch(),
      street = new Spans()
    const fixtures = dusk.add(group, bridge.points)
    deck(silhouette, street, line, fixtures)
    supports(silhouette, masonry, line)
    suspension(silhouette, street, line, fixtures)
    lights(street, line, fixtures)
    add(silhouette, group, 'Überbau, Pfeiler und Seiltragwerk')
    street.batches.forEach((batch, i) => add(batch, group, 'Fahrbahnausstattung ' + i, 195))
    for (let s = 0; s < line.length; s += detailLength) {
      const close = new Batch()
      detail(close, line, s, Math.min(s + detailLength, line.length))
      add(close, group, 'Geländer und Querträger ' + s, 38)
    }
  }

  add(masonry, root, 'Natursteinverkleidung', Infinity, piers)
  const traffic = createTraffic(lines, root, surface)
  let disposed = false
  return {
    root,
    lampPositions: dusk.lampPositions(),
    reflectionLights: dusk.beacons(),
    setDusk: dusk.setDusk,
    update(x: number, z: number, timeSeconds: number) {
      traffic.update(x, z, timeSeconds)
      for (const r of ranges) r.mesh.visible = (x - r.x) ** 2 + (z - r.z) ** 2 < r.distanceSq
    },
    dispose() {
      if (disposed) return
      disposed = true
      dusk.dispose()
      traffic.dispose()
      for (const geo of geometry) geo.dispose()
      surface.dispose()
      piers.dispose()
      root.clear()
      geometry.length = ranges.length = 0
    },
  }
}
