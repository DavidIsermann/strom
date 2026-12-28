import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const offline = process.env.OFFLINE === '1'
const before = process.env.BEFORE === '1'
const light = process.env.LIGHT ?? 'day'
const camera = process.env.CAMERA ?? 'cockpit'
const orbit = process.env.YAW ? { yaw: Number(process.env.YAW), lift: 0.61, zoom: 0.84 } : undefined
const out = join(
  homedir(),
  '.cache/strom-review/lohausen',
  before ? 'before' : offline ? 'offline' : 'full',
)
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'lohausen-review',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/world/country.ts')) return
        // The integration belongs to world/country. Inject only in this in-memory build.
        if (!before && !code.includes('createLohausen(')) {
          code =
            "import { createLohausen } from '../lohausen'\n" +
            code
              .replace(
                'stages.push(details)',
                'stages.push(details)\n const lohausen = createLohausen(course, ground)\n stages.push(lohausen)',
              )
              .replace(
                '...details.vergeExclusions',
                '...details.vergeExclusions, ...lohausen.vergeExclusions',
              )
        }
        return code
          .replace(
            'const ground = terrain.ground',
            `
        if (!terrain.root.name.includes('${offline ? 'Basismodell' : 'DGM1'}')) throw Error(terrain.root.name)
        const ground = terrain.ground
      `,
          )
          .replace(
            'return stages',
            `
        if (stages.some(s => s.root.name.startsWith('Lohausen')) === ${before}) throw Error('Stage')
        if (Boolean(city) === ${offline}) throw Error('Nordstadt')
        return stages
      `,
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
  [built].flat().flatMap((b) => b.output.map((a) => ['/' + a.fileName, a.code ?? a.source])),
)
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--renderer-process-limit=1'],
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
    if (
      /^\/(nordstadt|nordgruen|fernrelief|materials|portraits|quay)\/[\w.-]+$/.test(path) &&
      (!offline || path.startsWith('/materials/'))
    ) {
      const body = await readFile(join(assets, path)).catch(() => null)
      if (body) return r.fulfill({ body })
    }
    await r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://lohausen.local/')
  await page.evaluate(
    async ({ camera, light, worldSeconds, orbit }) => {
      const { createWorld, stock } = await import('/world.js')
      const canvas = document.querySelector('canvas')
      const world = await createWorld(canvas, {
        route: 'long',
        camera,
        quality: 'high',
        light,
        rider: stock,
      })
      const gl = canvas.getContext('webgl2')
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      console.log(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
      let time = 0
      window.shot = async (distanceM) => {
        const draw = () =>
          world.draw((time += 100), {
            distanceM,
            worldSeconds,
            playback: orbit
              ? { seconds: worldSeconds, along: distanceM, phase: 0.12, cut: distanceM, orbit }
              : undefined,
            speedMps: 7.7,
            moving: true,
            cadenceRpm: 82,
            effort: 0.47,
          })
        draw()
        await new Promise((resolve) => setTimeout(resolve, 300))
        for (let i = 0; i < 4; i++) draw()
        console.log(distanceM, world.stats.calls, world.stats.triangles, world.stats.resolution)
        return canvas.toDataURL().split(',')[1]
      }
      window.release = () => world.dispose()
    },
    { camera, light, orbit, worldSeconds: Number(process.env.SECONDS_WORLD ?? 49) },
  )
  const args = process.argv.slice(2).map(Number)
  for (const s of args.length
    ? args
    : [
        29018, 29132, 30273, 30407, 30667, 30962, 31154, 31393, 31511, 31752, 32012, 32341, 32983, 2800,
        3667, 4015, 4510,
      ]) {
    const pixels = await page.evaluate((s) => window.shot(s), s)
    if (errors.length) throw Error(errors.join('\n'))
    await writeFile(
      join(out, [orbit ? 'orbit' + orbit.yaw : camera, light, s].join('-') + '.png'),
      Buffer.from(pixels, 'base64'),
    )
  }
  await page.evaluate(() => window.release())
} finally {
  await browser.close()
}
