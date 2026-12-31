// Export the terrain of the scene on its own 3 m vertices. The bake sets doors and storeys on it.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const entry = async (file) =>
  (
    await runnerImport(fileURLToPath(new URL('../../src/' + file + '.ts', import.meta.url)), {
      configFile: false,
    })
  ).module
const { circuits } = await entry('world/course')
async function terrain() {
  if (!process.argv.includes('--seentour')) {
    const { createField } = await entry('paderborn/field')
    return createField(circuits.haxterberg)
  }
  const input = async (file) =>
    JSON.parse(await readFile(new URL('../../src/paderborn/' + file + '.json', import.meta.url), 'utf8'))
  const { createField } = await entry('paderborn/lakeField')
  return createField(circuits.seentour, await input('lake-relief'), (await input('lakes')).water)
}
const { ground, grid, width, depth } = await terrain()
const { x: west, z: north, step } = grid
const fine = 8
const columns = width * fine + 1,
  rows = depth * fine + 1
const cm = new Int16Array(columns * rows)
for (let j = 0; j < rows; j++)
  for (let i = 0; i < columns; i++)
    cm[j * columns + i] = Math.round(100 * ground(west + (i * step) / fine, north + (j * step) / fine))
const target = process.argv[2]
await mkdir(dirname(target), { recursive: true })
await writeFile(target, cm)
await writeFile(target + '.json', JSON.stringify({ west, north, step: step / fine, columns, rows }))
console.log(columns, 'x', rows, 'heights')
