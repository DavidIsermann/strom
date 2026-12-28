import { execFileSync } from 'node:child_process'
import { chromium } from '@playwright/test'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const out = join(homedir(), '.cache/strom-review/baumlicht', process.argv[2] || 'after')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  plugins: process.env.BASELINE
    ? [
        {
          name: 'original-trees',
          enforce: 'pre',
          load(id) {
            if (!/\/src\/trees\/(forms|geometry|atlas|material|index)\.ts$/.test(id)) return
            return execFileSync('git', ['show', '63a1b92:' + id.slice(id.lastIndexOf('src/trees/'))], {
              encoding: 'utf8',
            })
          },
        },
      ]
    : [],
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: {
      entry: process.env.ROUTE ? 'src/trees/review-route.ts' : 'src/trees/review.ts',
      name: 'probe',
      formats: ['iife'],
    },
  },
})
const browser = await chromium.launch({
  channel: 'chrome',
  chromiumSandbox: true,
  headless: true,
  args:
    process.platform === 'linux' ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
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
  // Keep the procedural sky identical on machines with and without the HDR cache.
  await page.route('**/*', (route) =>
    route.fulfill(
      new URL(route.request().url()).pathname === '/'
        ? { contentType: 'text/html', body: '<!doctype html><title>Platanen</title>' }
        : { status: 404, body: '' },
    ),
  )
  await page.goto('http://baumlicht.local/')
  await page.addScriptTag({ content: [built].flat()[0].output[0].code })
  const results = {}
  results.init = await page.evaluate((w) => probe.init(w), Number(process.env.WIDTH || 1600))
  if (!process.env.ROUTE) {
    if (process.env.BENCH) results.bench = await page.evaluate(() => probe.bench())
    results.wind = await page.evaluate(() => probe.wind())
  }
  console.log(results)
  const views = process.argv.slice(3)
  const defaults = process.env.ROUTE
    ? ['842', '4760', '7550']
    : ['4m', '25m', '80m', 'avenue', 'crown', 'horizon', 'north', 'reverse', '80m-detail']
  for (const name of views.length ? views : defaults) {
    for (const mode of ['day', 'sunset']) {
      const key = mode + '-' + name
      const { png, ...stats } = await page.evaluate(
        ([mode, name]) => probe.shot(mode, name),
        [mode, name],
      )
      if (errors.length) throw new Error(errors.join('\n'))
      await writeFile(join(out, key + '.png'), Buffer.from(png.split(',')[1], 'base64'))
      console.log(key, stats)
      results[key] = stats
    }
  }
  await writeFile(join(out, 'stats.json'), JSON.stringify(results, null, 2))
} finally {
  await browser.close()
}
