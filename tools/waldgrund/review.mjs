import { launchReview } from '../rides/review.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'

const base = !!process.env.BASE
const eco = !!process.env.ECO
const light = process.env.LIGHT || 'day'
const output =
  process.env.OUT || join(homedir(), '.cache/strom-review/waldgrund', base ? 'base' : 'dgm', light)
const assets = process.env.STROM_ASSETS || join(homedir(), '.cache/strom-assets')
const masks = [],
  feet = []
for (const path of process.argv.slice(2).filter((x) => x.endsWith('.json'))) {
  const values = JSON.parse(await readFile(path, 'utf8'))
  const target = path.endsWith('-ground.json') ? feet : masks
  for (const { x, z, radius = 0.45 } of values) target.push({ x, z, radius })
}
await mkdir(output, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'tools/waldgrund/scene.mjs', name: 'waldgrund', formats: ['iife'] },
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
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text())
    if (m.type() === 'log') console.log(m.text())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url()).pathname
    if (url === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Waldgrund</title>' })
    if (
      (!base && /^\/havel-terrain\/(grunewald-v1\.bin|sommer-v1\.webp)$/.test(url)) ||
      /^\/materials\/(sky|sunset)\.hdr$/.test(url)
    )
      return route.fulfill({ path: join(assets, url) })
    return route.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://waldgrund.local/')
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }))
  await page.addScriptTag({ content: [built].flat()[0].output.find((c) => c.type === 'chunk').code })
  await page.evaluate(
    async (opts) => {
      window.stage = await waldgrund.inspect(opts)
    },
    { base, eco, light, masks, feet },
  )
  const names = process.argv.slice(2).filter((x) => !x.endsWith('.json'))
  const views =
    names.length > 0 ? names : ['882', '11184', '2689_34', '10730_48_-13', '9795_-32_0_82', '15227_45']
  for (const key of views) {
    if (!/^[\w.\-]+$/.test(key)) throw Error(key)
    const image = await page.evaluate((key) => stage.render(key), key)
    if (errors.length) throw Error(errors.join('\n'))
    await writeFile(join(output, key + '.png'), Buffer.from(image.split(',')[1], 'base64'))
  }
  await page.evaluate(() => stage.end())
} finally {
  await browser.close()
}
