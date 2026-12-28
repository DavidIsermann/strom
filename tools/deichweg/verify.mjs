import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const out = join(homedir(), '.cache/strom-review/deichweg')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'tools/deichweg/scene.ts', name: 'probe', formats: ['iife'] },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  chromiumSandbox: true,
  headless: true,
  args: process.env.CPU
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : process.platform === 'linux'
      ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist']
      : [],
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
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Deichweg</title>' })
    if (/^\/fernrelief\/[\w.-]+$/.test(path)) {
      return route.fulfill({ path: join(homedir(), '.cache/strom-assets', path) })
    }
    await route.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://deichweg.local/')
  await page.addScriptTag({ content: [built].flat()[0].output[0].code })
  const draw = await page.evaluateHandle((width) => probe.init(width), Number(process.env.WIDTH || 1280))
  const stations = process.argv.slice(2).map(Number)
  for (const s of stations.length
    ? stations
    : [
        0, 1096, 4616, 4640, 4659, 5560, 16760, 16785, 18300, 18900, 19605, 25610, 27807, 28560, 31407,
        36072, 36882,
      ]) {
    const data = await page.evaluate(
      ([draw, s, h, pitch]) => draw(s, h, pitch),
      [draw, s, Number(process.env.HEIGHT || 1.88), Number(process.env.PITCH || 6)],
    )
    if (errors.length) throw new Error(errors.join('\n'))
    const file = join(out, s + '.png')
    await writeFile(file, Buffer.from(data, 'base64'))
    console.log(file)
  }
} finally {
  await browser.close()
}
