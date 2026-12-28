#!/usr/bin/env node
// Fetches the pinned official Node.js build that ships inside Strom.app.
// node native/mac-app/runtime.mjs
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const version = 'v22.22.3'
const name = `node-${version}-darwin-arm64`
// From https://nodejs.org/dist/v22.22.3/SHASUMS256.txt
const archive = '0da7ff74ef8611328c8212f17943368713a2ad953fb7d89a8c8a0eae87c23207'
export const binary = '5d9d3872911e2340a43b707962e68143de8a4e8d54628845c0c4f2de1fb7cd5c'

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

/** Throws unless the folder holds exactly the pinned runtime and its licence. */
export function check(folder) {
  const node = join(folder, 'node')
  if (!existsSync(node) || !existsSync(join(folder, 'LICENSE')))
    throw Error('Node.js fehlt. Bitte node native/mac-app/runtime.mjs ausführen.')
  if (sha256(readFileSync(node)) !== binary) throw Error('Unerwartete Node.js-Datei – ' + node)
}

async function fetchRuntime(cache) {
  const target = join(cache, 'runtime', version)
  if (existsSync(target)) {
    check(target)
    return target
  }
  const response = await fetch(`https://nodejs.org/dist/${version}/${name}.tar.gz`)
  if (!response.ok) throw Error('Download fehlgeschlagen – HTTP ' + response.status)
  const data = Buffer.from(await response.arrayBuffer())
  if (sha256(data) !== archive) throw Error('Die Prüfsumme von Node.js stimmt nicht.')
  mkdirSync(join(cache, 'runtime'), { recursive: true })
  const temp = mkdtempSync(join(cache, 'runtime-'))
  try {
    const file = join(temp, 'node.tar.gz')
    const folder = join(temp, version)
    mkdirSync(folder)
    writeFileSync(file, data)
    const inside = [`${name}/bin/node`, `${name}/LICENSE`]
    execFileSync('/usr/bin/tar', ['-xzf', file, '-C', temp, ...inside])
    renameSync(join(temp, inside[0]), join(folder, 'node'))
    renameSync(join(temp, inside[1]), join(folder, 'LICENSE'))
    check(folder)
    renameSync(folder, target)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  return target
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const project = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
  console.log(await fetchRuntime(join(project, '.cache')))
}
