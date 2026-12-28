import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const directory = fileURLToPath(new URL('../public/materials/', import.meta.url))
const manifest = JSON.parse(await readFile(new URL('materials.json', import.meta.url), 'utf8'))
const digest = data => createHash('sha256').update(data).digest('hex')

async function fetchMaterial([name, entry]) {
  const path = join(directory, name)
  const cached = await readFile(path).catch(() => undefined)
  if (cached && digest(cached) === entry.sha256) return
  const response = await fetch(entry.url, {signal: AbortSignal.timeout(25_000)})
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const data = Buffer.from(await response.arrayBuffer())
  if (data.length !== entry.size || digest(data) !== entry.sha256) throw new Error('Prüfsumme falsch')
  const tmp = path + '.' + process.pid
  await writeFile(tmp, data)
  await rename(tmp, path)
  console.log('Poly Haven · ' + entry.source)
}

await mkdir(directory, { recursive: true })
const assets = Object.entries(manifest)
for (let i=0; i<assets.length; i+=2) {
  await Promise.all(assets.slice(i,i+2).map(item=>fetchMaterial(item).catch(error=>{
    console.warn('Ersatzmaterial für ' + item[0] + ' · ' + error.message)
  })))
}
