import { createHash } from 'node:crypto'
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderStudio } from '../rides/render-studio.mjs'
import { shots } from './shots.mjs'
import { formats } from '../../entdecken/frame.ts'

const draft = process.argv.includes('--draft')
const out = process.env.OUT
await mkdir(join(out, 'media'))
const adapter = {
  name: 'strom-capture',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/src/world/lamplight.ts')) {
      const hook = 'root: lit.mesh,'
      if (!code.includes(hook)) throw Error('Missing lamp data')
      return code.replace(hook, hook + ' lampRider, lampDirection,')
    }
    if (!id.endsWith('/src/world/renderer.ts')) return
    const hook = 'lamps.update(p, grade, canvas.height)'
    if (!code.includes(hook)) throw Error('Missing capture point')
    return code.replace(
      hook,
      hook + '\n    window.compose(camera,bike,scene,renderer,sky,rider,lamps,contact)',
    )
  },
}
const studio = await renderStudio('tools/entdecken/drive.mjs', { plugins: [adapter] })
const lights = {}
try {
  for (const shot of shots) {
    for (const [format, { width, height }] of Object.entries(formats)) {
      const viewport = draft ? { width: width / 2, height: height / 2 } : { width, height }
      const { page, errors, missing } = await studio.open(viewport, 1, shot.light)
      const name = shot.id + '-' + format
      try {
        await page.goto('http://localhost/')
        const { reference, plate, lighting } = await page.evaluate(
          async ({ url, shot, format, draft }) => (await import(url)).shoot(shot, format, draft),
          { url: studio.url, shot, format, draft },
        )
        if (errors.length || missing.length) throw Error([...errors, ...missing].join('\n'))
        await writeFile(join(out, name + '.jpg'), Buffer.from(reference, 'base64'))
        await writeFile(join(out, 'media', name + '.webp'), Buffer.from(plate, 'base64'))
        lights[shot.id] = lighting
        console.log(name, lighting)
      } finally {
        await page.close()
      }
    }
  }
  await writeFile(join(out, 'media', 'lights.json'), JSON.stringify(lights))
  const { page, errors, missing } = await studio.open({ width: 672, height: 1008 })
  try {
    await page.goto('http://localhost/')
    const data = await page.evaluate(async ({ url, light }) => (await import(url)).poster(light), {
      url: studio.url,
      light: lights[shots[0].id],
    })
    if (errors.length || missing.length) throw Error([...errors, ...missing].join('\n'))
    await writeFile(join(out, 'media', 'rider.webp'), Buffer.from(data, 'base64'))
  } finally {
    await page.close()
  }
} finally {
  await studio.browser.close()
}

const hashes = []
for (const name of (await readdir(join(out, 'media'))).sort()) {
  const data = await readFile(join(out, 'media', name))
  hashes.push(createHash('sha256').update(data).digest('hex') + '  ' + name)
}
await writeFile(join(out, 'media.sha256'), hashes.join('\n') + '\n')
