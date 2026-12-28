import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const out = join(homedir(), '.cache/strom-review/landwege')
const cache = join(homedir(), '.cache/strom-assets')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  resolve: { dedupe: ['three'] },
  plugins: [
    {
      name: 'landwege-preview',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/world/country.ts')) return
        // Only for standalone branch review. Never edit the integration file.
        let withStage = code
        if (!code.includes('createCountryDetails(')) {
          let imports = "import { createCountryDetails } from '../landwege'\n"
          let setup = 'const details = createCountryDetails(geography,ground)\n stages.push(details)\n'
          if (process.env.VERGE_SRC && !code.includes('createVerge(')) {
            imports += 'import { createVerge } from ' + JSON.stringify(process.env.VERGE_SRC) + '\n'
            setup +=
              'stages.push(createVerge(geography,ground,[...exclusions,...details.vergeExclusions]))\n'
          }
          withStage = imports + code.replace('return stages', setup + 'return stages')
        }
        if (!withStage.includes('createCountryDetails(')) throw new Error('Country entry changed')
        return withStage
          .replace('.catch(() => createFallback(course))', '')
          .replace('.catch(() => null)', '')
      },
    },
  ],
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'src/world/renderer.ts', formats: ['es'], fileName: () => 'world.js' },
  },
})
const chunks = new Map(
  [built]
    .flat()
    .flatMap((b) => b.output.map((asset) => ['/' + asset.fileName, asset.code ?? asset.source])),
)
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: process.env.CPU
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : process.platform === 'linux'
      ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist']
      : [],
})
try {
  const width = Number(process.env.WIDTH ?? 1280)
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error' && !e.text().includes('Failed to load resource')) errors.push(e.text())
    if (e.type() === 'log') console.log(e.text())
  })
  await page.route('**/*', async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
      })
    if (chunks.has(path)) return r.fulfill({ contentType: 'text/javascript', body: chunks.get(path) })
    if (/^\/(nordstadt|nordgruen|fernrelief|materials)\/[\w.-]+$/.test(path)) {
      const body = await readFile(
        process.env.MATERIALS && path.startsWith('/materials/')
          ? join(process.env.MATERIALS, path.slice(11))
          : join('public', path),
      ).catch(() => readFile(join(cache, path)).catch(() => null))
      if (body) return r.fulfill({ body })
    }
    await r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://landwege.local/')
  await page.evaluate(
    async ([camera, light]) => {
      const { createWorld, stock } = await import('/world.js')
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      console.log(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
      const world = await createWorld(canvas, {
        route: 'long',
        camera,
        quality: 'high',
        light,
        rider: stock,
      })
      await new Promise((done) => setTimeout(done, 800))
      let time = 0
      window.shot = async (distanceM) => {
        const draw = () =>
          world.draw((time += 100), {
            distanceM,
            speedMps: 7.7,
            moving: true,
            cadenceRpm: 82,
            effort: 0.47,
          })
        draw()
        await new Promise((done) => setTimeout(done, 280))
        for (let i = 0; i < 5; i++) draw()
        console.log(distanceM, world.stats.calls, world.stats.triangles, world.stats.resolution)
        return canvas.toDataURL('image/png').split(',')[1]
      }
      window.release = () => world.dispose()
    },
    [process.env.CAMERA ?? 'cockpit', process.env.LIGHT ?? 'day'],
  )
  const args = process.argv.slice(2).map(Number)
  for (const s of args.length
    ? args
    : [
        7932, 8132, 8509, 9132, 9833, 10000, 10770, 12366, 19810, 20353, 20917, 21979, 22324, 22779,
        23517, 24054, 30372,
      ]) {
    const pixels = await page.evaluate((s) => window.shot(s), s)
    if (errors.length) throw new Error(errors.join('\n'))
    const name = [process.env.CAMERA ?? 'cockpit', process.env.LIGHT ?? 'day', s].join('-')
    await writeFile(join(out, name + '.png'), Buffer.from(pixels, 'base64'))
  }
  await page.evaluate(() => window.release())
} finally {
  await browser.close()
}
