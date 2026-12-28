// Offline WebGL inspection. Bundle in RAM and fulfil Chrome requests from local files.
import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const cache = join(homedir(), '.cache')
const berlin = process.env.BERLIN_DATA ?? join(cache, 'strom-review/berlin-data')
const output = join(cache, 'strom-review/havelwind')
const assets = process.env.STROM_ASSETS ?? join(cache, 'strom-assets')
const views = process.argv.slice(2)
const forest = process.env.HAVEL_FOREST
const terrain = process.env.HAVEL_TERRAIN
const result = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  resolve: {
    dedupe: ['three'],
    alias: {
      'terrain-stage': terrain ? resolve(terrain) : 'empty-stage',
      'forest-stage': forest ? resolve(forest) : 'empty-stage',
    },
  },
  plugins: [
    {
      name: 'optional-berlin-stages',
      resolveId(id) {
        if (id === 'empty-stage') return '\0empty-stage'
      },
      load(id) {
        if (id === '\0empty-stage')
          return 'export const createHavelTerrain = () => null, createGrunewald = () => null'
      },
    },
  ],
  build: {
    target: 'es2022',
    write: false,
    rolldownOptions: { input: resolve('tools/havelwind/scene.mjs') },
  },
})
const scripts = new Map(result.output.map((m) => ['/' + m.fileName, m.code ?? m.source]))
const entry = result.output.find((m) => m.isEntry)
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  await mkdir(output, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<script type="module" src="/' + entry.fileName + '"></script>',
      })
    if (scripts.has(path))
      return route.fulfill({ contentType: 'text/javascript', body: scripts.get(path) })
    if (path === '/course.json') return route.fulfill({ path: join(berlin, 'course.json') })
    if (
      (process.env.HDR || !path.includes('materials')) &&
      /^\/(materials|havel-terrain)\/[a-z0-9.-]+$/.test(path) &&
      !process.env.FALLBACK
    ) {
      const f = await readFile(join(assets, path)).catch(() => null)
      if (f) return route.fulfill({ body: f })
    }
    return route.fulfill({ status: 200, body: '' })
  })
  await page.goto('http://havelwind.local/')
  await page.waitForFunction(() => window.renderShot || window.failed, undefined, { timeout: 60000 })
  const failed = await page.evaluate(() => window.failed)
  if (failed) throw Error(failed)
  for (const name of views.length
    ? views
    : ['salon', 'sail', 'ferry', 'club', 'club-dusk', '8349', '15300', '15410-dusk']) {
    if (!/^[a-z0-9-]+$/.test(name)) throw Error('unknown view')
    const { image, stats } = await page.evaluate((name) => window.renderShot(name), name)
    await writeFile(join(output, name + '.png'), Buffer.from(image.split(',')[1], 'base64'))
    console.log(name, stats)
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
