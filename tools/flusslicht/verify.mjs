import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const out = join(homedir(), '.cache/strom-review/flusslicht', process.env.CPU ? 'cpu' : '')
await mkdir(out, { recursive: true })
const built = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'tools/flusslicht/scene.ts', name: 'probe', formats: ['iife'] },
  },
})
const code = [built].flat()[0].output[0].code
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
  // No server or network. Optional local assets use the same path as in the app.
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Rhein</title>' })
    if (/^\/(quay|terrain|materials)\/[\w.-]+$/.test(path)) {
      try {
        return await route.fulfill({ path: join(homedir(), '.cache/strom-assets', path) })
      } catch {}
    }
    await route.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://flusslicht.local/')
  await page.addScriptTag({ content: code })
  await page.waitForLoadState('networkidle')
  await page.evaluate((w) => probe.init(w), Number(process.env.WIDTH || 1152))
  const views = process.argv.slice(2)
  for (const name of views.length
    ? views
    : [
        'ride',
        'quay',
        'close',
        'west',
        'high',
        'sunset',
        'glow',
        'light',
        'north',
        'extension',
        'motion',
      ]) {
    if (name === 'clip') {
      const folder = join(out, 'clip')
      await mkdir(folder, { recursive: true })
      for (let i = 0; i < 90; i++) {
        const { png } = await page.evaluate((index) => probe.draw('pass', 2 * index, 3), i)
        await writeFile(
          join(folder, String(i).padStart(3, '0') + '.png'),
          Buffer.from(png.split(',')[1], 'base64'),
        )
      }
      console.log('90 frames at 30 Hz in ' + folder)
      continue
    }
    if (name === 'motion') {
      await page.evaluate(() => probe.motion())
      continue
    }
    const { png, ...stats } = await page.evaluate(
      ([view, rate]) => probe.draw(view, 0, rate),
      [name, Number(process.env.RATE || 3)],
    )
    console.log(name, stats)
    await writeFile(join(out, name + '.png'), Buffer.from(png.split(',')[1], 'base64'))
    if (errors.length) break
  }
  await page.evaluate(() => probe.dispose())
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser.close()
}
