import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const out = resolve(process.env.HOME, '.cache/am-strom', process.env.OUT ?? 'ride')
mkdirSync(out, { recursive: true })
const frames = process.argv.slice(2)
if (
  !frames.length ||
  frames.some((label) => !/^\d+(?:-(?:cockpit|chase|wide|side)(?:-(?:day|sunset))?)?$/.test(label))
) {
  throw Error('Provide positions, e.g. 1601 1626-side 2011-chase-sunset')
}
const base = !!process.env.BASE
const route = process.env.ROUTE ?? 'city'
const bundle = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'am-strom-ride',
      transform(src, id) {
        if (base || !id.endsWith('/world/urban.ts')) return
        // Preview the combined crowd until urban has adopted the new stage property.
        const stage = 'stages.push(createAmStrom(course, ground.ground))'
        const crowd = 'createPeople(quay.people, faces)'
        if (!src.includes(stage) || !src.includes(crowd)) {
          if (src.includes('createAmStrom(') && src.includes('createPeople(') && !src.includes(crowd))
            return
          throw Error('Check urban.ts integration')
        }
        return src
          .replace(
            stage,
            'const amStrom = createAmStrom(course, ground.ground)\n    stages.push(amStrom)',
          )
          .replace(crowd, 'createPeople([...quay.people, ...amStrom.people], faces)')
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'src/world/renderer.ts', name: 'game', formats: ['iife'] },
  },
})
const browser = await launchReview({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const width = Number(process.env.WIDTH ?? 880)
  const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
  const root = resolve(process.env.STROM_ASSETS ?? 'public')
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('404')) console.error(msg.text())
  })
  page.on('pageerror', (err) => console.error(err))
  await page.route('**/*', async (r) => {
    const url = new URL(r.request().url())
    const path = resolve(root, '.' + url.pathname)
    if (url.pathname === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!DOCTYPE html><meta charset="utf-8"><body style="margin:0"><canvas style="width:100vw;height:100vh"></canvas><script src="/game.js"></script>',
      })
    if (url.pathname === '/game.js')
      return r.fulfill({ contentType: 'application/javascript', body: bundle[0].output[0].code })
    if (!process.env.FALLBACK && path.startsWith(root + sep) && existsSync(path))
      return r.fulfill({ path })
    return r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://ride.local/')
  await page.evaluate(async (route) => {
    window.options = { route, light: 'day', quality: 'high', camera: 'cockpit', rider: game.stock }
    window.canvas = document.querySelector('canvas')
    window.world = await game.createWorld(canvas, options)
  }, route)
  await page.waitForLoadState('networkidle')
  for (const frame of frames) {
    const [s, camera = 'cockpit', light = 'day'] = frame.split('-')
    const [data, stats] = await page.evaluate(
      ([s, camera, light]) => {
        world.setOptions({ ...options, camera, light })
        world.draw(performance.now(), {
          distanceM: +s,
          speedMps: 7,
          cadenceRpm: 90,
          effort: 0.35,
          moving: true,
        })
        return [canvas.toDataURL('image/jpeg', 0.955), world.stats]
      },
      [s, camera, light],
    )
    writeFileSync(resolve(out, frame + '.jpg'), Buffer.from(data.split(',')[1], 'base64'))
    console.log(frame, stats.calls, stats.triangles)
  }
  await page.evaluate(() => world.dispose())
} finally {
  await browser.close()
}
