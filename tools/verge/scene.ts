import * as T from 'three'
import { createLongTerrain } from '../../src/fernrelief'
import * as geo from '../../src/long-course'
import { createNorthTrees } from '../../src/nordgruen'
import { groundSampler, loadField } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { createSky } from '../../src/world/sky'
import { offset, Path } from '../../src/world/path'
import { createVerge } from '../../src/verge'
import { scatter, stride, strips } from '../../src/verge/meadow'

const path = new Path(geo.route)

function measure(verge: ReturnType<typeof createVerge>, route: readonly { x: number; z: number }[]) {
  const peak = verge.root.children.map(() => 0),
    times: number[] = []
  let tris = 0
  for (const { x, z } of route) {
    const start = performance.now()
    verge.update(x, z, 1)
    times.push(performance.now() - start)
    let total = 0
    for (const [i, m] of verge.root.children.entries()) {
      const g = (m as T.Mesh<T.InstancedBufferGeometry>).geometry
      peak[i] = Math.max(peak[i], g.instanceCount)
      if (g.instanceCount >= g.getAttribute('origin').count) throw new Error('Instance budget exceeded')
      total += (g.index!.count / 3) * g.instanceCount
    }
    tris = Math.max(total, tris)
  }
  times.sort((a, b) => a - b)
  return {
    samples: times.length,
    mean: times.reduce((a, b) => a + b) / times.length,
    p95: times[Math.floor(times.length * 0.95)],
    peak,
    tris,
  }
}

// Read the actual uploaded colour values. The city terrain interpolates
// coverage, unlike the long circuit's discrete land classes.
export async function auditCity(id: 'city' | 'north', checkBudget: boolean) {
  const grid = id === 'north' ? north : rhine
  const { heights, rgba } = await loadField(grid)
  const ground = groundSampler(heights, grid)
  const { geography } = circuits[id]
  const { textureWidth: width, texel, X, Z } = grid
  let minimum = 1,
    roots = 0
  const cover = (i: number) => rgba[4 * i] / 255
  for (const strip of strips(geography)) {
    const plants = scatter(geography.route, strip, ground, [])
    for (let i = 0; i < plants.length; i += stride) {
      const x = (plants[i] - X + 0.5) / texel - 0.5
      const z = (plants[i + 2] - Z + 0.5) / texel - 0.5
      const u = x - Math.floor(x),
        v = z - Math.floor(z)
      const p = Math.floor(z) * width + Math.floor(x)
      const grass =
        ((1 - u) * cover(p) + u * cover(p + 1)) * (1 - v) +
        ((1 - u) * cover(p + width) + u * cover(p + width + 1)) * v
      minimum = Math.min(minimum, grass)
      roots++
    }
  }
  if (!checkBudget) return { id, roots, minimum }
  const verge = createVerge(geography, ground, [])
  try {
    return { id, roots, minimum, ...measure(verge, geography.route) }
  } finally {
    verge.dispose()
  }
}

function road() {
  const vertices: number[] = [],
    indices: number[] = []
  function add(line: Path, half: number) {
    for (const [i, d] of line.distances.entries()) {
      const first = vertices.length / 3
      for (const s of [-half, half]) {
        const p = offset(line.at(d, 4), s)
        vertices.push(p.x, p.y, p.z, p.x, p.y - 0.42, p.z)
      }
      if (!i || (line === path && geo.shared.some((r) => d > r.from && d <= r.to))) continue
      for (const [a, b] of [
        [0, 2],
        [0, 1],
        [2, 3],
      ]) {
        const v = first + a,
          w = first + b
        indices.push(v - 4, v, w, w, w - 4, v - 4)
      }
    }
  }
  add(path, 1.65)
  add(new Path(geo.sharedAxis, false), 2.7)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ color: 0x858580, side: T.DoubleSide }))
  mesh.receiveShadow = true
  return mesh
}

export async function setup(trees: boolean, msaa: boolean) {
  const renderer = new T.WebGLRenderer({ antialias: msaa, preserveDrawingBuffer: true })
  renderer.setSize(1440, 900)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const sky = createSky(scene, renderer, 'day')
  const terrain = await createLongTerrain(geo)
  const grove = trees && (await createNorthTrees(geo, terrain.ground, []))
  const lane = road()
  const verge = createVerge(geo, terrain.ground, [])
  scene.add(terrain.root, lane, verge.root)
  if (grove) scene.add(grove.root)
  const camera = new T.PerspectiveCamera(60, 1.6, 0.12, 4250)
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  console.log(
    gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    'samples',
    gl.getParameter(gl.SAMPLES),
  )

  function place(s: number, close = 0, dusk = false) {
    const p = path.at(s)
    sky.change(dusk ? 'sunset' : 'day')
    sky.update(p.x, p.y, p.z)
    const eye = offset(p, close * 1.1, close ? 0.71 : 1.6)
    const at = offset(path.at(s + (close ? 2.45 : 16)), close * 3.1, close ? 0.12 : 1)
    camera.position.copy(eye)
    camera.lookAt(at.x, at.y, at.z)
    terrain.update(p.x, p.z, 0)
    if (grove) grove.update(p.x, p.z, 0)
    verge.update(p.x, p.z, 0)
  }
  function draw(time: number) {
    terrain.update(camera.position.x, camera.position.z, 1)
    terrain.update(camera.position.x, camera.position.z, 2)
    verge.root.visible = true
    verge.update(camera.position.x, camera.position.z, time)
    renderer.render(scene, camera)
    const png = renderer.domElement.toDataURL().split(',')[1]
    if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
    return { png, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
  }
  // Render the same pose several times, with the terrain pages settled.
  function pixels() {
    const snapshot = (visible: boolean, seconds: number) => {
      verge.root.visible = visible
      verge.update(camera.position.x, camera.position.z, seconds)
      renderer.render(scene, camera)
      const buffer = new Uint8Array(1440 * 900 * 4)
      gl.readPixels(0, 0, 1440, 900, gl.RGBA, gl.UNSIGNED_BYTE, buffer)
      return new Uint32Array(buffer.buffer)
    }
    const empty = snapshot(false, 1)
    const base = snapshot(true, 1)
    const repeat = snapshot(true, 1)
    // Keep the actual camera, wind, and LOD uniform identical. Rebuild the
    // instance buffers just short of the next 1.5 m streaming threshold.
    const { x, z } = camera.position
    verge.update(x + 4, z, 1)
    verge.update(x + 1.49, z, 1)
    const shifted = snapshot(true, 1)
    const breeze = snapshot(true, 1.65)
    const stats = { grass: 0, flicker: 0, streaming: 0, motion: 0, road: 0, alpha: 0 }
    for (let i = 0; i < base.length; i++) {
      if (base[i] !== empty[i]) {
        stats.grass++
        if (i < 360 * 1440 && Math.abs((i % 1440) - 720) < 74) stats.road++
        if (base[i] >>> 24 !== 255) stats.alpha++
      }
      if (base[i] !== repeat[i]) stats.flicker++
      if (base[i] !== shifted[i]) stats.streaming++
      if (base[i] !== breeze[i]) stats.motion++
    }
    return stats
  }
  // Isolate LOD changes from wind, camera motion and streamed terrain.
  // Traverse several 1.5 m updates at 9 m/s and 60 simulated steps/s.
  function approach(s: number) {
    const w = 720,
      h = 450
    const a = new Uint8Array(w * h * 4),
      b = a.slice()
    renderer.setSize(w, h)
    const changes: number[] = []
    for (let i = 0; i <= 36; i++) {
      const p = path.position(s - 5.4 + i * 0.15)
      verge.update(p.x, p.z, 1)
      renderer.render(scene, camera)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, i % 2 ? a : b)
      if (!i) continue
      let sum = 0
      for (let j = 0; j < a.length; j++) sum += Math.abs(a[j] - b[j])
      changes.push(sum / (w * h * 3))
    }
    renderer.setSize(1440, 900)
    return { peak: Math.max(...changes), mean: changes.reduce((x, y) => x + y) / changes.length }
  }
  // Visit every generated root, deduplicate ground texels and check against
  // the actual WebP alpha pages. Read one page at a time.
  async function audit() {
    const pages = new Map<string, Set<number>>()
    let roots = 0,
      texels = 0,
      invalid = 0
    for (const strip of strips(geo)) {
      const plants = scatter(geo.route, strip, terrain.ground, [])
      for (let i = 0; i < plants.length; i += stride) {
        roots++
        const x = Math.round(plants[i]) + 10240
        const z = Math.round(plants[i + 2]) + 16384
        const name = Math.floor(x / 1024) + '-' + Math.floor(z / 1024)
        if (!pages.has(name)) pages.set(name, new Set())
        pages.get(name)!.add((z % 1024) * 1024 + (x % 1024))
      }
    }
    const canvas = new OffscreenCanvas(1024, 1024)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    for (const [name, local] of pages) {
      const response = await fetch('/fernrelief/' + name + '.webp')
      const map = await createImageBitmap(await response.blob())
      ctx.clearRect(0, 0, 1024, 1024)
      ctx.drawImage(map, -16, -16)
      map.close()
      const { data } = ctx.getImageData(0, 0, 1024, 1024)
      for (const p of local) if (data[p * 4 + 3] !== 112) invalid++
      texels += local.size
    }
    return { roots, texels, pages: pages.size, invalid }
  }
  function dispose() {
    verge.dispose()
    terrain.dispose()
    if (grove) grove.dispose()
    sky.dispose()
    lane.geometry.dispose()
    lane.material.dispose()
    renderer.dispose()
  }
  Object.assign(window, {
    place,
    draw,
    measure: () => measure(verge, geo.route),
    dispose,
    pixels,
    audit,
    approach,
  })
}
