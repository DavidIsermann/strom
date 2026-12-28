import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'

const env = process.env
const assets = env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const directory = env.STROM_REPORT ?? join(homedir(), '.cache/rheinpark', String(Date.now()))
await mkdir(directory, { recursive: true })
console.log(directory)
// Keep the checkout untouched while testing the caller's integration in the actual game.
const result = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'preview-park',
      transform(src, id) {
        if (!id.endsWith('/world/urban.ts')) return
        if (!env.BASELINE && !src.includes('createParkLife')) {
          const insert = 'stages.push(createPeople(quay.people, faces))'
          if (!src.includes(insert)) throw Error('Check urban integration')
          src =
            "import { createParkLife } from '../rheinpark'\n" +
            src.replace(
              insert,
              `
        const park = createParkLife(course, ground.ground)
        stages.push(park, createPeople([...quay.people, ...park.people], faces))
        `,
            )
        }
        return src.replace('return stages', 'globalThis.stages = stages; return stages')
      },
    },
  ],
  build: { write: false, target: 'es2022', lib: { entry: 'src/world/renderer.ts', formats: ['es'] } },
})
const bundle = [result].flat()[0].output
const entry = '/' + bundle.find((f) => f.isEntry).fileName
const browser = await launchReview({
  channel: 'chrome',
  chromiumSandbox: true,
  headless: true,
  args: ['--enable-gpu'],
})
try {
  for (const route of (env.COURSES ?? 'city north').split(' ')) {
    for (const mode of (env.MODES ?? 'terrain fallback').split(' ')) {
      const shots = (
        env[route.toUpperCase() + '_SHOTS'] ??
        env.SHOTS ??
        (route === 'city'
          ? '4034 4294-4 7118 7484-2 7484-8 7634'
          : '4034 4294-4 4701-3 6546 7835 8910-4 11290 11502-3 11715')
      ).split(' ')
      const page = await browser.newPage({
        viewport: { width: Number(env.WIDTH ?? 1152), height: Number(env.HEIGHT ?? 648) },
      })
      const errors = []
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('console', (item) => {
        if (item.type() === 'error') errors.push(item.text().slice(0, 350))
      })
      await page.route('**/*', async (r) => {
        const url = new URL(r.request().url()),
          path = url.pathname
        if (url.origin !== 'http://localhost') return r.abort()
        if (path === '/')
          return r.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{width:100vw;height:100vh}</style><canvas></canvas>',
          })
        const part = bundle.find((f) => '/' + f.fileName === path)
        if (part) return r.fulfill({ contentType: 'text/javascript', body: part.code ?? part.source })
        if (mode === 'fallback' && path.startsWith('/terrain/'))
          return r.fulfill({ body: '', status: 200 })
        if (/^\/(?:[a-z0-9_-]+\/)+[a-z0-9_.-]+\.(?:jpg|jpeg|webp|hdr|bin|png)$/i.test(path))
          return r.fulfill({ path: join(assets, path) })
        return r.fulfill({ status: 404 })
      })
      const prefix = route + '-' + mode
      await page.exposeFunction('saveShot', async (id, image) => {
        await writeFile(
          join(directory, prefix + '-' + id + '.jpg'),
          Buffer.from(image.split(',')[1], 'base64'),
        )
      })
      await page.goto('http://localhost/')
      const report = await page.evaluate(
        async ({ entry, route, shots, mode, baseline }) => {
          const { createWorld, stock } = await import(entry)
          const canvas = document.querySelector('canvas')
          const opts = { route, light: 'day', quality: 'high', camera: 'chase', rider: stock }
          const start = performance.now()
          const world = await createWorld(canvas, opts)
          const loadMs = performance.now() - start
          const base = globalThis.stages[0].root.name
          if ((mode === 'fallback') !== base.includes('Basismodell'))
            throw Error('Unexpected terrain ' + base)
          const gl = canvas.getContext('webgl2')
          const gpu = gl.getExtension('WEBGL_debug_renderer_info')
          const device = gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : 'unknown'
          const results = []
          const park = globalThis.stages.find((s) => s.root.name === 'Rheinpark · Wiesen')
          const cost = {}
          if (!park && !baseline) throw Error('Missing park stage')
          if (park) {
            const dog = park.root.children.find((m) => m.isSkinnedMesh)
            for (const [name, x, z] of [
              ['outside', 0, 0],
              ['hound', dog.position.x, dog.position.z],
            ]) {
              const times = []
              for (let j = 0; j < 25; j++) {
                const start = performance.now()
                for (let i = 0; i < 1000; i++) park.update(x, z, (j * 1000 + i) / 60)
                if (j >= 5) times.push(performance.now() - start)
              }
              times.sort((a, b) => a - b)
              cost[name] = { medianUs: times[10], p95Us: times[18] }
            }
          }
          for (const id of shots) {
            const [m, seconds = '8', camera = 'chase'] = id.split('-')
            world.setOptions({ ...opts, camera })
            const before = performance.now()
            world.draw(100 + results.length * 100, {
              distanceM: +m,
              worldSeconds: +seconds,
              speedMps: 7,
              cadenceRpm: 82,
              effort: 0.5,
              moving: true,
            })
            const drawMs = performance.now() - before
            const image = canvas.toDataURL('image/jpeg', 0.965)
            results.push({
              id,
              drawMs,
              withReadbackMs: performance.now() - before,
              calls: world.stats.calls,
              triangles: world.stats.triangles,
            })
            await window.saveShot(id, image)
          }
          world.dispose()
          return { base, loadMs, device, cost, results }
        },
        { entry, route, shots, mode, baseline: !!env.BASELINE },
      )
      console.log(prefix, report, errors)
      await writeFile(
        join(directory, prefix + '.json'),
        JSON.stringify({ ...report, errors, chrome: browser.version() }, null, 2),
      )
      if (errors.length) process.exitCode = 1
      await page.close()
    }
  }
} finally {
  await browser.close()
}
