import {
  type DataTexture,
  type IUniform,
  MathUtils,
  type Mesh,
  type MeshLambertMaterial,
  ShaderLib,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { describe, expect, it } from 'vitest'
import { createKaiserufer } from '../../src/kaiserufer'
import { hedgeReach, materials } from '../../src/kaiserufer/material'
import { railCover, railLimit } from '../../src/kaiserufer/railing'
import { circuits, type Circuit } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { rideCamera, type CameraView } from '../../src/world/rideCamera'

const width = 1920,
  height = 1080
type Scalar = (...args: number[]) => number

/** Run the shipped GLSL. The functions in railing.ts only use scalars. */
function port(source: string, name: string): Scalar {
  const js = source
    .replace(
      /float (\w+)\(([^)]*)\)/g,
      (_, f, args) => `function ${f}(${args.replaceAll('float ', '')})`,
    )
    .replace(/\bfloat /g, 'let ')
  const library = {
    floor: Math.floor,
    min: Math.min,
    max: Math.max,
    fract: (x: number) => x - Math.floor(x),
    clamp: MathUtils.clamp,
    mix: MathUtils.lerp,
    smoothstep: (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b),
  }
  return new Function(...Object.keys(library), `${js}; return ${name}`)(...Object.values(library))
}
const cover = port(railCover, 'railCover')
const limit = port(railLimit, 'railLimit')

/** The cutout before filtering, one decision at the centre of the pixel. */
const cutout = (x: number, y: number) =>
  Math.abs(x - Math.floor(x) - 0.5) > 0.112 && y > 0.09 && Math.abs(y - 0.82) > 0.038 && y < 0.95 ? 0 : 1

/** Four samples, rounded to the nearest count. */
const msaa = (x: number, y: number, wx: number, wy: number) => Math.round(4 * cover(x, y, wx, wy)) / 4
const single = (x: number, y: number, wx: number, wy: number, px: number, py: number) =>
  cover(x, y, wx, wy) < limit(px, py, wx, wy) ? 0 : 1

function lens(course: Circuit, metres: number, view: CameraView) {
  const c = rideCamera(course, metres, view)
  const eye = new Vector3().copy(c.eye)
  const forward = new Vector3().copy(c.target).sub(eye).normalize()
  const right = forward
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize()
  const up = right.clone().cross(forward)
  const focal = height / 2 / Math.tan((c.fov * Math.PI) / 360)
  return { eye, focal, turn: (v: Vector3) => new Vector3(v.dot(right), v.dot(up), v.dot(forward)) }
}

/** Quads of one finish in the Cecilienallee tiles. */
function cards(tiles: Mesh[], kind: number, seed?: number) {
  return tiles.flatMap((mesh) => {
    const { finish, position } = mesh.geometry.attributes
    const found: { mesh: Mesh; corners: Vector3[]; seed: number }[] = []
    for (let i = 0; i < finish.count; i += 4) {
      if (finish.getZ(i) !== kind || (seed !== undefined && finish.getW(i) !== seed)) continue
      const corners = [0, 1, 2, 3].map((k) => new Vector3().fromBufferAttribute(position, i + k))
      found.push({ mesh, corners, seed: finish.getW(i) })
    }
    return found
  })
}

/** Ride past at 10 m/s and 60 Hz. Compare every pixel that lies fully on a
 * railing with 64 samples of the ideal pattern. Ignores whatever stands in
 * front. The error of a pixel is what should not be there; its change from
 * one frame to the next is flicker, its mean over 4 × 4 pixels is moiré. */
function drive(course: Circuit, start: number, frames = 12) {
  const stage = createKaiserufer(course, relief(course).ground)
  const tiles = (stage.root.children as Mesh[]).filter((m) => m.name.startsWith('Cecilienallee'))
  const panels = cards(tiles, 5)
  const methods = [cutout, msaa, single]
  const sums = methods.map(() => ({ value: 0, flicker: 0, moire: 0 }))
  let pixels = 0,
    pairs = 0,
    blocks = 0,
    reference = 0,
    thin = 0
  let previous = new Map<number, number[]>()
  for (let frame = 0; frame < frames; frame++) {
    const { eye, focal, turn } = lens(course, start + frame / 6, 'chase')
    const errors = new Map<number, number[]>()
    const patches = new Map<number, number[]>()
    for (const [id, { corners, seed }] of panels.entries()) {
      const view = corners.map((p) => turn(p.clone().sub(eye)))
      if (view.some((p) => p.z < 1)) continue
      const xs = view.map((p) => width / 2 + (focal * p.x) / p.z)
      const ys = view.map((p) => height / 2 - (focal * p.y) / p.z)
      const u = view[1].clone().sub(view[0]),
        v = view[3].clone().sub(view[0])
      const n = u.clone().cross(v)
      const alongU = v.clone().cross(n).divideScalar(n.lengthSq()),
        alongV = n.clone().cross(u).divideScalar(n.lengthSq())
      const distance = view[0].dot(n)
      const ray = new Vector3()
      // Bars and height at a point on the screen, from the ray through it.
      const at = (px: number, py: number) => {
        ray.set((px - width / 2) / focal, (height / 2 - py) / focal, 1)
        ray.multiplyScalar(distance / ray.dot(n)).sub(view[0])
        return [seed * ray.dot(alongU), ray.dot(alongV)]
      }
      const inside = ([x, y]: number[]) => x >= 0 && x <= seed && y >= 0 && y <= 1
      const right = Math.min(width, Math.max(...xs)),
        bottom = Math.min(height, Math.max(...ys))
      for (let py = Math.max(0, Math.floor(Math.min(...ys))); py < bottom; py++)
        for (let px = Math.max(0, Math.floor(Math.min(...xs))); px < right; px++) {
          if (![at(px, py), at(px + 1, py), at(px, py + 1), at(px + 1, py + 1)].every(inside)) continue
          // dFdx and dFdy, shared by 2 × 2 pixels as on the GPU.
          const [x, y] = at(px + 0.5, py + 0.5)
          const left = at((px & ~1) + 0.5, py + 0.5),
            next = at((px & ~1) + 1.5, py + 0.5)
          const top = at(px + 0.5, (py & ~1) + 0.5),
            below = at(px + 0.5, (py & ~1) + 1.5)
          const wx = Math.max(0.001, Math.hypot(next[0] - left[0], below[0] - top[0]))
          const wy = Math.max(0.001, Math.hypot(next[1] - left[1], below[1] - top[1]))
          let ideal = 0
          for (let j = 0; j < 64; j++) {
            const [a, b] = at(px + ((j & 7) + 0.5) / 8, py + ((j >> 3) + 0.5) / 8)
            ideal += cutout(a, b) / 64
          }
          const error = methods.map((m) => m(x, y, wx, wy, px + 0.5, py + 0.5) - ideal)
          const key = (id * height + py) * width + px
          const block = (id * height + (py >> 2)) * width + (px >> 2)
          const before = previous.get(key)
          const patch = patches.get(block) ?? [0, 0, 0, 0]
          errors.set(key, error)
          patches.set(block, patch)
          patch[3]++
          pixels++
          reference += ideal
          thin += +(0.224 / wx < 2)
          if (before) pairs++
          for (const [i, e] of error.entries()) {
            sums[i].value += e + ideal
            patch[i] += e / 16
            if (before) sums[i].flicker += (e - before[i]) ** 2
          }
        }
    }
    for (const patch of patches.values()) {
      if (patch[3] < 16) continue
      blocks++
      for (const [i, s] of sums.entries()) s.moire += patch[i] ** 2
    }
    previous = errors
  }
  stage.dispose()
  const [before, multisampled, plain] = sums.map((s) => ({
    share: s.value / pixels,
    flicker: Math.sqrt(s.flicker / pairs),
    moire: Math.sqrt(s.moire / blocks),
  }))
  return { ideal: reference / pixels, thin: thin / pixels, pixels, before, multisampled, plain }
}

/** What the material's hook makes of Three's shader. */
function compile(material: MeshLambertMaterial, antialias: boolean) {
  const { vertexShader, fragmentShader } = ShaderLib.lambert
  const shader = { uniforms: {} as Record<string, IUniform>, vertexShader, fragmentShader }
  material.onBeforeCompile(
    shader as Parameters<typeof material.onBeforeCompile>[0],
    { getContext: () => ({ getContextAttributes: () => ({ antialias }) }) } as unknown as WebGLRenderer,
  )
  return shader
}

describe('Kaiserufer railings', () => {
  it.each([
    ['city', 6580],
    ['city', 6605],
    ['city', 6630],
    ['north', 10706],
  ] as const)('%s · %i m: thin bars keep their share without flicker or moiré', (id, start) => {
    const r = drive(circuits[id], start)
    if (process.env.KAISERUFER_METRICS) console.info(id, start, r)
    expect(r.pixels).toBeGreaterThan(20000)
    expect(r.thin).toBeGreaterThan(0.9)
    for (const now of [r.multisampled, r.plain]) expect(Math.abs(now.share - r.ideal)).toBeLessThan(0.02)
    expect(r.multisampled.flicker).toBeLessThan(0.3 * r.before.flicker)
    expect(r.multisampled.moire).toBeLessThan(0.3 * r.before.moire)
    expect(r.plain.flicker).toBeLessThan(0.8 * r.before.flicker)
    expect(r.plain.moire).toBeLessThan(0.5 * r.before.moire)
  })

  it('leaves near bars where they were and softens only the pixel on their edge', () => {
    for (const w of [0.01, 0.05, 0.11])
      for (let x = 0.0005; x < 3; x += 0.0037)
        for (let y = 0.003; y < 1; y += 0.031) {
          const edge = Math.abs(Math.abs(x - Math.floor(x) - 0.5) - 0.112)
          if (edge < 1e-6) continue
          expect(single(x, y, w, 0.001, x * 700, y * 700)).toBe(cutout(x, y))
          if (edge > w / 2) expect(cover(x, y, w, 0.001)).toBeCloseTo(cutout(x, y), 6)
        }
  })

  it('settles on the share of iron once many bars fall into one pixel', () => {
    for (let x = 0; x < 2; x += 0.13) {
      expect(cover(x, 0.4, 60, 0.001)).toBeCloseTo(0.224, 2)
      expect(cover(x, 0.4, 60, 60)).toBeCloseTo(0.224 + 0.776 * (1 - 0.784 / 60), 2)
    }
  })

  it('selects samples only on a multisampled canvas', () => {
    const { material, dispose } = materials()
    expect(material.alphaToCoverage).toBe(true)
    for (const antialias of [true, false]) {
      const { fragmentShader } = compile(material, antialias)
      expect(fragmentShader).toContain('diffuseColor.a = iron;')
      expect(fragmentShader.includes('return cover;')).toBe(antialias)
      expect(fragmentShader.includes('railLimit(gl_FragCoord.x')).toBe(!antialias)
    }
    dispose()
  })
})

describe('Kaiserufer hedges', () => {
  it('drops the sprays of a tile only after every one of them has dissolved', () => {
    let switches = 0,
      margin = Infinity,
      popped = 0
    for (const course of [circuits.city, circuits.north]) {
      const stage = createKaiserufer(course, relief(course).ground)
      const tiles = stage.root.children as Mesh[]
      const sprays = tiles.map((tile) => cards([tile], 6, 1))
      const near = tiles.map(() => undefined as boolean | undefined)
      for (let s = 0; s < course.length; s += 0.5) {
        const p = course.position(s)
        stage.update(p.x, p.z)
        for (const [i, { geometry, visible }] of tiles.entries()) {
          const full = visible && geometry.drawRange.count === geometry.index!.count
          const before = near[i]
          near[i] = full
          if (before === undefined || before === full || !sprays[i].length) continue
          switches++
          for (const view of ['chase', 'side', 'wide', 'cockpit'] as const) {
            const { eye, focal, turn } = lens(course, s, view)
            let area = 0
            for (const { corners } of sprays[i]) {
              for (const c of corners) margin = Math.min(margin, c.distanceTo(eye) - hedgeReach)
              const q = corners.map((c) => turn(c.clone().sub(eye)))
              if (q.some((c) => c.z < 1 || Math.abs((focal * c.x) / c.z) > width / 2)) continue
              const [a, b, , d] = q.map((c) => [(focal * c.x) / c.z, (focal * c.y) / c.z])
              area += Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]))
            }
            popped = Math.max(popped, area)
          }
        }
      }
      stage.dispose()
    }
    if (process.env.KAISERUFER_METRICS) console.info({ switches, margin, popped })
    expect(switches).toBeGreaterThan(10)
    expect(margin).toBeGreaterThan(0)
  }, 30000)

  it('thins the sprays steadily on every mipmap in use', () => {
    const { material, dispose } = materials()
    const { image } = compile(material, true).uniforms.sprays.value as DataTexture
    let size = image.width as number
    let level = Float64Array.from({ length: size * size }, (_, i) => image.data![4 * i] / 255)
    for (let mip = 0; mip < 6; mip++) {
      const share = (thin: number) => level.filter((r) => r >= 0.36 + 0.65 * thin).length / level.length
      const steps = Array.from({ length: 11 }, (_, i) => share(i / 10))
      if (process.env.KAISERUFER_METRICS)
        console.info(mip, size, steps.map((s) => s.toFixed(2)).join(' '))
      expect(steps[10]).toBe(0)
      const half = size >> 1
      const smaller = new Float64Array(half * half)
      for (let i = 0; i < smaller.length; i++) {
        const n = 2 * (i % half) + 2 * size * Math.floor(i / half)
        smaller[i] = (level[n] + level[n + 1] + level[n + size] + level[n + size + 1]) / 4
      }
      size = half
      level = smaller
    }
    dispose()
  })
})
