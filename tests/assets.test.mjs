import { afterEach, beforeEach, describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, mkdir, rm, writeFile, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { parseIndex, inspect, restore, withPack } from '../scripts/assets.mjs'

const sha = (text) => createHash('sha256').update(text).digest('hex')
const line = sha('rhine') + '  terrain/rhine.bin'
describe('verified local asset import', () => {
  let dir, source, dest
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'strom-transfer-'))
    source = join(dir, 'input data')
    dest = join(dir, 'public')
    await mkdir(join(source, 'terrain'), { recursive: true })
    await writeFile(join(source, 'terrain', 'rhine.bin'), 'rhine')
  })
  afterEach(async () => rm(dir, { recursive: true, force: true }))
  it('accepts only named files in the packaged folders', () => {
    for (const text of [
      '',
      line + '\n' + line,
      'bad  terrain/north.bin',
      ...[
        'terrain/../../etc',
        'terrain/north.jpg.bak',
        'ride.tcx',
        '/tmp/abc',
        'users/fahrt.gpx',
        'panorama/secret.json',
        'panorama/other.png',
        'panorama/../lights.json',
      ].map((n) => sha('a') + '  ' + n),
    ])
      expect(() => parseIndex(text)).toThrow()
  })
  it('ships the same city plates and lighting as the reviewed captures', async () => {
    const data = await readFile(new URL('../scripts/assets.sha256', import.meta.url), 'utf8')
    const media = await readFile(new URL('../tools/entdecken/media.sha256', import.meta.url), 'utf8')
    const expected = parseIndex(media.trim().replaceAll('  ', '  panorama/'))
    expect(expected).toHaveLength(10)
    expect(parseIndex(data).filter((record) => record.name.startsWith('panorama/'))).toEqual(expected)
  })
  it('skips verified files and leaves unrelated files intact', async () => {
    const list = parseIndex(line)
    expect(await inspect(dest, list)).toEqual(list)
    expect(await restore(dest, list, source)).toBe(1)
    await writeFile(join(dest, 'strom.svg'), 'user')
    expect(await restore(dest, list, join(dir, 'does not exist'))).toBe(0)
    expect(await readFile(join(dest, 'strom.svg'), 'utf8')).toBe('user')
    expect(await inspect(dest, list)).toEqual([])
  })
  it('does not deploy any files if another one is damaged', async () => {
    const data = parseIndex(line + '\n' + sha('north') + '  terrain/north.bin')
    await writeFile(join(source, 'terrain', 'north.bin'), 'defect')
    await mkdir(join(dest, 'terrain'), { recursive: true })
    await writeFile(join(dest, 'terrain', 'rhine.bin'), 'old')
    await expect(restore(dest, data, source)).rejects.toThrow('Prüfsumme')
    expect(await readFile(join(dest, 'terrain', 'rhine.bin'), 'utf8')).toBe('old')
    expect(await readdir(dir)).toHaveLength(2)
  })
  it('unpacks a release pack only if its hash matches and leaves nothing behind', async () => {
    const pack = join(dir, 'pack.tar.gz')
    execFileSync('tar', ['-czf', pack, '-C', source, 'terrain'])
    const data = await readFile(pack)
    const server = createServer((_, response) => response.end(data)).listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    const url = 'http://127.0.0.1:' + server.address().port
    let used
    try {
      const count = await withPack({ url, sha256: sha(data) }, (files) => {
        used = files
        return restore(dest, parseIndex(line), files)
      })
      expect(count).toBe(1)
      expect(await readFile(join(dest, 'terrain', 'rhine.bin'), 'utf8')).toBe('rhine')
      await expect(readdir(used)).rejects.toThrow('ENOENT')
      await expect(withPack({ url, sha256: sha('other') }, () => 1)).rejects.toThrow('Prüfsumme')
    } finally {
      server.close()
    }
  })
  it('does not follow a linked package folder', async () => {
    await mkdir(dest)
    await symlink(join(source, 'terrain'), join(dest, 'terrain'), 'dir')
    await expect(restore(dest, parseIndex(line), source)).rejects.toThrow('Verzeichnis')
  })
})
