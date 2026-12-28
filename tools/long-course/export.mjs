// Pipe the actual runtime geometry into offline terrain and scenery tools.
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const entry = fileURLToPath(new URL('../../src/long-course/index.ts', import.meta.url))
const { module: course } = await runnerImport(entry, { configFile: false, logLevel: 'error' })

process.stdout.write(JSON.stringify(course))
