import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const out = resolve(process.env.HOME, '.cache/tonhalle', process.env.OUT ?? 'ride')
mkdirSync(out, { recursive: true })
const frames = process.argv.slice(2)
if (
  !frames.length ||
  frames.some((label) => !/^\d+(?:-(?:cockpit|chase|wide|side)(?:-(?:day|sunset))?)?$/.test(label))
) {
  throw Error('Provide positions, e.g. 1145 690-chase 490-side')
}
const base = !!process.env.BASE
const route = process.env.ROUTE ?? 'city'
if (route !== 'city' && route !== 'north') throw Error('Use ROUTE=city or ROUTE=north')
const bundle = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'tonhalle-ride',
      transform(src, id) {
        if (id.endsWith('/world/renderer.ts')) return src + '\nexport { circuits }'
        if (!id.endsWith('/world/urban.ts')) return
        src = src.replace(
          'return stages',
          'globalThis.rideStages = stages.map(s => s.root.name); return stages',
        )
        if (base || src.includes('createTonhallenufer(')) return src
        const people = 'stages.push(createPeople(quay.people, faces))'
        if (!src.includes(people)) throw Error('Check urban.ts integration')
        return (
          'import {createTonhallenufer} from "../tonhalle";\n' +
          src.replace(
            people,
            `
            const site = createTonhallenufer(course, ground.ground)
            stages.push(site)
            stages.push(createPeople([...quay.people, ...site.people], faces))
          `,
          )
        )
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
const browser = await launchReview({
  channel: 'chrome',
  chromiumSandbox: true,
  args: ['--enable-unsafe-swiftshader'],
})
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
  const stages = await page.evaluate(async (route) => {
    window.shot = 0
    window.options = { route, light: 'day', quality: 'high', camera: 'cockpit', rider: game.stock }
    window.canvas = document.querySelector('canvas')
    window.world = await game.createWorld(canvas, options)
    return window.rideStages
  }, route)
  console.log(route, stages[0])
  if (!base && stages.filter((name) => name === 'Tonhallenufer · Ehrenhof').length !== 1)
    throw Error('Expected exactly one Tonhallenufer stage')
  if (
    process.env.FALLBACK
      ? !stages.includes('Rheinauen · Basismodell')
      : process.env.STROM_ASSETS && !stages.includes('Rhein · DGM1')
  )
    throw Error('Unexpected terrain. Check STROM_ASSETS or set FALLBACK=1')
  await page.waitForLoadState('networkidle')
  for (const frame of frames) {
    const [s, camera = 'cockpit', light = 'day'] = frame.split('-')
    const [data, stats] = await page.evaluate(
      ([s, camera, light]) => {
        world.setOptions({ ...options, camera, light })
        world.draw(++window.shot * 1000, {
          distanceM: game.circuits[options.route].length - Number(s),
          worldSeconds: 19,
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
