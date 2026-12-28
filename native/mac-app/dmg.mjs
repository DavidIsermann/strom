#!/usr/bin/env node
// Wraps a finished Strom.app into a disk image for sharing.
// node native/mac-app/dmg.mjs .cache/strom-app-XXXXXX/Strom.app
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const sources = fileURLToPath(new URL('.', import.meta.url))
const app = resolve(process.argv[2] ?? '')
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 2] })
if (basename(app) !== 'Strom.app' || !existsSync(join(app, 'Contents/Info.plist')))
  throw Error('Aufruf: node native/mac-app/dmg.mjs <Pfad zu Strom.app>')

run('/usr/bin/codesign', '--verify', '--deep', '--strict', app)
const plist = join(app, 'Contents/Info.plist')
const version = run('/usr/bin/plutil', '-extract', 'CFBundleShortVersionString', 'raw', plist).trim()
const image = join(dirname(app), `Strom-${version}.dmg`)
if (existsSync(image)) throw Error('Schon vorhanden – ' + image)
const stage = mkdtempSync(join(dirname(app), 'dmg-'))
try {
  // A clone on APFS, so staging takes no additional space.
  run('/bin/cp', '-cR', app, join(stage, 'Strom.app'))
  symlinkSync('/Applications', join(stage, 'Applications'))
  copyFileSync(join(sources, 'Read me first.txt'), join(stage, 'Read me first.txt'))
  const options = ['-volname', 'Strom', '-srcfolder', stage, '-fs', 'APFS', '-format', 'ULFO']
  run('/usr/bin/hdiutil', 'create', '-quiet', ...options, image)
  run('/usr/bin/hdiutil', 'verify', '-quiet', image)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
const sum = createHash('sha256').update(readFileSync(image)).digest('hex')
writeFileSync(image + '.sha256', `${sum}  ${basename(image)}\n`)
console.log(image)
