import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync } from 'node:fs'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it } from 'vitest'

const scripts = fileURLToPath(new URL('../scripts/', import.meta.url))
const preload = new URL('./launcher-socket.mjs', import.meta.url).href
let folder, socketPath, app, cleanup

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'strom-'))
  socketPath = join(folder, 's')
  app = join(folder, 'app')
  cleanup = []
  mkdirSync(join(app, 'scripts'), { recursive: true })
  mkdirSync(join(app, 'dist'))
  for (const name of ['start.mjs', 'ble-bridge.mjs'])
    copyFileSync(join(scripts, name), join(app, 'scripts', name))
  writeFileSync(join(app, 'dist/index.html'), '<title>Strom</title>')
  writeFileSync(join(app, 'dist/film.mp4'), '0123456789')
})
afterEach(async () => {
  for (const stop of cleanup.reverse()) await stop()
  rmSync(folder, { recursive: true, force: true })
})

function launch(root = app, env = {}) {
  const child = spawn(
    process.execPath,
    ['--import', preload, join(root, 'scripts/start.mjs'), '--no-build', '--no-open'],
    { env: { PATH: process.env.PATH, STROM_TEST_SOCKET: socketPath, ...env } },
  )
  const run = { child, output: '' }
  const closed = new Promise((resolve) => child.once('close', resolve))
  run.serving = new Promise((resolve) => {
    const collect = (chunk) => {
      run.output += chunk
      if (run.output.includes('Ctrl+C kannst du')) resolve('serving')
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
  })
  run.outcome = Promise.race([run.serving, closed])
  run.stop = () => {
    child.kill('SIGTERM')
    return closed
  }
  cleanup.push(run.stop)
  return run
}
function ask(path = '/', headers = {}, method = 'HEAD') {
  return new Promise((resolve, reject) => {
    const options = { socketPath, path, method, headers: { host: 'localhost:5190', ...headers } }
    const req = request(options, async (res) => {
      let body = ''
      for await (const chunk of res) body += chunk
      resolve({ status: res.statusCode, headers: res.headers, body })
    })
    req.on('error', reject).end()
  })
}
// A server that this launcher did not start. It records everything it is asked.
async function occupy(headers) {
  const seen = []
  const server = createServer((req, res) => {
    seen.push(req.method + ' ' + req.url)
    res.writeHead(200, { 'Content-Type': 'text/html', ...headers }).end()
  })
  await new Promise((resolve) => server.listen(socketPath, resolve))
  cleanup.push(() => new Promise((resolve) => server.close(resolve)))
  return { server, seen }
}
function version(root = app) {
  const hash = createHash('sha256')
  for (const file of ['scripts/start.mjs', 'scripts/ble-bridge.mjs', 'dist/index.html'])
    hash.update(readFileSync(join(root, file)))
  return hash.digest('hex')
}
function expectAdvice({ output }) {
  expect(output).toContain('ältere oder andere Fassung')
  const steps = ['Speichere zuerst', 'Beende', 'Starte Strom danach erneut'].map((s) =>
    output.indexOf(s),
  )
  expect(steps).not.toContain(-1)
  expect(steps).toEqual(steps.toSorted((a, b) => a - b))
  expect(output).not.toContain('Strom läuft auf')
}

it('serves films in parts and names the version that Strom.app computes from its package', async () => {
  const first = launch()
  expect(await first.outcome).toBe('serving')
  const index = await ask()
  expect(index.headers).toMatchObject({ 'x-strom': 'local-v1', 'x-strom-version': version() })
  const film = await ask('/film.mp4', { range: 'bytes=2-5' }, 'GET')
  expect(film).toMatchObject({ status: 206, body: '2345' })
  expect(film.headers).toMatchObject({ 'content-type': 'video/mp4', 'content-range': 'bytes 2-5/10' })
  expect(film.headers).not.toHaveProperty('x-strom-version')
})

it('reuses the server for the same web folder, after a rebuild and from an identical copy', async () => {
  const first = launch()
  expect(await first.outcome).toBe('serving')
  const second = launch()
  expect(await second.outcome).toBe(0)
  expect(second.output).toContain('Strom läuft auf http://localhost:5190')
  writeFileSync(join(app, 'dist/index.html'), '<title>Strom</title>new build')
  const copy = join(folder, 'copy')
  cpSync(app, copy, { recursive: true })
  for (const root of [app, copy]) expect(await launch(root).outcome).toBe(0)
  expect(first.child.exitCode).toBeNull()
})

it('distinguishes releases where only the discovery page changed', async () => {
  const page = 'dist/entdecken/index.html'
  mkdirSync(join(app, 'dist/entdecken'))
  writeFileSync(join(app, page), '<title>Strom · Berlin</title>')
  const first = launch()
  expect(await first.outcome).toBe('serving')
  const other = join(folder, 'other')
  cpSync(app, other, { recursive: true })
  expect(await launch(other).outcome).toBe(0)
  writeFileSync(join(other, page), '<title>Strom · Düsseldorf</title>')
  const second = launch(other)
  expect(await second.outcome).toBe(1)
  expectAdvice(second)
  expect((await ask('/entdecken/', {}, 'GET')).body).toContain('Berlin')
  copyFileSync(join(other, page), join(app, page))
  expect(await launch(other).outcome).toBe(0)
  expect((await ask('/entdecken/', {}, 'GET')).body).toContain('Düsseldorf')
  expect(first.child.exitCode).toBeNull()
})

it('settles simultaneous starts on one server', async () => {
  const runs = [launch(), launch(), launch()]
  const outcomes = await Promise.all(runs.map((run) => run.outcome))
  expect(outcomes.toSorted()).toEqual([0, 0, 'serving'])
  const late = launch(app, { STROM_TEST_RACE: '1' })
  expect(await late.outcome).toBe(0)
  expect(late.output).toContain('Strom läuft auf')
})

it.each(['0', '1'])(
  'leaves a server from before the version header alone (lost race: %s)',
  async (race) => {
    const { server, seen } = await occupy({ 'X-Strom': 'local-v1' })
    const run = launch(app, { STROM_TEST_RACE: race })
    expect(await run.outcome).toBe(1)
    expectAdvice(run)
    expect(server.listening).toBe(true)
    expect(seen).toEqual(['HEAD /'])
  },
)

it('recognises a process that still runs the previous code from the same folder', async () => {
  const first = launch()
  expect(await first.outcome).toBe('serving')
  appendFileSync(join(app, 'scripts/ble-bridge.mjs'), '\n// update\n')
  const second = launch()
  expect(await second.outcome).toBe(1)
  expectAdvice(second)
  expect(first.child.exitCode).toBeNull()
  await first.stop()
  expect(await launch().outcome).toBe('serving')
})

it('recognises another web build and a checkout without its own build', async () => {
  const first = launch()
  expect(await first.outcome).toBe('serving')
  const other = join(folder, 'other')
  cpSync(app, other, { recursive: true })
  writeFileSync(join(other, 'dist/index.html'), '<title>Strom</title>other')
  const second = launch(other)
  expect(await second.outcome).toBe(1)
  expectAdvice(second)
  rmSync(join(other, 'dist'), { recursive: true })
  const third = launch(other)
  expect(await third.outcome).toBe(1)
  expectAdvice(third)
  expect((await ask()).headers['x-strom-version']).toBe(version())
})

it('does not mistake another service for Strom', async () => {
  const { server } = await occupy({ 'X-Strom-Version': version() })
  const run = launch()
  expect(await run.outcome).toBe(1)
  expect(run.output).toContain('konnte den lokalen Port 5190 nicht öffnen')
  expect(run.output).not.toContain('Fassung')
  expect(server.listening).toBe(true)
})
