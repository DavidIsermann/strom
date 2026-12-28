// Large files are not part of the repository, only the allowlist and their hashes. They come from the
// pack attached to a release (assets.json), or from STROM_ASSETS: a folder or an rsync address like host:path/.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const remote = /^[\w.@-]{2,}:/
const allowed =
  /^(?:atmo|facades|fernrelief|grunewald|havel-terrain|havelstadt|materials|nordgruen|nordstadt|portraits|quay|scenes|terrain|twin)\/[A-Za-z0-9_-]+\.(?:webp|hdr|jpg|bin|csv|mp3|mp4)$/
const panorama =
  /^panorama\/(?:lights\.json|rider\.webp|(?:rhein|grunewald|bruecke|messedamm)-(?:tall|wide)\.webp)$/
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex')

export function parseIndex(text) {
  const keys = new Set()
  const records = text
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [sha256, name, ...extra] = line.split('  ')
      if (
        extra.length ||
        !/^[a-f0-9]{64}$/.test(sha256) ||
        (!allowed.test(name) && !panorama.test(name)) ||
        keys.has(name)
      )
        throw new Error('Ungültiger Eintrag im Anlagenverzeichnis')
      keys.add(name)
      return { name, sha256 }
    })
  return records
}

async function safeDirectory(dir) {
  const stat = await lstat(dir).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (stat && !stat.isDirectory()) throw Error('Kein lokales Verzeichnis: ' + dir)
}

export async function inspect(directory, records) {
  const changed = []
  await safeDirectory(directory)
  for (const record of records) {
    const file = path.join(directory, record.name)
    await safeDirectory(path.dirname(file))
    try {
      if (!(await lstat(file)).isFile() || hash(await readFile(file)) !== record.sha256)
        changed.push(record)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      changed.push(record)
    }
  }
  return changed
}

/** Unpacks a release pack into a temporary folder and hands it to `use`. The hash is checked first. */
export async function withPack({ url, sha256 }, use) {
  const folder = await mkdtemp(path.join(tmpdir(), 'strom-pack-'))
  try {
    const response = await fetch(url)
    if (!response.ok) throw Error('Datenpaket nicht erreichbar, HTTP ' + response.status + ' – ' + url)
    const file = path.join(folder, 'pack.tar.gz')
    const digest = createHash('sha256')
    const measure = new Transform({
      transform(chunk, _, done) {
        digest.update(chunk)
        done(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(response.body), measure, createWriteStream(file))
    if (digest.digest('hex') !== sha256) throw Error('Prüfsumme des Datenpakets stimmt nicht.')
    const files = path.join(folder, 'files')
    await mkdir(files)
    const unpack = spawnSync('tar', ['-xzf', file, '-C', files], { encoding: 'utf8' })
    if (unpack.status !== 0) throw Error(unpack.stderr.trim() || 'Datenpaket nicht lesbar')
    return await use(files)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export async function restore(directory, records, source) {
  const needed = await inspect(directory, records)
  if (!needed.length) return 0
  if (!remote.test(source)) source = path.resolve(source) + path.sep
  await mkdir(path.dirname(directory), { recursive: true })
  const staging = await mkdtemp(path.join(path.dirname(directory), '.strom-import-'))
  try {
    const copy = spawnSync('rsync', ['-rt', '--files-from=-', '--', source, staging + '/'], {
      input: needed.map(({ name }) => name + '\n').join(''),
      encoding: 'utf8',
      timeout: 180000,
    })
    if (copy.status !== 0)
      throw Error(copy.error?.message ?? (copy.stderr.trim() || 'Übertragung fehlgeschlagen'))
    const rejected = await inspect(staging, needed)
    if (rejected.length) throw Error('Prüfsumme stimmt nicht: ' + rejected.map((x) => x.name).join(', '))
    // Only verified files are moved. Leave unrelated user data and working packages in place.
    for (const { name } of needed) {
      const file = path.join(directory, name)
      await mkdir(path.dirname(file), { recursive: true })
      await rename(path.join(staging, name), file)
    }
    return needed.length
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function main() {
  const list = parseIndex(await readFile(new URL('assets.sha256', import.meta.url), 'utf8'))
  const target = path.join(root, 'public')
  if (process.argv[2] === 'sync') {
    const own = process.env.STROM_ASSETS
    let count = 0
    if (own) count = await restore(target, list, own)
    else if ((await inspect(target, list)).length) {
      const pack = JSON.parse(await readFile(new URL('assets.json', import.meta.url), 'utf8'))
      console.log('Lade das Datenpaket, rund ' + pack.megabytes + ' MB – ' + pack.url)
      count = await withPack(pack, (files) => restore(target, list, files))
    }
    console.log(count + ' Dateien übernommen. Alle ' + list.length + ' Dateien geprüft.')
    return
  }
  const missing = await inspect(target, list)
  if (missing.length) {
    console.error(missing.length + ' von ' + list.length + ' Dateien fehlen oder weichen ab.')
    for (const name of new Set(missing.map((x) => x.name.split('/')[0]))) console.error(' · ' + name)
    console.error(
      'Mit npm run assets:sync aus dem Datenpaket ergänzen. Die Basisversion bleibt verfügbar.',
    )
    process.exitCode = 1
  } else console.log('Alle ' + list.length + ' Dateien geprüft.')
}
if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('Lokales Datenpaket: ' + e.message)
    process.exitCode = 1
  })
}
