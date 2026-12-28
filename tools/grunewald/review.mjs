import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const cache = join(homedir(), '.cache/strom-review')
const output = join(cache, 'grunewald', process.env.RUN || 'review')
await mkdir(output, { recursive: true })
const route = JSON.parse(
  await readFile(process.env.GRUNEWALD_ROUTE || join(cache, 'berlin-data/course.json'), 'utf8'),
)
const modulePath = process.env.TERRAIN_DIR
const towerPath = process.env.KARLSBERG_DIR
const built = await build({
  configFile: false,
  logLevel: 'error',
  resolve: { dedupe: ['three'] },
  plugins: [
    {
      name: 'forest-preview-ground',
      resolveId(id) {
        if (id === 'preview-ground') return modulePath ? resolve(modulePath, 'index.ts') : '\0plain'
        if (id === 'preview-tower') return towerPath ? resolve(towerPath, 'index.ts') : '\0empty'
      },
      load(id) {
        if (id === '\0plain') return 'export const createHavelTerrain = null'
        if (id === '\0empty') return 'export const createKarlsberg = null, exclusions = []'
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'tools/grunewald/review.ts', name: 'forest', formats: ['iife'] },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
      errors.push(msg.text())
    if (msg.type() === 'log') console.log(msg.text())
  })
  await page.route('**/*', (r) => {
    const url = new URL(r.request().url()).pathname
    if (
      modulePath &&
      /^\/havel-terrain\/(grunewald-v1\.bin|sommer-v1\.webp)$/.test(url) &&
      !process.env.BASE
    ) {
      return r.fulfill({ path: join(homedir(), '.cache/strom-assets', url) })
    }
    return r.fulfill(
      url === '/'
        ? { contentType: 'text/html', body: '<!doctype html><title>Grunewald</title>' }
        : { status: 404, body: '' },
    )
  })
  await page.goto('http://grunewald.local/')
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }))
  await page.addScriptTag({ content: [built].flat()[0].output[0].code })
  const stats = await page.evaluate((opts) => forest.init(opts), {
    width: Number(process.env.WIDTH || 1024),
    route,
    aa: process.env.AA !== '0',
  })
  console.log(stats)
  for (const name of process.argv.length > 2
    ? process.argv.slice(2)
    : ['1380', '3680', '7450', '10730', '12500', '13950', '17820']) {
    const { png, ...counts } = await page.evaluate((view) => forest.shot(view), name)
    if (errors.length) throw Error(errors.join('\n'))
    console.log(name, counts)
    await writeFile(join(output, name + '.png'), Buffer.from(png.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
