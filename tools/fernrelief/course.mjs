// Evaluate the smoothed course and its height datum, including from a
// separate checkout. The renderer does not import the course itself.
import { resolve } from 'node:path'
import { runnerImport } from 'vite'

const entry = resolve(process.argv[2] || 'src/long-course', 'index.ts')
const { module: course } = await runnerImport(entry, { configFile: false, logLevel: 'error' })
const { route, eastBank, westBank, basins, spans, waterLevelNHN } = course
const water = Array.from({ length: 16385 }, (_, i) => waterLevelNHN(i - 16384))
process.stdout.write(JSON.stringify({ route, eastBank, westBank, basins, spans, water }))
