import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const out = join(homedir(), '.cache/strom-review/hecken')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'hecken-review',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/world/country.ts') || code.includes('createHedges(')) return
        // Only for the standalone branch. Reuse the game's ground, lighting and cameras.
        return (
          "import { createHedges } from '../hecken'\n" +
          code.replace('return stages', 'stages.push(createHedges(geography,ground))\n return stages')
        )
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
  args:
    process.platform === 'linux' ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
})
try {
  const width = Number(process.env.WIDTH ?? 1440)
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 10) / 16) } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
      errors.push(msg.text())
    if (msg.type() === 'log') console.log(msg.text())
  })
  await page.route('**/*', async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
      })
    if (chunks.has(path)) return r.fulfill({ contentType: 'text/javascript', body: chunks.get(path) })
    if (
      !process.env.FALLBACK &&
      /^\/(nordstadt|nordgruen|fernrelief|materials|facades)\/[\w.-]+$/.test(path)
    ) {
      const body = await readFile(join('public', path)).catch(() =>
        readFile(join(homedir(), '.cache/strom-assets', path)).catch(() => null),
      )
      if (body) return r.fulfill({ body })
    }
    await r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://hecken.local/')
  await page.evaluate(async () => {
    const { createWorld, stock } = await import('/world.js')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    console.log(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    const options = { route: 'long', camera: 'cockpit', quality: 'high', light: 'day', rider: stock }
    const world = await createWorld(canvas, options)
    let time = 0
    window.shot = async (distanceM, camera, light) => {
      world.setOptions({ ...options, camera, light })
      const draw = () =>
        world.draw((time += 100), {
          distanceM,
          speedMps: 7.7,
          moving: true,
          cadenceRpm: 82,
          effort: 0.47,
        })
      draw()
      await new Promise((done) => setTimeout(done, 320))
      for (let i = 0; i < 4; i++) draw()
      console.log(distanceM, world.stats.calls, world.stats.triangles, world.stats.resolution)
      return canvas.toDataURL('image/png').split(',')[1]
    }
    window.release = () => world.dispose()
  })
  const views = process.argv.slice(2)
  for (const view of views.length
    ? views
    : ['24498-chase', '24498', '24520', '24526', '24537-side', '24542-cockpit-sunset']) {
    const [s, camera = 'cockpit', light = 'day'] = view.split('-')
    const pixels = await page.evaluate((args) => window.shot(...args), [Number(s), camera, light])
    if (errors.length) throw new Error(errors.join('\n'))
    await writeFile(join(out, view + '.png'), Buffer.from(pixels, 'base64'))
  }
  await page.evaluate(() => window.release())
} finally {
  await browser.close()
}
