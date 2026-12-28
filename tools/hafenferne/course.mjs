// Export the published course and the decks of the footbridges. The survey needs no other scene data.
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const load = async (path) => {
  const entry = fileURLToPath(new URL(path, import.meta.url))
  return (await runnerImport(entry, { configFile: false, logLevel: 'error' })).module
}
const { circuits } = await load('../../src/world/course.ts')
const { decks } = await load('./decks.ts')
const { points, distances } = circuits.city
process.stdout.write(JSON.stringify({ route: points.map((p, i) => [p.x, p.z, distances[i]]), decks }))
