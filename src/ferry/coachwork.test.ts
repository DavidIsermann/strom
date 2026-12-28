import { Ray, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { Builder, type Detail } from '../riverlife/geometry'
import { car, cars, halfWidth, tyre } from './coachwork'

// Triangles of the block models these replace, at 0, 1 and 2.
const former = { compact: [116, 384, 664], van: [120, 388, 668] }
const models = (['compact', 'van'] as const).flatMap((kind) =>
  ([0, 1, 2] as Detail[]).map((detail) => {
    const b = new Builder(detail)
    car(b, 0xffffff, kind === 'van')
    const geometry = b.finish()
    const { position } = geometry.attributes
    const index = geometry.index!.array
    const faces = Array.from({ length: index.length / 3 }, (_, i) => {
      const [a, b, c] = [0, 1, 2].map((j) =>
        new Vector3().fromBufferAttribute(position, index[3 * i + j]),
      )
      return { at: index[3 * i], a, b, c, normal: new Triangle(a, b, c).getNormal(new Vector3()) }
    })
    return { kind, detail, body: cars[kind], geometry, faces }
  }),
)
/** The first face on the ray, whichever way it is wound. */
function look({ faces, geometry }: (typeof models)[number], from: number[], to: number[]) {
  const eye = new Vector3(...from)
  const ray = new Ray(eye, new Vector3(...to).sub(eye).normalize())
  const p = new Vector3()
  let near = Infinity,
    hit: (typeof faces)[number] | undefined
  const point = new Vector3()
  for (const face of faces) {
    if (!ray.intersectTriangle(face.a, face.b, face.c, false, p)) continue
    const d = p.distanceToSquared(eye)
    if (d >= near) continue
    near = d
    hit = face
    point.copy(p)
  }
  if (!hit) return
  const { color, glazing } = geometry.attributes
  const i = hit.at
  const [r, g, b] = [color.getX(i), color.getY(i), color.getZ(i)]
  return {
    x: point.x,
    facing: Math.abs(hit.normal.x),
    outside: hit.normal.dot(ray.direction) < 0,
    kind: glazing.getX(i)
      ? 'glass'
      : r === g && g === b
        ? 'paint'
        : r > 5 * g
          ? 'red'
          : r > 0.7
            ? 'white'
            : 'dark',
  }
}

describe.each(models)('$kind, Stufe $detail', (model) => {
  const { kind, detail, body, geometry } = model
  it('keeps the length, height, axles and triangle budget of the former blocks', () => {
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox!
    expect(geometry.index!.count / 3).toBeLessThanOrEqual(former[kind][detail])
    expect(max.z - 2 * 0.0695).toBeLessThan(body.end)
    for (const end of [max.z, -min.z]) {
      expect(end).toBeGreaterThanOrEqual(body.end - 1e-6)
      expect(end).toBeLessThan(body.end + 0.035)
    }
    expect(max.y).toBeCloseTo(body.roof, 1)
    expect(max.x).toBeLessThan(detail ? 1.081 : 0.906)
    expect(max.x).toBeCloseTo(-min.x, 6)
    expect(min.y).toBeGreaterThan(-0.015)
    expect(min.y).toBeLessThan(0.02)
    expect(body.rear).toBeCloseTo(0.75 - body.end, 6)
    expect(body.front).toBeCloseTo(body.end - 0.79, 6)
    expect(geometry.attributes.normal.array.every(Number.isFinite)).toBe(true)
  })

  it('closes the shell towards every side a rider can see', () => {
    let hits = 0,
      open = 0
    for (let a = 0; a < 12; a++) {
      const angle = 0.19 + (a * Math.PI) / 6
      for (const rise of [0.03, 0.3, 1.1]) {
        const eye = new Vector3(Math.sin(angle), rise, Math.cos(angle)).multiplyScalar(9)
        for (let z = -2.4; z < 2.5; z += 0.171)
          for (let y = 0.23; y < body.roof; y += 0.137) {
            const hit = look(model, [eye.x, eye.y + 0.8, eye.z], [0.011, y, z])
            if (!hit) continue
            hits++
            if (!hit.outside) open++
          }
      }
    }
    expect(hits).toBeGreaterThan(5000)
    expect(open / hits).toBeLessThan(0.001)
  })
  it('is symmetrical and frames each window with painted pillars', () => {
    for (let z = -2.33; z < 2.4; z += 0.093)
      for (let y = 0.23; y < body.roof; y += 0.119) {
        const right = look(model, [4, y, z], [0, y, z]),
          left = look(model, [-4, y, z], [0, y, z])
        expect(left?.kind).toBe(right?.kind)
        // A ray along the raked screens would magnify the slightest twist.
        if (right && right.facing > 0.3) expect(Math.abs(left!.x + right.x)).toBeLessThan(0.012)
      }
    const y = (body.belt + body.roof) / 2
    let row = ''
    for (let z = 2.4; z > -2.4; z -= 0.01) {
      const hit = look(model, [4, y, z], [0, y, z])
      // Exclude the raked front and rear windows seen edge-on.
      if (!hit || hit.x < 0.71) continue
      const c = hit.kind[0]
      if (row.at(-1) !== c) row += c
    }
    expect(row).toBe(kind === 'van' ? 'pgp' : 'pgdgp')
    const rear = (x: number) => look(model, [x, y, -5], [x, y, 0])?.kind
    expect([-0.72, -0.3, 0.3, 0.72].map(rear)).toEqual(['paint', 'glass', 'glass', 'paint'])
    expect(rear(0)).toBe(kind === 'van' && detail ? 'paint' : 'glass')
    expect(look(model, [0, y, 5], [0, y, 0])?.kind).toBe('glass')
  })
  it('sets the wheels into real arches and wraps the lamps around the corners', () => {
    if (!detail) return
    for (const z of [body.rear, body.front]) {
      // A shadow gap above the tyre, with the tyre just inside the flank.
      expect(look(model, [4, 0.7, z], [0, 0.7, z])!.x).toBeCloseTo(halfWidth - 0.1, 2)
      const rubber = look(model, [4, 0.61, z], [0, 0.61, z])!
      expect(rubber.x).toBeCloseTo(tyre.face, 5)
      expect(rubber.kind).toBe('dark')
      expect(look(model, [4, 0.03, z], [0, 0.03, z])!.x).toBeCloseTo(tyre.face, 2)
    }
    for (const [sign, kind] of [
      [1, 'white'],
      [-1, 'red'],
    ] as const) {
      let low = 9,
        high = 0,
        side = 0
      for (let y = 0.45; y < 1.1; y += 0.01) {
        if (look(model, [0.62, y, sign * 5], [0.62, y, 0])?.kind === kind) {
          low = Math.min(low, y)
          high = Math.max(high, y)
        }
        // From 60° off the axis the outer facet still shows the lens.
        if (
          look(model, [6, y, sign * (body.end + 3)], [0.77, y, sign * (body.end - 0.05)])?.kind === kind
        )
          side++
      }
      expect(high - low).toBeGreaterThan(0.1)
      expect(low).toBeGreaterThan(0.48)
      expect(side).toBeGreaterThan(8)
    }
  })
})
