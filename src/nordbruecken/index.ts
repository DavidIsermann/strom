import { Group, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial } from 'three'
import { bridgeDusk, type BridgeStage } from '../bridges/dusk'
import { Path } from '../world/path'
import { airport } from './airport'
import { deck, type PicketRun } from './deck'
import { Batch, pos } from './geometry'
import { Crossing, Parts, type Ground, type Kind, type Options } from './model'
import { surface } from './surface'
import { swing } from './swing'
import { traffic } from './traffic'
import { uerdingen } from './uerdingen'

export type { Options, Point } from './model'

const kinds = new Map<string, Kind>([
  ['Flughafenbrücke', 'airport'],
  ['Rheinbrücke Uerdingen', 'uerdingen'],
  ['Drehbrücke', 'swing'],
])

function balusters(
  runs: PicketRun[],
  material: MeshStandardMaterial,
  add: (mesh: Mesh, range: number) => void,
) {
  if (!runs.length) return
  const g = new Batch()
  const ring = (y: number) => {
    const f = { x: 0, y, z: 0, dx: 1, dz: 0, distance: 0 }
    return [pos(f, -0.014, 0, -0.012), pos(f, 0.014, 0, -0.012), pos(f, 0, 0, 0.017)]
  }
  g.sweep(ring(0.2), ring(1.21), 0x6a8085, false)
  const geometry = g.build()
  const bins = new Map<number, PicketRun[]>()
  for (const run of runs) {
    const bin = Math.floor(run.a.distance / 36)
    if (!bins.has(bin)) bins.set(bin, [])
    bins.get(bin)!.push(run)
  }
  const matrix = new Matrix4()
  for (const bin of bins.values()) {
    const rows = bin.map(({ a, b, d }) => {
      const from = pos(a, d),
        to = pos(b, d)
      return { from, to, n: Math.ceil(from.distanceTo(to) / 0.148) }
    })
    const mesh = new InstancedMesh(
      geometry,
      material,
      rows.reduce((sum, row) => sum + row.n, 0),
    )
    mesh.name = 'Geländerstäbe'
    let index = 0
    for (const { from, to, n } of rows) {
      const p = from.clone()
      for (let i = 0; i < n; i++)
        mesh.setMatrixAt(index++, matrix.setPosition(p.lerpVectors(from, to, (i + 0.5) / n)))
    }
    mesh.computeBoundingSphere()
    add(mesh, 40)
  }
}

/** World space in metres. Only the riding surface itself is supplied by the road renderer. */
export function createNorthBridges(options: Options, ground: Ground): BridgeStage {
  const root = new Group()
  root.name = 'Nordbrücken'
  const material = surface()
  const dusk = bridgeDusk(root, material)
  const route = options.route.length > 1 ? new Path(options.route) : undefined
  const updates: ((x: number, z: number, t: number) => void)[] = []
  for (const bridge of options.bridges) {
    const kind = kinds.get(bridge.name)
    if (!kind || !route || bridge.points.length < 2) continue
    const crossing = new Crossing(kind, bridge, route, options.spans, ground)
    const group = new Group()
    group.name = bridge.name
    root.add(group)
    const parts = new Parts(dusk.add(group, bridge.points))
    const pickets: PicketRun[] = []
    deck(crossing, parts, pickets)
    const build = { airport, uerdingen, swing }[kind]
    build(crossing, parts)

    const ranges: { mesh: Mesh; x: number; z: number; limit: number }[] = []
    function add(mesh: Mesh, distance: number) {
      mesh.castShadow = mesh.receiveShadow = true
      const { center, radius } = (
        mesh instanceof InstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere
      )!
      ranges.push({ mesh, x: center.x, z: center.z, limit: (distance + radius) ** 2 })
      group.add(mesh)
    }
    for (const [name, { batch, range }] of parts.groups) {
      if (batch.empty) continue
      const mesh = new Mesh(batch.build(), material)
      mesh.name = name
      add(mesh, range)
    }
    balusters(pickets, material, add)
    const drive = kind === 'swing' ? undefined : traffic(crossing, group, material)
    const middle = crossing.axis.position(crossing.axis.length / 2)
    const far = (crossing.axis.length / 2 + 3100) ** 2
    group.visible = false
    updates.push((x, z, t) => {
      group.visible = (x - middle.x) ** 2 + (z - middle.z) ** 2 < far
      if (!group.visible) return
      let visible = false
      for (const r of ranges) {
        r.mesh.visible = (x - r.x) ** 2 + (z - r.z) ** 2 < r.limit
        visible ||= r.mesh.visible
      }
      group.visible = visible
      if (visible && drive) drive(x, z, t)
    })
  }
  let disposed = false
  return {
    root,
    lampPositions: dusk.lampPositions(),
    reflectionLights: dusk.beacons(),
    setDusk: dusk.setDusk,
    update(x: number, z: number, timeSeconds: number) {
      for (const update of updates) update(x, z, timeSeconds)
    },
    dispose() {
      if (disposed) return
      disposed = true
      dusk.dispose()
      const geometries = new Set<Mesh['geometry']>()
      root.traverse((node) => {
        if (node instanceof Mesh) geometries.add(node.geometry)
        if (node instanceof InstancedMesh) node.dispose()
      })
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
      root.clear()
      updates.length = 0
    },
  }
}
