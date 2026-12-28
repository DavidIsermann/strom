import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { runnerImport } from 'vite'

const output = process.argv[2]
if (!output) throw Error('node tools/havelmenschen/export.mjs <Verzeichnis>')
const load = async (file) =>
  (await runnerImport('./src/' + file + '.ts', { configFile: false, logLevel: 'error' })).module
const {
  circuits: { havel },
} = await load('world/course')
const { planHavelPeople, groundExclusions } = await load('havelmenschen/plan')
const { people, dogs } = planHavelPeople(havel, () => 0)
const paths = {
  people: people.map((p) => ({
    group: p.group,
    action: p.action,
    points: [p, ...(p.path ?? [])].map((q) => [q.x, q.z]),
  })),
  dogs: dogs.map((d) => ({
    x: d.x,
    z: d.z,
    heading: d.heading,
    points: [d.guest(0, -0.7, 0), d, d.guest(0.67, 1.38, 0)].map((p) => [p.x, p.z]),
  })),
}
mkdirSync(output, { recursive: true })
writeFileSync(join(output, 'havelmenschen-ground.json'), JSON.stringify(groundExclusions(havel)))
writeFileSync(join(output, 'havelmenschen-paths.json'), JSON.stringify(paths))
