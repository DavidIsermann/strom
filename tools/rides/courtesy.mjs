import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const browsers = /Chrom|Safari|WebKit|firefox/i
/** GPU milliseconds per second. A ride takes about 600 on an M1, idle tabs next to none. */
const limit = 150

/** Accumulated GPU nanoseconds per process, from `ioreg -rc AGXDeviceUserClient -l -w0`. */
export function gpuClients(text) {
  const clients = new Map()
  for (const block of text.split('+-o ').slice(1)) {
    const owner = /"IOUserClientCreator" = "pid (\d+), ([^"]*)"/.exec(block)
    if (!owner) continue
    const pid = Number(owner[1])
    const client = clients.get(pid) ?? { name: owner[2], ns: 0 }
    for (const [, ns] of block.matchAll(/"accumulatedGPUTime"=(\d+)/g)) client.ns += Number(ns)
    clients.set(pid, client)
  }
  return clients
}

/** `root` and everything below it, from `ps -axo pid=,ppid=`. */
export function family(text, root) {
  const rows = text
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
  const own = new Set([root])
  for (let size = 0; size !== own.size;) {
    size = own.size
    for (const [pid, parent] of rows) if (own.has(parent)) own.add(pid)
  }
  return own
}

/** The browser outside `own` that keeps the GPU busiest, if it is above the limit. */
export function rival(before, after, seconds, own) {
  let found = null
  for (const [pid, { name, ns }] of after) {
    // A process without an earlier reading would count its whole lifetime.
    if (own.has(pid) || !browsers.test(name) || !before.has(pid)) continue
    const load = Math.round((ns - before.get(pid).ns) / 1e6 / seconds)
    if (load > limit && load > (found?.load ?? 0)) found = { pid, name, load }
  }
  return found
}

async function reading() {
  const [gpu, processes] = await Promise.all([
    exec('ioreg', ['-rc', 'AGXDeviceUserClient', '-l', '-w0'], { maxBuffer: 2 ** 26 }),
    exec('ps', ['-axo', 'pid=,ppid=']),
  ])
  return {
    at: performance.now(),
    gpu: gpuClients(gpu.stdout),
    own: family(processes.stdout, process.pid),
  }
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const describe = ({ name, pid, load }) =>
  `${name} (${pid}) belegt die GPU mit ${load} ms pro Sekunde. Fährt gerade jemand? ` +
  'Die Testfahrt würde ruckeln und falsch messen. STROM_SHARE_GPU=1 schaltet die Prüfung ab.'
const enabled = () => process.platform === 'darwin' && process.env.STROM_SHARE_GPU !== '1'

/** Refuse to start hardware-GPU tests next to somebody's own ride. */
export async function requireFreeGpu() {
  if (!enabled()) return
  const before = await reading()
  await wait(2000)
  const after = await reading()
  const other = rival(before.gpu, after.gpu, (after.at - before.at) / 1000, after.own)
  if (other) throw Error(describe(other))
}

/** Stop at two busy readings in a row. Don't interrupt the runner during
 * cleanup or schedule another sample while ioreg is still responding. */
export async function monitor(sample, interrupt) {
  let before = await sample()
  let busy = 0
  let stopped = false
  let timer
  function stop() {
    stopped = true
    clearTimeout(timer)
  }
  async function check() {
    try {
      const after = await sample()
      if (stopped) return
      const other = rival(before.gpu, after.gpu, (after.at - before.at) / 1000, after.own)
      before = after
      busy = other ? busy + 1 : 0
      if (busy >= 2) {
        stop()
        interrupt(other)
        return
      }
      timer = setTimeout(check, 4000).unref()
    } catch (err) {
      stop()
      console.warn('GPU-Prüfung ausgefallen: ' + err.message)
    }
  }
  timer = setTimeout(check, 4000).unref()
  return stop
}

/** For standalone scripts Playwright takes its browser down on exit. */
export async function giveWay(interrupt = () => process.exit(75)) {
  if (!enabled()) return
  await requireFreeGpu()
  return monitor(reading, (other) => {
    console.error('Abgebrochen: ' + describe(other))
    interrupt()
  })
}

/** Let the test runner shut its workers and server down like Ctrl+C would.
 * Only signal the runner itself, never the user's browser or another job. */
export default async function protectRunner() {
  if (process.env.SOFTWARE === '1') return
  return giveWay(() => process.kill(process.pid, 'SIGINT'))
}
