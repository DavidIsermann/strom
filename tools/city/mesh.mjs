// Pipe the actual indexed building meshes to bake.py, including cornices and oriels.
// The nominal plinth level is shared across the bake. Route-dependent adjustments
// stay in the app so real tracks and unrelated scene items never enter the export.
import { readFileSync } from 'node:fs'
import { TileGeometry } from '../../src/city/geometry.ts'
import { readRoofs } from '../../src/city/site.ts'

const rows = JSON.parse(readFileSync(new URL('../../src/city/rhine.json', import.meta.url), 'utf8'))
for (const row of rows) {
  const builder = new TileGeometry()
  builder.add(row, readRoofs(row), 6)
  const { geometry } = builder.finish()
  const points = geometry.getAttribute('position').array
  const indices = geometry.getIndex().array
  const normals = geometry.getAttribute('normal').array
  process.stdout.write(JSON.stringify([Array.from(points), Array.from(indices), Array.from(normals), builder.fronts]) + '\n')
  geometry.dispose()
}
