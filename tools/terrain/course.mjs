// Read the actual resampled curves from the sibling worktree without writing to it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'

const read = name => readFileSync(join(process.argv[2], name + '.ts'), 'utf8')
function load(source) {
  const code = Buffer.from(stripTypeScriptTypes(source)).toString('base64')
  return import('data:text/javascript;base64,' + code)
}
const { route, northRoute, eastBank, westBank, bridges } = await load(
  read('data') + '\n' + read('index').replace(/^import .* from ['"]\.\/data['"].*$/m, '')
)
const { rhine, north } = await load(readFileSync(new URL('../../src/terrain/grid.ts', import.meta.url), 'utf8'))
const { quayProfile } = await load(readFileSync(new URL('../../src/terrain/quay.ts', import.meta.url), 'utf8'))
const quay = Array.from({ length: 1021 }, (_, z) => quayProfile(z))
process.stdout.write(JSON.stringify({ route, northRoute, eastBank, westBank, bridges, quay, rhine, north }))
