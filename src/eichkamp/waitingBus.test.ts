import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Material } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { groundFor } from '../../tools/encounters/ground'
import { circuits } from '../world/course'
import { crossings } from './footprint'
import { displays, finish, minibus } from './minibus'
import { avus } from './avus'
import { buildPavement, data, streetLevel, type Ground } from './pavement'
import { waitingBus } from './waitingBus'
import survey from './streets.json'

const course = circuits.havel
const [, , x, z, dx, dz] = survey.props.find(([type]) => type === 'bus') as [
  string,
  string,
  number,
  number,
  number,
  number,
]
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')

/** Right and forward of the surveyed spot. */
const local = (u: number, v: number) => [-(u - x) * dz + (v - z) * dx, (u - x) * dx + (v - z) * dz]

function park(ground: Ground) {
  const root = new Group()
  const level = streetLevel(course, ground)
  // Only the tiles under the vehicle matter to the rays.
  const pavement = buildPavement(
    root,
    level,
    ground,
    avus(level).motorway,
    course,
    survey.spaces,
  ).filter(({ geometry }) => {
    const { center, radius } = geometry.boundingSphere!
    return Math.hypot(center.x - x, center.z - z) < radius + 8
  })
  const vehicle = waitingBus(root, level, { x, z, dx, dz })
  const [solid, panes] = root.children.slice(-2) as Mesh[]
  return { root, level, pavement, vehicle, solid, panes }
}
const release = (root: Group) => {
  for (const mesh of root.children as Mesh[]) {
    mesh.geometry.dispose()
    ;(mesh.material as Material).dispose()
  }
}

describe('minibus of line 349', () => {
  it('keeps the published dimensions and a bounded index in both ranges', () => {
    const { body, glass, distantCount, shadowStart } = minibus()
    const total = body.indices.length
    for (const [from, to, limit] of [
      [0, distantCount, 2800],
      [distantCount, shadowStart, 5800],
      [shadowStart, total, 40],
    ]) {
      expect((to - from) / 3).toBeLessThanOrEqual(limit)
      const low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity]
      let skin = 0
      for (const i of body.indices.slice(from, to))
        for (let k = 0; k < 3; k++) {
          const p = body.positions[i * 3 + k]
          low[k] = Math.min(low[k], p)
          high[k] = Math.max(high[k], p)
          // The mirrors stand proud of the 2.02 m body.
          if (k === 0 && body.finishes[i] === finish.paint) skin = Math.max(skin, Math.abs(p))
        }
      if (from === shadowStart) {
        expect(high[1]).toBeLessThan(2.7)
        continue
      }
      expect(Math.abs(high[2] - low[2] - 7.367)).toBeLessThan(0.05)
      expect(high[1]).toBeCloseTo(2.92, 2)
      expect(low[1]).toBeCloseTo(0, 2)
      expect(skin * 2).toBeCloseTo(2.02, 2)
      expect(high[0]).toBeLessThan(1.22)
    }
    expect(glass.indices.length / 3).toBeLessThan(80)
    for (const { positions, indices, wheels } of [body, glass]) {
      expect(positions.every(Number.isFinite)).toBe(true)
      expect(indices.every((i) => i < wheels.length)).toBe(true)
    }
  })

  it('looks through real panes at the seats and has no hole in the closed bodywork', () => {
    const { body, distantCount, shadowStart } = minibus()
    const { root, solid, panes } = park(() => 0)
    const m = new MeshBasicMaterial({ side: DoubleSide })
    const opaque = new Mesh(solid.geometry, m)
    const g = solid.geometry
    const at = (r: number, h: number, f: number) =>
      new Vector3(x - dz * r + dx * f, h + 0.13, z + dx * r + dz * f)
    // From the approach, through the rear door glass and along the cabin.
    const shoot = (from: Vector3, to: Vector3) => {
      const ray = new Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to) + 4)
      return { glass: ray.intersectObject(panes)[0], solid: ray.intersectObject(opaque)[0] }
    }
    g.setDrawRange(distantCount, shadowStart - distantCount)
    const near = shoot(at(0.22, 1.9, -12), at(0.22, 1.55, -3.6))
    expect(near.glass.distance).toBeLessThan(near.solid.distance - 0.3)
    expect(body.finishes[near.solid.face!.a]).toBe(finish.cabin)
    g.setDrawRange(0, distantCount)
    const far = shoot(at(0.22, 1.9, -12), at(0.22, 1.55, -3.6))
    expect(body.finishes[far.solid.face!.a]).toBe(finish.pane)
    // Closed all around at seat height, in either range.
    for (const [from, count] of [
      [0, distantCount],
      [distantCount, shadowStart - distantCount],
    ]) {
      g.setDrawRange(from, count)
      for (const h of [0.7, 1.1, 2.5])
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI) / 12
          const eye = at(7 * Math.sin(a), h, 7 * Math.cos(a))
          expect(shoot(eye, at(0, h, 0)).solid, `${h} ${i}`).toBeDefined()
        }
    }
    m.dispose()
    release(root)
  }, 20000)
})

it('shows each display upright and unobstructed to the outside', () => {
  const root = new Group()
  // Unrotated: right is x, up is y and forward is -z.
  const vehicle = waitingBus(root, () => 0, { x: 0, z: 0, dx: 0, dz: -1 })
  const solid = root.children[0] as Mesh
  const m = new MeshBasicMaterial({ side: DoubleSide })
  const opaque = new Mesh(solid.geometry, m)
  expect(vehicle.displays.map((d) => d.label)).toEqual(displays.map((d) => d.label))
  for (const [i, outward] of [
    [0, new Vector3(0, 0, -1)],
    [1, new Vector3(1, 0, 0)],
    [2, new Vector3(0, 0, 1)],
  ] as const) {
    const [a, b, , d] = vehicle.displays[i].corners.map((p) => new Vector3().copy(p))
    const across = b.clone().sub(a),
      up = d.clone().sub(a)
    // The sign material is single-sided and maps left to right.
    expect(across.clone().cross(up).normalize().dot(outward)).toBeGreaterThan(0.95)
    expect(up.normalize().y).toBeGreaterThan(0.95)
    for (const u of [0.05, 0.5, 0.95])
      for (const v of [0.1, 0.9]) {
        const p = a
          .clone()
          .addScaledVector(across, u)
          .addScaledVector(up, v * d.distanceTo(a))
        const eye = p.clone().addScaledVector(outward, 4)
        const ray = new Raycaster(eye, outward.clone().negate(), 0, 4)
        // Detailed, then coarse. The shadow hull is never drawn in colour.
        for (const away of [20, 100]) {
          vehicle.update(away, 0)
          expect(ray.intersectObject(opaque), `${i} ${u} ${v} ${away}`).toHaveLength(0)
        }
      }
  }
  m.dispose()
  release(root)
})

for (const [name, path] of [
  ['base', ''],
  ['DGM1', assets],
])
  it.skipIf(!!path && !existsSync(join(path, 'havel-terrain/grunewald-v1.bin')))(
    'stands on the setts of the loop on ' + name + ' terrain, clear of rider, kerbs and lawn',
    async () => {
      const { root, pavement, vehicle, solid, panes } = park(await groundFor(course, path))
      const { wheels, positions, distantCount } = (({ body, distantCount }) => ({
        ...body,
        distantCount,
      }))(minibus())
      const p = solid.geometry.attributes.position
      expect(p.count).toBe(wheels.length)
      // Lowest vertex of every wheel against the rendered triangles.
      const feet = [0, 0, 0, 0].map(() => ({ y: Infinity, i: -1 }))
      for (let i = 0; i < wheels.length; i++)
        if (wheels[i] && positions[i * 3 + 1] < 0.001 && p.getY(i) < feet[wheels[i] - 1].y)
          feet[wheels[i] - 1] = { y: p.getY(i), i }
      for (const mesh of pavement) mesh.geometry.setDrawRange(0, mesh.geometry.userData.distantCount)
      const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3)
      for (const { i } of feet) {
        down.ray.origin.fromBufferAttribute(p, i).y += 1
        const hit = down.intersectObjects(pavement)[0]
        const gap = p.getY(i) - hit.point.y
        expect(Math.abs(gap), 'tyre gap ' + gap).toBeLessThan(0.03)
      }
      // The whole outline stays inside the envelope the square was built around.
      const sidewalk = crossings(data.sidewalk),
        setts = crossings(data.mosaic)
      let long = 0,
        wide = 0,
        astray = 0,
        rider = Infinity,
        ground = Infinity
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i),
          v = p.getZ(i)
        const [r, f] = local(u, v)
        long = Math.max(long, Math.abs(f))
        wide = Math.max(wide, Math.abs(r))
        if (sidewalk(u, v) || !setts(u, v)) astray++
        if (i % 16 === 0) rider = Math.min(rider, course.project({ x: u, z: v }).separation)
        if (!wheels[i] && positions[i * 3 + 1] < 0.36 && i % 3 === 0) {
          down.ray.origin.set(u, p.getY(i) + 0.5, v)
          const hit = down.intersectObjects(pavement)[0]
          if (hit) ground = Math.min(ground, p.getY(i) - hit.point.y)
        }
      }
      expect(astray).toBe(0)
      expect(long).toBeLessThan(3.85)
      expect(wide).toBeLessThan(1.35)
      expect(rider).toBeGreaterThan(8)
      expect(ground).toBeGreaterThan(0.12)
      // Contact patches float just above the setts, never as a slab.
      const q = panes.geometry.attributes.position,
        kinds = panes.geometry.attributes.finish
      let lowest = Infinity,
        highest = -Infinity
      for (let i = 0; i < q.count; i++) {
        if (kinds.getX(i) !== finish.shade) continue
        down.ray.origin.fromBufferAttribute(q, i).y += 1
        const gap = q.getY(i) - down.intersectObjects(pavement)[0].point.y
        lowest = Math.min(lowest, gap)
        highest = Math.max(highest, gap)
      }
      expect(lowest).toBeGreaterThan(0.005)
      expect(highest).toBeLessThan(0.05)
      // Draw budget over the lap, detail only where the rider can read it.
      const draws = (s: number) => {
        const c = course.at(s)
        vehicle.update(c.x, c.z)
        return Number(solid.visible) + Number(panes.visible)
      }
      for (let s = 0; s < course.length; s += 10) {
        const c = course.at(s)
        const d = Math.hypot(c.x - x, c.z - z)
        if (draws(s) !== (d < 62 ? 2 : d < 190 ? 1 : 0)) astray++
      }
      expect(astray).toBe(0)
      expect(draws(22075)).toBe(2)
      expect(solid.geometry.drawRange.start).toBe(distantCount)
      expect(draws(21960)).toBe(1)
      expect(solid.geometry.drawRange).toEqual({ start: 0, count: distantCount })
      release(root)
    },
    20000,
  )

it('switches lamps, cabin and displays at dusk and frees both sheets with the stage', async () => {
  const { createEichkamp } = await import('./index')
  const stage = createEichkamp(course, () => 23)
  const parts = stage.root.children.filter((m) => m.name.startsWith('Eichkamp · Linienbus')) as Mesh[]
  expect(parts).toHaveLength(2)
  const uniforms = parts.map((mesh) => {
    const material = mesh.material as Material
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <opaque_fragment>',
    } as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1])
    expect(shader.fragmentShader).toContain('#include <opaque_fragment>')
    return shader.uniforms.busDusk
  })
  expect(uniforms.map((u) => u.value)).toEqual([0, 0])
  stage.setDusk?.(true)
  expect(uniforms.map((u) => u.value)).toEqual([1, 1])
  stage.setDusk?.(false)
  expect(uniforms.map((u) => u.value)).toEqual([0, 0])
  // The shadow pass borrows the hull and hands the range back.
  const [solid] = parts
  const c = course.at(22075)
  stage.update(c.x, c.z, 1)
  const range = { ...solid.geometry.drawRange }
  const pass = [] as unknown as Parameters<typeof solid.onBeforeShadow>
  solid.onBeforeShadow(...pass)
  expect(solid.geometry.drawRange.count / 3).toBeLessThan(40)
  solid.onAfterShadow(...pass)
  expect(solid.geometry.drawRange).toEqual(range)
  const freed = parts.flatMap((m) => [
    vi.spyOn(m.geometry, 'dispose'),
    vi.spyOn(m.material as Material, 'dispose'),
  ])
  stage.dispose()
  stage.dispose()
  for (const spy of freed) expect(spy).toHaveBeenCalledOnce()
}, 20000)
