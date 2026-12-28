import { Group, Mesh } from 'three'
import { clearance, type Options, type Exclusion } from './clearance'
import { facadeMaterial } from './material'
import { addRise, levelAt, riseLevels } from './rise'
import { readTiles } from './tiles'

/** One local asset. All site and camera coordinates are in course metres. */
export async function createNorthCity(
  options: Options,
  ground: (x: number, z: number) => number,
  exclusions: Exclusion[],
  signal?: AbortSignal,
): Promise<{ root: Group; update(x: number, z: number, timeSeconds: number): void; dispose(): void }> {
  const response = await fetch('/nordstadt/stadt.bin', { mode: 'same-origin', signal })
  if (!response.ok || !response.body)
    throw new Error(`Missing north city asset (HTTP ${response.status})`)
  const bytes = await new Response(
    response.body.pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  signal?.throwIfAborted()
  const data = readTiles(bytes, ground, clearance(options, exclusions))
  const root = new Group()
  root.name = 'Rhein · Golzheim bis Uerdingen'
  const levels = riseLevels(data.tiles.length)
  const { material, dispose: release } = facadeMaterial(data, levels)
  const cells = data.tiles.map((tile, i) => {
    const { geometry, counts } = tile
    addRise(tile, i)
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.name = `Nordstadt ${i}`
    root.add(mesh)
    return { mesh, box: geometry.boundingBox!, counts }
  })
  let disposed = false
  function update(x: number, z: number, _timeSeconds: number) {
    for (const [i, { mesh, box, counts }] of cells.entries()) {
      const dx = Math.max(0, box.min.x - x, x - box.max.x)
      const dz = Math.max(0, box.min.z - z, z - box.max.z)
      const d2 = dx * dx + dz * dz
      const level = (levels[i] = levelAt(d2))
      // Each index prefix adds a single class of geometry, without changing materials.
      const count = level > 0 ? counts[Math.ceil(level) - 1] : 0
      mesh.visible = count > 0
      mesh.castShadow = mesh.receiveShadow = mesh.visible && d2 < 105 ** 2
      mesh.geometry.setDrawRange(0, count)
    }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const { mesh } of cells) mesh.geometry.dispose()
    cells.length = 0
    root.clear()
    root.removeFromParent()
    release()
  }
  const p = options.route[0]
  update(p?.x ?? 0, p?.z ?? 0, 0)
  return { root, update, dispose }
}
