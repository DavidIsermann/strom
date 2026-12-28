import {
  Box3,
  DirectionalLight,
  Group,
  Light,
  Line3,
  Mesh,
  PerspectiveCamera,
  Points,
  Raycaster,
  ShaderLib,
  ShaderMaterial,
  Vector3,
  type Material,
  type WebGLRenderer,
} from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cast as supporters } from '../supporters/groups'
import { circuits } from '../world/course'
import { rideCamera } from '../world/rideCamera'
import { arenaView, createFairgrounds, exclusions, fanSpots } from './index'
import { screen } from './geometry'

// Samples of the outbound lane, f38d8d4, in metres relative to local water level.
const route = [
  { x: -2489.86, y: 7.58, z: -3056.87 },
  { x: -2544.91, y: 7.74, z: -3080.71 },
  { x: -2563.24, y: 7.78, z: -3088.73 },
  { x: -2592.46, y: 7.81, z: -3101.75 },
  { x: -2654.51, y: 7.82, z: -3129.57 },
  { x: -2800.5, y: 7.86, z: -3195.04 },
]

describe('Stockum · Messe und Arena', () => {
  let model: ReturnType<typeof createFairgrounds>
  const mesh = (name: string) => model.root.getObjectByName(name) as Mesh
  beforeEach(() => {
    model = createFairgrounds({ route }, () => 6.15)
    model.root.updateMatrixWorld()
  })
  afterEach(() => model.dispose())

  it('places the surveyed stadium envelope, elevated tracks and open pitch at ground level', () => {
    const arena = mesh('Arena Düsseldorf')
    expect(arena.position.toArray()).toEqual([-2568.35, 6.15, -3518.75])
    expect(arena.rotation.y).toBeCloseTo(0.68425)
    const bounds = new Box3().setFromObject(arena)
    expect(bounds.max.y).toBeCloseTo(60.03, 1)
    model.update(-2650, -3130, 0)
    const cast = new Raycaster(new Vector3(0, 100, 0), new Vector3(0, -1, 0))
    function top(x: number, z: number) {
      cast.ray.origin.copy(arena.localToWorld(new Vector3(x, 100, z)))
      return cast.intersectObject(arena)[0].point.y - arena.position.y
    }
    expect(top(0, 0)).toBeCloseTo(1.96, 1)
    expect(top(53, 3)).toBeCloseTo(47.55, 1)
    expect(top(53, 0)).toBeCloseTo(47.645, 2)
    expect(top(0, -119)).toBeCloseTo(40.65, 1)
    expect(top(0, 63.4)).toBeCloseTo(52.15, 1)
    for (const [x, z] of [
      [-101, -122],
      [101, -122],
      [-101, 122],
      [101, 122],
    ]) {
      const corner = arena.localToWorld(new Vector3(x, 35, z))
      expect(Math.abs(corner.x + 2568)).toBeLessThan(157)
      expect(Math.abs(corner.z + 3519)).toBeLessThan(160)
    }
  })

  it('leaves the upper river facade visible from the dike in both directions', () => {
    const ray = new Raycaster()
    for (const [x, y, z] of [
      [-2647, 9.7, -3126],
      [-2728, 9.7, -3162],
      [-3344, 10, -3448],
    ]) {
      const eye = new Vector3(x, y, z)
      model.update(x, z, 0)
      for (const v of [-105, 0, 105]) {
        const target = mesh('Arena Düsseldorf').localToWorld(new Vector3(-100, 31, v))
        ray.set(eye, target.sub(eye).normalize())
        const hit = ray.intersectObjects(model.root.children.filter((o) => o.visible))[0]
        expect(hit.object).toBe(mesh('Arena Düsseldorf'))
      }
    }
  })

  it('keeps fans clear of the track and separates vegetation from building exclusions', () => {
    const line = route.map((p) => new Vector3(p.x, 0, p.z))
    for (const { x, z, heading } of fanSpots) {
      const p = new Vector3(x, 0, z)
      expect(Number.isFinite(heading)).toBe(true)
      for (let i = 1; i < line.length; i++) {
        const closest = new Line3(line[i - 1], line[i]).closestPointToPoint(p, true, new Vector3())
        expect(closest.distanceTo(p)).toBeGreaterThan(4)
      }
    }
    for (const [x, z] of [
      [-2568, -3519],
      [-2471, -3142],
      [-2362, -3233],
      [-2020, -2922],
      [-3020, -3354],
      [-1882, -2743],
    ]) {
      expect(exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.radius)).toBe(true)
    }
    expect(arenaView.every((e) => !exclusions.includes(e))).toBe(true)
    for (const [x, z] of [
      [-2284, -3354],
      [-2189, -3297],
      [-2132, -3205],
    ]) {
      expect(exclusions.every((e) => Math.hypot(x - e.x, z - e.z) > e.radius)).toBe(true)
    }
  })

  it('bounds buffer sizes, uses complete faces and reduces draw ranges at distance', () => {
    let triangles = 0,
      bytes = 0
    expect(model.root.children.filter((node) => node instanceof Mesh).length).toBeLessThanOrEqual(8)
    expect(model.root.children.filter((node) => node instanceof Points)).toHaveLength(1)
    for (const node of model.root.children) {
      const { geometry: g } = node as Mesh
      const position = g.getAttribute('position')
      for (const attribute of Object.values(g.attributes)) {
        expect(attribute.count).toBe(position.count)
        expect(attribute.array.every(Number.isFinite)).toBe(true)
        bytes += attribute.array.byteLength
      }
      if (node instanceof Points) {
        expect(position.count).toBeLessThanOrEqual(24)
        expect(node.visible).toBe(false)
        continue
      }
      const indices = g.index!
      expect(indices.count % 3).toBe(0)
      expect(indices.array.every((i) => i < position.count)).toBe(true)
      bytes += indices.array.byteLength
      triangles += indices.count / 3
      expect(g.groups).toHaveLength(0)
    }
    expect(triangles).toBeLessThan(30000)
    expect(bytes).toBeLessThan(3 * 1024 * 1024)
    const arena = mesh('Arena Düsseldorf')
    const geometry = arena.geometry
    const counts = [450, 1000, 1900].map((distance) => {
      model.update(arena.position.x - distance, arena.position.z, 155)
      expect(arena.visible).toBe(true)
      expect(arena.geometry).toBe(geometry)
      return geometry.drawRange.count
    })
    expect(counts[0]).toBeGreaterThan(counts[1])
    expect(counts[1]).toBeGreaterThan(counts[2] * 3)
    model.update(-7600, -13000, 50)
    expect(model.root.children.every((m) => !m.visible)).toBe(true)
    expect(model.root.visible).toBe(false)
  })

  it('switches the existing material live and retains the setting across shader rebuilds', () => {
    const material = mesh('Arena Düsseldorf').material as Material
    const version = material.version
    function compile() {
      const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<
        Material['onBeforeCompile']
      >[0]
      material.onBeforeCompile(shader, {} as WebGLRenderer)
      return shader.uniforms.stockumDusk
    }
    const mode = compile()
    expect(mode.value).toBe(false)
    model.setDusk(true)
    expect(mode.value).toBe(true)
    expect(compile()).toBe(mode)
    expect(mesh('Messe Süd · CCD und Halle 1').material).toBe(material)
    model.root.traverse((node) => expect(node).not.toBeInstanceOf(Light))
    model.setDusk(false)
    expect(mode.value).toBe(false)
    expect(material.version).toBe(version)
  })

  it('frames the backlit west screen at both gameplay camera positions', () => {
    model.setDusk(true)
    const arena = mesh('Arena Düsseldorf')
    for (const s of [1885, 33410]) {
      const { eye, target, fov } = rideCamera(circuits.long, s, 'chase')
      model.update(eye.x, eye.z, 24 + s / 7)
      model.root.updateMatrixWorld()
      const camera = new PerspectiveCamera(fov, 920 / 535, 0.12, 4250)
      camera.position.copy(eye)
      camera.lookAt(target.x, target.y, target.z)
      camera.updateMatrixWorld()
      // Half a bay off centre, clear of the vertical steel mullion.
      const aim = arena.localToWorld(new Vector3(-101, 33, 3.6))
      const projected = aim.clone().project(camera)
      expect(Math.abs(projected.x)).toBeLessThan(0.95)
      expect(Math.abs(projected.y)).toBeLessThan(0.95)
      const ray = new Raycaster(camera.position, aim.sub(camera.position).normalize())
      const hit = ray.intersectObjects(
        model.root.children.filter((o) => o.visible && o instanceof Mesh),
      )[0]
      expect(hit.object).toBe(arena)
      expect(arena.geometry.getAttribute('surface').getZ(hit.face!.a)).toBe(screen)
    }
  })

  it('keeps lamp housings on their glass centres and clear of both lanes', () => {
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    expect(model.lamps.length).toBeGreaterThan(0)
    for (const lamp of model.lamps) {
      expect(circuits.long.project(lamp).separation).toBeGreaterThan(5)
      expect(lamp.y - 6.15).toBeGreaterThan(3.5)
      expect(lamp.y - 6.15).toBeLessThan(6)
      model.update(lamp.x, lamp.z, 160)
      ray.ray.origin.set(lamp.x, lamp.y + 1, lamp.z)
      const hit = ray.intersectObjects(model.root.children.filter((o) => o.visible))[0]
      expect(hit.point.y - lamp.y).toBeCloseTo(0.2, 2)
    }
  })

  it('leaves room for fans along their entire walk, including both turns', () => {
    const fans = supporters(circuits.long.geography.route)
    expect(fans.length).toBeGreaterThan(0)
    for (const { start, end, kit } of fans) {
      const walk = new Line3(new Vector3().copy(start), new Vector3().copy(end))
      for (const { x, z } of model.lamps) {
        const pole = new Vector3(x, 0, z)
        const nearest = walk.distanceSq()
          ? walk.closestPointToPoint(pole, true, new Vector3())
          : walk.start
        // Include the hand-held flag on the classic kit and the post radius.
        expect(nearest.distanceTo(pole)).toBeGreaterThan(kit === 'classic' ? 2 : 1.05)
      }
    }
  })

  it('shares one depth-tested light buffer and crops aircraft lights on roll-out', () => {
    const lights = model.root.children.find((o) => o instanceof Points) as Points
    const material = lights.material as ShaderMaterial
    const jet = mesh('Düsseldorf · Anflug 05L')
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(false)
    expect(material.uniforms.airframe.value).toBe(jet.matrixWorld)
    model.setDusk(true)
    const bridge = circuits.long.at(4740)
    model.update(bridge.x, bridge.z, 47)
    expect(lights.visible).toBe(true)
    const range = lights.geometry.drawRange
    const all = range.start + range.count
    const vertices = lights.geometry.getAttribute('position')
    expect(all).toBe(vertices.count)
    model.update(bridge.x, bridge.z, 150)
    const fixed = range.start + range.count
    expect(range.start).toBe(4)
    expect(all - fixed).toBe(6)
    expect(vertices.getX(fixed)).toBeCloseTo(-17.68)
    expect(vertices.getX(fixed + 2)).toBeCloseTo(17.68)
    for (let i = range.start; i < fixed; i++) {
      expect(vertices.getY(i)).toBeCloseTo(7.35)
      expect((vertices.getX(i) + 1248.75) / (vertices.getZ(i) + 6151.56)).toBeCloseTo(
        -1675.46 / 1273.7,
        4,
      )
    }
    model.update(-7600, -13000, 50)
    expect(model.root.visible).toBe(false)
    model.update(-2658, -3128, 60)
    model.setDusk(false)
    expect(lights.visible).toBe(false)
  })

  it('flies the 05L centreline at three degrees with a sun-relative ground shadow', () => {
    const light = new DirectionalLight()
    light.position.set(-0.88, 0.62, 0.59)
    new Group().add(light, model.root)
    const jet = mesh('Düsseldorf · Anflug 05L')
    const shadow = mesh('Anflug · Bodenschatten')
    model.update(-4000, -4060, 47)
    expect(jet.visible).toBe(true)
    const p = jet.position.clone()
    const dx = p.x + 1248.75,
      dz = p.z + 6151.56
    expect(dx / dz).toBeCloseTo(-1675.46 / 1273.7, 4)
    model.update(-4000, -4060, 48)
    const delta = jet.position.clone().sub(p)
    expect(Math.hypot(delta.x, delta.z)).toBeCloseTo(70, 4)
    expect(-delta.y / 70).toBeCloseTo(Math.tan(Math.PI / 60), 5)
    model.update(p.x + (0.88 * (p.y - 6.15)) / 0.62, p.z - (0.59 * (p.y - 6.15)) / 0.62, 47)
    expect(shadow.visible).toBe(true)
    expect(shadow.geometry.getAttribute('position').getY(0)).toBeCloseTo(6.195)
    model.setDusk(true)
    expect(shadow.visible).toBe(false)
    model.setDusk(false)
    model.update(p.x, p.z, 150)
    expect(jet.visible || shadow.visible).toBe(false)
    model.update(p.x, p.z, 47 + 233)
    expect(jet.position.equals(p)).toBe(true)
  })

  it('detaches and releases each shared resource exactly once', () => {
    const parent = new Group().add(model.root)
    const resources = new Set<{ dispose(): void }>()
    for (const child of model.root.children) {
      const { geometry, material } = child as Mesh
      resources.add(geometry)
      for (const m of [material].flat()) resources.add(m)
    }
    const calls = [...resources].map((resource) => vi.spyOn(resource, 'dispose'))
    model.dispose()
    model.dispose()
    expect(parent.children).toHaveLength(0)
    expect(model.root.children).toHaveLength(0)
    for (const call of calls) expect(call).toHaveBeenCalledTimes(1)
  })
})
