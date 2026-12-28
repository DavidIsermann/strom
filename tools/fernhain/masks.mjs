// Reuse the project's site reservations, independent of the local asset pack.
// Only plan positions matter here. Terrain-specific lamps stay on the road verge.
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

async function read(path) {
  const entry = fileURLToPath(new URL('../../src/world/' + path + '.ts', import.meta.url))
  const { module } = await runnerImport(entry, { configFile: false, logLevel: 'error' })
  return module
}

const { havelSites } = await read('havelSites')
const { circuits } = await read('course')
const { trees } = havelSites(circuits.havel, () => 10)
process.stdout.write(JSON.stringify(trees))
