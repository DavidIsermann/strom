// Run from the repository root. Serve in-memory builds and local assets only.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { accessSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'
import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'

const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const cache = process.env.TERRAIN_CACHE ?? join(assets, 'terrain')
const materials = process.env.STROM_MATERIALS ?? join(cache, '../materials')
const baseline = process.env.BASELINE ?? 'e964a7e'
const runs = Number(process.env.RUNS ?? 5)
assert(Number.isInteger(runs) && runs > 0 && runs % 2, 'Use an odd number of runs')

// Observe the actual buffers inside createTerrain without exporting internals
// or keeping references alive in application builds.
function instrument(path, code) {
  if (path === 'src/terrain/index.ts') {
    const field = 'const ground = groundSampler(heights, grid)'
    const capture = 'Object.assign(globalThis.sample, { heights, rgba, loaded: performance.now() })'
    return (
      code.replace(field, capture + '\n$&') +
      `
      import { route, northRoute } from '../course'
      import { DefaultLoadingManager } from 'three'
      export async function run(north, urls) {
        DefaultLoadingManager.setURLModifier(url => urls[url])
        const start = performance.now()
        const terrain = await createTerrain({ route: north ? northRoute : route })
        const total = performance.now() - start
        terrain.dispose()
        const { loaded, splitting, ready } = globalThis.sample
        return { field: loaded - start, material: splitting - loaded, split: ready - splitting, total }
      }
    `
    )
  }
  if (path === 'src/terrain/mesh.ts') {
    const split = 'const radii = splitRadii(heights, grid, route)'
    return code.replace(
      split,
      `
      globalThis.sample.splitting = performance.now()
      $&
      Object.assign(globalThis.sample, { radii, ready: performance.now() })
    `,
    )
  }
  return code
}

async function bundle(revision) {
  let sharedBed = false
  // Serve the production decoder from the same revision as its parent.
  const source = () => ({
    name: 'terrain-timing',
    enforce: 'pre',
    load(id) {
      const path = relative(process.cwd(), id)
      if (!/^src\/terrain\/[\w.]+\.ts$/.test(path)) return
      if (sharedBed && path === 'src/terrain/promenade.ts') return readFileSync(path, 'utf8')
      let code = revision
        ? execFileSync('git', ['show', revision + ':' + path], { encoding: 'utf8' })
        : readFileSync(path, 'utf8')
      // Hold the course geometry fixed in both runs. Older loaders predate the
      // promenade correction. Apply today's bed before measuring their split
      // instead of accepting any exceptions in the buffer comparisons.
      if (revision && path === 'src/terrain/index.ts' && !code.includes('levelPromenade(')) {
        const field = 'const ground = groundSampler(heights, grid)'
        assert(code.includes(field), 'Unsupported terrain loader in ' + revision)
        sharedBed = true
        console.log('Applying the current promenade bed to baseline', revision)
        code =
          "import { levelPromenade } from './promenade'\n" +
          code.replace(field, 'levelPromenade(heights, grid, options.route)\n' + field)
      }
      return instrument(path, code)
    },
  })
  const built = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [source()],
    worker: { plugins: () => [source()] },
    build: { write: false, target: 'es2022', lib: { entry: 'src/terrain/index.ts', formats: ['es'] } },
  })
  const { output } = [built].flat()[0]
  for (const file of output) {
    if (file.isEntry) continue
    const script = file.code ?? file.source
    const path = '/' + file.fileName
    if (workers.has(path)) assert.deepEqual(workers.get(path), script)
    workers.set(path, script)
  }
  return output.find((file) => file.isEntry).code
}

// Executed inside a fresh Chrome page per pair.
async function measure({ paths, north, reverse, offline }) {
  function compare(key, a, b) {
    if (!a || !b || a.length !== b.length || a.constructor !== b.constructor) {
      throw new Error('Incompatible buffers: ' + key)
    }
    for (let j = 0; j < a.length; j++) {
      if (a[j] !== b[j]) throw new Error(key + '[' + j + '] differs: ' + a[j] + ' vs ' + b[j])
    }
  }

  // Exclude the Playwright transport. Each version gets fresh object
  // URLs so even the JPEGs have to load on the second invocation.
  const assets = []
  for (const path of paths) assets.push([path, await (await fetch(path)).blob()])
  const get = globalThis.fetch
  const samples = {}
  const times = {}
  for (const id of reverse ? ['current', 'old'] : ['old', 'current']) {
    const urls = Object.fromEntries(assets.map(([path, blob]) => [path, URL.createObjectURL(blob)]))
    globalThis.fetch = (url, options) => get(urls[url], options)
    globalThis.sample = samples[id] = {}
    times[id] = await (await import('/' + id)).run(north, urls)
    for (const url of Object.values(urls)) URL.revokeObjectURL(url)
  }
  const lengths = {}
  for (const key of ['heights', 'rgba', 'radii']) {
    compare(key, samples.old[key], samples.current[key])
    lengths[key] = samples.current[key].length
  }
  // Estimate the cost of a sidecar already in memory. Inflate directly
  // into the destination while hashing the input heights.
  if (offline) {
    const { heights, radii } = samples.current
    const stream = new Blob([radii]).stream().pipeThrough(new CompressionStream('gzip'))
    const compressed = await new Response(stream).blob()
    const start = performance.now()
    const digest = crypto.subtle.digest('SHA-256', heights)
    const bytes = new Uint8Array(radii.byteLength)
    let offset = 0
    await compressed
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
      .pipeTo(
        new WritableStream({
          write(data) {
            bytes.set(data, offset)
            offset += data.length
          },
        }),
      )
    await digest
    times.offline = { inflateWithHeightHash: performance.now() - start }
    lengths.gzipBytes = compressed.size
    if (offset !== bytes.length) throw new Error('Truncated radii')
    compare('gzip', radii, new Uint16Array(bytes.buffer))
  }
  return { times, lengths }
}

const workers = new Map()
const scripts = { old: await bundle(baseline), current: await bundle() }
const browser = await launchReview({ channel: 'chrome', chromiumSandbox: true, headless: true })
try {
  console.log({ chrome: browser.version(), baseline, runs })
  for (const course of ['rhine', 'north']) {
    const files = { ['/terrain/' + course + '.bin']: join(cache, course + '.bin') }
    for (const name of ['grass', 'paving', 'stone', 'lane']) {
      files['/materials/' + name + '.jpg'] = join(materials, name + '.jpg')
    }
    for (const file of Object.values(files)) accessSync(file)
    const results = []
    for (let i = 0; i < runs; i++) {
      const page = await browser.newPage()
      await page.route('**/*', (route) => {
        const path = new URL(route.request().url()).pathname
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
        if (files[path]) return route.fulfill({ path: files[path] })
        if (workers.has(path))
          return route.fulfill({ contentType: 'text/javascript', body: workers.get(path) })
        if (path === '/old' || path === '/current') {
          return route.fulfill({ contentType: 'text/javascript', body: scripts[path.slice(1)] })
        }
        return route.fulfill({ status: 404 })
      })
      await page.goto('http://localhost/')
      const result = await page.evaluate(measure, {
        paths: Object.keys(files),
        north: course === 'north',
        reverse: i % 2,
        offline: !!process.env.OFFLINE,
      })
      results.push(result.times)
      if (!i) console.log(course, 'verified', result.lengths)
      await page.close()
    }
    for (const id of Object.keys(results[0])) {
      const medians = {}
      for (const key of Object.keys(results[0][id])) {
        const values = results.map((r) => r[id][key]).sort((a, b) => a - b)
        assert(values.every(Number.isFinite))
        medians[key] = +values[Math.floor(runs / 2)].toFixed(1)
      }
      console.log(course, id, 'median ms', medians)
    }
  }
} finally {
  await browser.close()
}
