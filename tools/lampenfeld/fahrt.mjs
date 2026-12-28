// Private build only. Capture real chase-camera frames and the contribution of
// the lamp grid before material, fog, shadows, tone mapping and compression.
import { readFile, mkdir, writeFile, open } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { renderStudio } from '../rides/render-studio.mjs'
import { viewport } from '../welcome/routes.mjs'

const [, , source, dir] = process.argv
const ride = JSON.parse(await readFile(source, 'utf8'))
if (
  ride.metres.length !== 1440 ||
  ride.elapsed.length !== 1440 ||
  ride.course !== 'north' ||
  ride.view !== 'chase' ||
  ride.fps !== 60 ||
  ride.aspect !== 16 / 9
)
  throw Error('Erwartet orte.json der Löricker Fahrt, 1440 Bilder, 60 fps, 16:9, chase')
await mkdir(dir)

function change(code, before, after) {
  if (code.split(before).length !== 2) throw Error('Prüfstelle nicht eindeutig: ' + before)
  return code.replace(before, () => after)
}

// Repeat only rendering, never physics, camera tracking, clock or scene update.
// Even without the pools the bike beam, bulbs and the rider's kit stay on.
const plugin = {
  name: 'lampenfahrt',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('/tools/welcome/drive.mjs')) {
      code = change(code, 'import { fps, viewport }', 'const fps = 60; import { viewport }')
      code = change(code, "'home',", "'ride',")
      code = change(
        code,
        "await window.saveFrame(canvas.toDataURL('image/jpeg', 0.98).split(',')[1])",
        'await window.saveFrame(record(i,canvas))',
      )
      return "import {record} from '../lampenfeld/messung.mjs'\n" + code
    }
    if (id.endsWith('/src/world/renderer.ts'))
      return change(
        code,
        'camera.lookAt(tracking.aim)',
        `camera.lookAt(tracking.aim)
        window.pose = {s, clock:motion.worldSeconds, eye:camera.position.toArray(), aim:tracking.aim.toArray(),
          fov:camera.fov, rider:[p.x,p.y,p.z,p.dx,p.dz], exposure:renderer.toneMappingExposure}`,
      )
    if (id.endsWith('/src/world/film/index.ts'))
      return change(
        code,
        'quad.material = output',
        `window.hdr = {main,ao,scene,camera,renderer,redraw:()=>draw(scene,camera,quality,evening,portrait)}
        quad.material = output`,
      )
    if (!id.endsWith('/src/world/lamplight.ts')) return
    code = change(
      code,
      'uniform highp sampler2D lampCells;',
      `
      uniform float qaMode, qaTag;
      float qaWarm = 0.;
      float qaBeam = 0.;
      uniform highp sampler2D lampCells;`,
    )
    code = change(
      code,
      'return pool*vec3',
      `
      qaWarm = warm;
      qaBeam = pool;
      if(qaMode==1.) warm=0.;
      return pool*vec3`,
    )
    code = change(
      code,
      'const attached =',
      `
      const qaMode = {value:0}
      window.probes = {qaMode,lampCells,lampList,lampGrid,lampFront,lampTangent}
      const attached =`,
    )
    code = change(code, 'Object.assign(program.uniforms, {', `Object.assign(program.uniforms, {qaMode,`)
    return change(
      code,
      'previous.call(this, program, renderer)',
      `
      previous.call(this, program, renderer)
      if (!rider && !figure) {
        // For the two controls keep the lamps enabled. Remove only material
        // highlights or directional shadow attenuation on the receiving surface.
        program.fragmentShader = program.fragmentShader
          .replace('#include <opaque_fragment>', 'if(qaMode==3.) outgoingLight -= reflectedLight.directSpecular + reflectedLight.indirectSpecular;\\n#include <opaque_fragment>')
          .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin
            .replaceAll('directLight.visible && receiveShadow','directLight.visible && receiveShadow && qaMode!=4.'))
        const ground = ['Unteres Rheinwerft', 'Radweg', 'Promenade'].includes(node.name)
        const stone = ['Hochwassermauer', 'Kaikante'].includes(node.name)
        program.uniforms.qaTag = {value: ground ? -4 : stone ? -8 : -12}
        program.fragmentShader = program.fragmentShader.replace('#include <dithering_fragment>', \`
          #include <dithering_fragment>
          if (qaMode==2.) {
            float sun = 1.;
            #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
              if(receiveShadow) sun = getShadow(directionalShadowMap[0], directionalLightShadow.shadowMapSize,
                directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias,
                directionalLightShadow.shadowRadius, vDirectionalShadowCoord[0]);
            #endif
            gl_FragColor = vec4(qaWarm, sun, qaTag, reflectedLight.directSpecular.b + reflectedLight.indirectSpecular.b);
          }\`)
      }`,
    )
  },
}

const studio = await renderStudio('tools/welcome/drive.mjs', { plugins: [plugin] })
try {
  const { page, errors, missing } = await studio.open(viewport, 1, 'dusk')
  const samples = await open(join(dir, 'werte.f32.gz'), 'wx')
  const frames = []
  try {
    await page.exposeFunction('saveFrame', async ({ pose, data, pictures, points }) => {
      if (
        Math.abs(pose.s - ride.metres[frames.length]) > 1e-5 ||
        Math.abs(pose.clock - ride.elapsed[frames.length]) > 1e-5
      )
        throw Error('Fahrt weicht ab')
      if (points) await writeFile(join(dir, 'punkte.json'), JSON.stringify(points))
      for (const [mode, png] of Object.entries(pictures))
        await writeFile(join(dir, frames.length + '-' + mode + '.png'), Buffer.from(png, 'base64'))
      await samples.writeFile(gzipSync(Buffer.from(data, 'base64'), { level: 1 }))
      frames.push(pose)
      if (frames.length % 120 === 1) console.log(frames.length, pose.s)
    })
    await page.goto('http://localhost/')
    const shot = {
      route: 'north',
      light: 'dusk',
      athlete: 'man',
      kit: 'rhein',
      from: 593,
      clock: 210,
      watts: 190,
      frames: ride.metres.length,
    }
    await page.evaluate(
      async ({ url, shot, patches }) => {
        window.patches = patches
        await (await import(url)).shoot(shot)
      },
      { url: studio.url, shot, patches: ride.patches },
    )
    if (errors.length || missing.length || frames.length !== shot.frames)
      throw Error(JSON.stringify({ errors, missing, frames: frames.length }))
    await writeFile(join(dir, 'kamera.json'), JSON.stringify(frames))
  } finally {
    await samples.close()
  }
} finally {
  await studio.browser.close()
}
