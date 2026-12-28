import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { exclusions, treeExclusions } from '../../src/messewest/sites.ts'

const directory = process.argv[2]
if (!directory) throw new Error('Zielordner für die Freihaltungen angeben')
for (const [file, data] of [
  ['messewest-exclusions.json', exclusions],
  ['messewest-tree-exclusions.json', treeExclusions],
]) {
  await writeFile(join(directory, file), JSON.stringify(data) + '\n')
}
