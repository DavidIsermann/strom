import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const folder = join(homedir(), '.cache/strom-review/revetments')
const cache = process.env.FERNRELIEF_CACHE || join(homedir(), '.cache/strom-assets/fernrelief')
await mkdir(folder, { recursive: true })
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    target: 'es2022',
    minify: false,
    rolldownOptions: {
      input: 'tools/revetments/scene.ts',
      preserveEntrySignatures: 'strict',
      output: { entryFileNames: 'view.js' },
    },
  },
})
const assets = new Map(
  [built].flat()[0].output.map((item) => ['/' + item.fileName, item.code ?? item.source]),
)
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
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
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url()).pathname
    if (url === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Ufer</title>' })
    if (assets.has(url))
      return route.fulfill({ contentType: 'application/javascript', body: assets.get(url) })
    if (/^\/fernrelief\/[\w.-]+$/.test(url)) return route.fulfill({ path: join(cache, url.slice(12)) })
    // Allow createSky to fall back to its analytic sky.
    return route.fulfill({ status: 404 })
  })
  await page.goto('http://revetments.test/')
  await page.evaluate(async () => {
    window.view = await import('/view.js')
  })
  const names = process.argv.slice(2)
  for (const name of names.length
    ? names
    : [
        '24355',
        'bank',
        '-24435',
        'bockum',
        'head',
        'wittlaer',
        'strand',
        'muendelheim',
        'langst',
        'messe',
        'ferry',
      ]) {
    const png = await page.evaluate(
      (opts) => window.view.render(...opts),
      [name, Number(process.env.WIDTH || 1152), Number(process.env.TIME || 12)],
    )
    if (errors.length) throw new Error(errors.join('\n'))
    await writeFile(join(folder, name + '.png'), Buffer.from(png.split(',')[1], 'base64'))
    console.log(name)
  }
  await page.evaluate(() => window.view.dispose())
} finally {
  await browser.close()
}
