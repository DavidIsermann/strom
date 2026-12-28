import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { makeBleBridge } from '../scripts/ble-bridge.mjs'
import { macScan, offersMacScan } from '../src/sensors/mac'
const realFetch = globalThis.fetch
const host = 'localhost:5190'
const origin = 'http://' + host
const json = { 'X-Strom-Ble': '1', 'Content-Type': 'application/json' }
let relay, server, send, commands, requests, startURL

beforeEach(async () => {
  commands = []
  requests = []
  relay = makeBleBridge({
    available: () => true,
    launch() {
      const stream = Object.assign(new EventEmitter(), {
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        exitCode: null,
        kill: vi.fn(),
      })
      send = (packet) => stream.stdout.write(JSON.stringify(packet) + '\n')
      stream.stdin.on('data', (chunk) => {
        const cmd = JSON.parse(chunk.toString('utf8'))
        commands.push(cmd)
        if (cmd.cmd === 'scan') {
          send({ type: 'state', state: 'poweredOn' })
          send({ type: 'count', total: 11 })
          send({ type: 'device', id: 'bike-1', name: 'VANRYSEL-HT-Test', services: [0x1826], rssi: -60 })
        }
        if (cmd.cmd === 'connect') {
          send({ type: 'connected', name: 'VANRYSEL-HT-Test', protocol: 'FTMS' })
          send({ type: 'data', characteristic: 0x2ad2, bytes: [0x45, 0, 180, 0, 175, 0] })
        }
        if (cmd.cmd === 'quit') {
          stream.exitCode = 0
          stream.stdout.end()
          stream.emit('close')
        }
      })
      return stream
    },
  })
  server = createServer((req, res) => {
    req.headers.host = req.headers['x-test-host'] ?? host
    requests.push(req.url)
    void relay.handle(req, res, { 'X-Strom': 'local-v1' })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  startURL = 'http://127.0.0.1:' + server.address().port
  vi.stubGlobal('location', new URL(origin))
  vi.stubGlobal('fetch', (path, init) =>
    realFetch(startURL + path, { ...init, headers: { origin, ...init?.headers } }),
  )
})
afterEach(async () => {
  relay.close()
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  vi.unstubAllGlobals()
})

it('only starts a local scan on request, presents a device and decodes the chosen FTMS stream', async () => {
  expect(await offersMacScan()).toBe(true)
  expect(commands).toEqual([])
  const seen = vi.fn(),
    data = vi.fn(),
    lost = vi.fn()
  const scan = macScan('trainer', seen)
  const promise = scan.open(data, lost)
  await vi.waitFor(() => expect(seen.mock.lastCall[0].devices).toHaveLength(1))
  expect(seen.mock.lastCall[0]).toMatchObject({ stage: 'search', count: 11 })
  await scan.select('unadvertised')
  expect(commands).toEqual([{ cmd: 'scan', kind: 'trainer' }])
  expect(requests).toEqual(['/local/ble/available', '/local/ble/scan'])
  await scan.select('bike-1')
  const sensor = await promise
  expect(sensor.protocol).toBe('FTMS · Mac')
  scan.cancel()
  await vi.waitFor(() => expect(data).toHaveBeenCalledWith({ cadenceRpm: 90, powerW: 175 }))
  send({ type: 'data', characteristic: 0x2a37, bytes: [0, 121] })
  send({ type: 'data', characteristic: 0x2ad2, bytes: [0x41, 0, 256, 1] })
  send({ type: 'data', characteristic: 0x2ad2, bytes: [0x41, 0, 0, 0] })
  await vi.waitFor(() => expect(data).toHaveBeenLastCalledWith({ powerW: 0 }))
  expect(data).toHaveBeenCalledTimes(2)
  await sensor.disconnect()
  expect(lost).toHaveBeenCalledOnce()
  await vi.waitFor(() => expect(commands.at(-1)).toEqual({ cmd: 'quit' }))
})
it('refuses cross-origin requests, unsupported headers, arbitrary actions and stale sessions', async () => {
  for (const headers of [
    { origin: 'https://example.org' },
    { origin: '' },
    { 'X-Strom-Ble': '' },
    { 'Content-Type': 'text/plain' },
    { 'x-test-host': 'unknown.test:5190' },
    { 'Sec-Fetch-Site': 'cross-site' },
  ]) {
    const reply = await fetch('/local/ble/scan', {
      method: 'POST',
      headers: { ...json, ...headers },
      body: '{"kind":"trainer"}',
    })
    expect(reply.status).toBe(403)
  }
  expect(
    (
      await fetch('/local/ble/select', {
        method: 'POST',
        headers: json,
        body: '{"session":"dummy","id":"bike-1"}',
      })
    ).status,
  ).toBe(409)
  expect(
    (await fetch('/local/ble/scan', { method: 'POST', headers: json, body: '{"kind":"other"}' })).status,
  ).toBe(400)
  expect(commands).toHaveLength(0)
})
it('cleans up the subprocess if the user dismisses a scan or refuses access', async () => {
  const seen = vi.fn()
  const first = macScan('heart', seen)
  const closed = first.open(vi.fn(), vi.fn())
  await vi.waitFor(() => expect(seen.mock.lastCall[0].devices.length).toBe(1))
  const duplicate = macScan('heart', vi.fn())
  await expect(duplicate.open(vi.fn(), vi.fn())).rejects.toThrow('anderen Fenster')
  first.cancel()
  await expect(closed).rejects.toThrow('abgebrochen')
  await vi.waitFor(() => expect(commands.at(-1)).toEqual({ cmd: 'quit' }))
  const denied = macScan('trainer', seen)
  const waiting = denied.open(vi.fn(), vi.fn())
  await vi.waitFor(() => expect(commands.at(-1).kind).toBe('trainer'))
  send({ type: 'state', state: 'unauthorized' })
  await expect(waiting).rejects.toThrow('macOS')
})
