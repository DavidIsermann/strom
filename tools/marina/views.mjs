// Exercise the actual renderer without modifying the app or writing captures to the checkout.
import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { launchReview } from '../rides/review.mjs'
import { createServer } from 'vite'

const output = join(homedir(), '.cache/rhein-marina')
await mkdir(output, { recursive: true })
const route = process.argv[2] ?? 'city'
if (!['city', 'north', 'fallback', 'north-fallback'].includes(route)) throw Error('Unknown course')
const terrain = !route.endsWith('fallback')
const shots = process.argv.slice(3)
const cache = await realpath('public/terrain').catch(() => undefined)
const server = await createServer({
  plugins: [
    {
      name: 'marina-review',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/world/urban.ts') && !code.includes('createMarina(')) {
          return (
            'import {createMarina} from "../marina"\n' +
            code.replace('return [', 'return [createMarina(course, ground.ground),')
          )
        }
        if (id.endsWith('/src/world/renderer.ts'))
          return code.replace('    draw,', '    draw, scene, THREE,')
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: 0,
    fs: { allow: [process.cwd(), ...(cache ? [join(cache, '..')] : [])] },
  },
  logLevel: 'error',
})
await server.listen()
const browser = await launchReview({
  channel: 'chrome',
  chromiumSandbox: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      errors.push(msg.text())
      console.error(msg.text())
    }
  })
  await page.route('**/review', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><canvas style="width:100%;height:100%"></canvas></body>',
    }),
  )
  if (!terrain) await page.route('**/terrain/*.bin', (r) => r.fulfill({ status: 404 }))
  await page.goto(server.resolvedUrls.local[0] + 'review')
  const audit = await page.evaluate(
    async (route) => {
      const { createWorld, stock } = await import('/src/world/renderer.ts')
      window.options = { route, light: 'day', quality: 'high', camera: 'chase', rider: stock }
      window.world = await createWorld(document.querySelector('canvas'), window.options)
      const scene = window.world.scene
      const marina = scene.getObjectByName('Marina Düsseldorf')
      const { harbour } = await import('/src/marina/layout.ts')
      const { Box3, Triangle, Vector3, Matrix4 } = window.world.THREE
      scene.updateMatrixWorld(true)
      const boxes = harbour().flatMap((g) =>
        [...g.boats, ...g.floats].map((f) => {
          const w = (f.width ?? f.length) / 2 + 0.4,
            d = (f.depth ?? f.beam) / 2 + 0.4
          return new Box3(new Vector3(f.u - w, -0.6, f.v - d), new Vector3(f.u + w, 24, f.v + d))
        }),
      )
      const inverse = marina.matrixWorld.clone().invert()
      const tri = new Triangle(),
        bounds = new Box3()
      let checked = 0
      for (const obj of scene.children) {
        if (
          ![
            'Düsseldorf · Rheinufer',
            'Düsseldorf · Uferfassaden',
            'Düsseldorf · Landmarken',
            'Rheinrunde',
          ].includes(obj.name)
        )
          continue
        obj.traverse((mesh) => {
          if (!mesh.isMesh) return
          const local = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
          const g = mesh.geometry
          if (!g.boundingBox) g.computeBoundingBox()
          const extent = g.boundingBox.clone().applyMatrix4(local)
          if (!boxes.some((box) => box.intersectsBox(extent))) return
          const p = g.attributes.position
          const vertex = (out, i) =>
            out.fromBufferAttribute(p, g.index ? g.index.getX(i) : i).applyMatrix4(local)
          for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
            vertex(tri.a, i)
            vertex(tri.b, i + 1)
            vertex(tri.c, i + 2)
            checked++
            bounds.setFromPoints([tri.a, tri.b, tri.c])
            if (bounds.max.x < -20 || bounds.min.x > 250 || bounds.max.z < 4 || bounds.min.z > 50)
              continue
            if (boxes.some((box) => bounds.intersectsBox(box) && box.intersectsTriangle(tri)))
              throw Error('Collision: ' + obj.name + ' ' + mesh.name)
          }
        })
      }
      return { checked, meshes: marina.children.length, dgm: !!scene.getObjectByName('Rhein · DGM1') }
    },
    route.startsWith('north') ? 'north' : 'city',
  )
  console.log(audit)
  if (audit.dgm !== terrain || audit.meshes !== (terrain ? 6 : 0))
    throw Error('Unexpected terrain or marina state')
  await page.waitForLoadState('networkidle')
  for (const shot of shots) {
    const [distance, view = 'chase', light = 'day'] = shot.split('-')
    const result = await page.evaluate(
      ({ distance, view, light }) => {
        const w = window.world
        w.setOptions({ ...window.options, camera: view, light })
        w.draw(performance.now(), {
          distanceM: +distance,
          speedMps: 7,
          cadenceRpm: 80,
          effort: 0.35,
          moving: true,
          worldSeconds: 42,
        })
        const canvas = document.querySelector('canvas')
        return { image: canvas.toDataURL('image/jpeg', 0.95), stats: w.stats }
      },
      { distance, view, light },
    )
    await writeFile(
      join(output, route + '-' + shot + '.jpg'),
      Buffer.from(result.image.split(',')[1], 'base64'),
    )
    console.log(shot, result.stats)
  }
  await page.evaluate(() => window.world.dispose())
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
  await server.close()
}
