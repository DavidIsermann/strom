import { resolve } from 'node:path'
import { runnerImport } from 'vite'

const entry = resolve(process.argv[2] ?? 'src/long-course', 'index.ts')
const { module: course } = await runnerImport(entry, { configFile: false, logLevel: 'error' })
process.stdout.write(JSON.stringify(course))
