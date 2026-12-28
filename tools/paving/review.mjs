import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const output = join(homedir(), '.cache/strom-review/phalt', process.env.RUN || 'review')
const assets = join(homedir(), '.cache/strom-assets')
await mkdir(output, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'tools/paving/scene.ts', name: 'probe', formats: ['iife'] },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  chromiumSandbox: true,
  headless: true,
  args:
    process.platform === 'linux' ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
})

try {
  const width = Number(process.env.WIDTH || 1440)
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
      errors.push(msg.text())
    if (msg.type() === 'log') console.log(msg.text())
  })
  const loaded = new Set()
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Rheinwerft</title><canvas style="width:100vw;height:100vh"></canvas>',
      })
    if (/^\/(materials|terrain|twin|quay|city|paving)\/[\w.-]+$/.test(path)) {
      const file = path.startsWith('/materials/') ? join('public', path) : join(assets, path)
      if (existsSync(file) && !(process.env.FALLBACK && path.startsWith('/quay/'))) {
        loaded.add(path)
        return route.fulfill({ path: file })
      }
    }
    await route.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://rheinwerft.local/')
  await page.addScriptTag({ content: [built].flat()[0].output[0].code })
  const camera = process.env.CAMERA || 'cockpit'
  const view = await page.evaluateHandle(
    (camera) => probe.init(document.querySelector('canvas'), camera),
    camera,
  )
  const stations = process.argv.slice(2).map(Number)
  for (const light of process.env.LIGHT ? [process.env.LIGHT] : ['day', 'sunset']) {
    await view.evaluate((v, light) => v.change(light), light)
    for (const distanceM of stations.length ? stations : [0, 25, 59, 146]) {
      const data = await view.evaluate((v, s) => v.picture(s), distanceM)
      if (errors.length) throw new Error(errors.join('\n'))
      await writeFile(join(output, light + '-' + distanceM + '.png'), Buffer.from(data, 'base64'))
    }
    if (camera === 'cockpit') await view.evaluate((v) => v.stability())
  }
  console.log('Loaded', [...loaded].sort())
  await view.evaluate((v) => v.dispose())
} finally {
  await browser.close()
}
