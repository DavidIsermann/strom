import { describe, expect, it, vi } from 'vitest'
import {
  Box3,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  ShaderLib,
  Vector3,
  type IUniform,
  type WebGLRenderer,
} from 'three'
import { circuits } from '../world/course'
import { lamplight } from '../world/lamplight'
import { leftClearance } from '../world/rideCamera'
import { createTraditionsbus, traditionsbusDimensions as bus } from './index'
import { finish } from './fabric'
import { sheet } from './lettering'

const make = () => {
  const model = createTraditionsbus()
  const part = <M extends Mesh>(name: string) =>
    model.root.getObjectByName('Traditionsbus · ' + name) as M
  return {
    ...model,
    body: part<Mesh>('Karosserie'),
    glass: part<Mesh>('Fenster'),
    contact: part<Mesh>('Kontaktschatten'),
    wheels: part<InstancedMesh>('Räder'),
    doors: part<InstancedMesh>('Falttüren'),
    doorGlass: part<InstancedMesh>('Türfenster'),
  }
}
const point = new Vector3(),
  pose = new Matrix4()

describe('Büssing DE for line 218', () => {
  it('keeps the documented size, origin and wheel contact', () => {
    const { body, wheels, doors } = make()
    const box = new Box3().setFromBufferAttribute(body.geometry.attributes.position as never)
    expect(Math.abs(box.max.z - box.min.z - bus.length)).toBeLessThan(0.025)
    expect(box.max.y).toBeCloseTo(4.04, 3)
    expect(box.max.x).toBeCloseTo(bus.mirrorReach, 2)
    expect(bus.frontOverhang + bus.wheelbase + bus.rearOverhang).toBeCloseTo(bus.length, 6)
    // Only the mirrors exceed the 2.50 m body, including lips and lamps.
    const p = body.geometry.attributes.position
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getX(i)) > 1.275) {
        expect(p.getY(i)).toBeGreaterThan(1.75)
        expect(p.getZ(i)).toBeLessThan(-5.2)
      }
    doors.computeBoundingBox()
    expect(doors.boundingBox!.max.x).toBeLessThan(1.275)
    wheels.computeBoundingBox()
    expect(wheels.boundingBox!.min.y).toBeCloseTo(0, 2)
    expect(wheels.boundingBox!.min.z + wheels.boundingBox!.max.z).toBeCloseTo(0, 5)
    expect(wheels.boundingBox!.max.x).toBeLessThan(1.21)
  })

  it('stays inside the draw and triangle budget', () => {
    const { root } = make()
    let triangles = 0,
      draws = 0
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const range = Math.min(node.geometry.index!.count, node.geometry.drawRange.count)
      triangles += (range / 3) * (node instanceof InstancedMesh ? node.count : 1)
      draws += 1 + Number(node.castShadow)
      expect(Array.isArray(node.material)).toBe(false)
    })
    expect(draws).toBe(7)
    expect(triangles).toBeGreaterThan(15000)
    expect(triangles).toBeLessThan(22000)
  })

  it('has finite unit normals that agree with every visible face', () => {
    const { body, glass, wheels, doors, doorGlass } = make()
    const a = new Vector3(),
      b = new Vector3(),
      n = new Vector3(),
      sum = new Vector3()
    for (const { geometry } of [body, glass, wheels, doors, doorGlass]) {
      const { position, normal } = geometry.attributes
      const index = geometry.index!
      let wrong = 0,
        unit = 0
      for (let i = 0; i < normal.count; i++)
        if (!(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-4)) unit++
      for (let i = 0; i < index.count; i += 3) {
        const [u, v, w] = [0, 1, 2].map((k) => index.getX(i + k))
        point.fromBufferAttribute(position, u)
        a.fromBufferAttribute(position, v).sub(point)
        b.fromBufferAttribute(position, w).sub(point)
        sum.set(0, 0, 0)
        for (const k of [u, v, w]) sum.add(n.fromBufferAttribute(normal, k))
        if (a.cross(b).dot(sum) < 0 || a.lengthSq() === 0) wrong++
      }
      expect([unit, wrong]).toEqual([0, 0])
    }
  })

  it('shows glass, the driver and closed sheet where the photographs do', () => {
    const { body, glass } = make()
    const ray = new Raycaster()
    const kind = body.geometry.attributes.finish
    const first = (origin: Vector3, direction: Vector3, mesh: Mesh) => {
      ray.set(origin, direction)
      return ray
        .intersectObject(mesh)
        .find(({ face }) => mesh !== glass || face!.normal.dot(direction) < 0)
    }
    const side = new Vector3(1, 0, 0),
      ahead = new Vector3(0, 0, 1)
    // Closed panels on the driver's side sit at the outer skin.
    for (const [y, z] of [
      [2.7, -4.4],
      [2.7, 0],
      [2.7, 5],
      [1.4, -4.4],
      [0.6, -0.6],
      [0.6, 1.5],
      [1.45, 3.7],
      [3.05, 2.4],
    ])
      expect(first(new Vector3(-3, y, z), side, body)!.distance).toBeLessThan(1.83)
    // Openings contain a pane and let the eye reach the cabin behind it.
    for (const [y, z] of [
      [1.9, -4.6],
      [1.9, -2.8],
      [1.9, -1.3],
      [1.9, 3.9],
      [3.5, -4.1],
      [3.5, -1.2],
      [3.5, 4.8],
    ]) {
      const origin = new Vector3(-3, y, z)
      expect(first(origin, side, glass)!.distance).toBeLessThan(1.87)
      expect(first(origin, side, body)?.distance ?? 9).toBeGreaterThan(1.9)
    }
    for (const x of [-0.7, 0.5])
      for (const y of [2.05, 3.62]) {
        const origin = new Vector3(x, y, -8)
        expect(first(origin, ahead, glass)!.distance).toBeLessThan(3.1)
        expect(first(origin, ahead, body)?.distance ?? 9).toBeGreaterThan(3.2)
      }
    // The driver faces the windscreen at a plausible eye height.
    const face = first(new Vector3(-0.68, 1.75, -8), ahead, body)!
    expect(kind.getX(face.face!.a)).toBe(finish.cabin)
    expect(face.point.z).toBeLessThan(-4.3)
    expect(face.point.z).toBeGreaterThan(-4.8)
  })

  it('prints both signs unmirrored for an oncoming rider', () => {
    const { body } = make()
    const { position, normal, uv, finish: kind } = body.geometry.attributes
    for (const [part, x0, x1, y] of [
      ['number', 0.4, 1.0, 2.9],
      ['destination', -0.7, 0.7, 2.5],
    ] as const) {
      const { left, right } = sheet[part]
      let slope = 0,
        seen = 0
      for (let i = 0; i < position.count; i++) {
        if (kind.getX(i) !== finish.sign || normal.getZ(i) > -0.8) continue
        const x = position.getX(i)
        if (x < x0 || x > x1 || Math.abs(position.getY(i) - y) > 0.2) continue
        seen++
        expect(uv.getX(i)).toBeGreaterThanOrEqual(left - 1e-6)
        expect(uv.getX(i)).toBeLessThanOrEqual(right + 1e-6)
        // The rider sees local +X on the left, where the line of text begins.
        slope += (x - (x0 + x1) / 2) * (uv.getX(i) - (left + right) / 2)
      }
      expect(seen).toBeGreaterThan(8)
      expect(slope).toBeLessThan(0)
    }
  })
})

describe('movement', () => {
  it('rolls every tyre without slip and repeats after a full turn', () => {
    const { update, wheels } = make()
    const contact = (i: number) => {
      wheels.getMatrixAt(i, pose)
      return pose.clone()
    }
    const before = [0, 1, 2, 3].map(contact)
    update(0.01, false)
    for (let i = 0; i < 4; i++) {
      const ground = new Vector3().setFromMatrixPosition(before[i]).setY(0)
      const local = ground.clone().applyMatrix4(before[i].clone().invert())
      const moved = local.applyMatrix4(contact(i)).sub(ground)
      // The bus moves towards -Z, so its lowest tread point stays on the road.
      expect(moved.z).toBeCloseTo(0.01, 5)
      expect(Math.abs(moved.x) + Math.abs(moved.y)).toBeLessThan(2e-4)
    }
    update(2 * Math.PI * bus.tyreRadius * 40000, false)
    contact(1).elements.forEach((value, k) => expect(value).toBeCloseTo(before[1].elements[k], 5))
  })

  it('folds only the front door and keeps its guided edges in the frame', () => {
    const { update, doors, doorGlass } = make()
    const middle = Array.from({ length: 4 }, (_, i) => (doors.getMatrixAt(i + 4, pose), pose.clone()))
    const { x, z, width } = bus.frontDoor
    const half = width / 8
    for (const open of [0, 0.13, 0.5, 0.86, 1]) {
      update(0, false, open)
      const edges = Array.from({ length: 4 }, (_, i) => {
        doors.getMatrixAt(i, pose)
        expect(pose.determinant()).toBeCloseTo(1, 6)
        return [half, -half]
          .map((d) => new Vector3(d, 0, 0).applyMatrix4(pose))
          .sort((a, b) => a.z - b.z)
      })
      // Hinges at the jambs do not move. Leaves of one pair remain connected.
      const all = edges.flat()
      expect(
        Math.min(...all.map((q) => Math.abs(q.z - (z - width / 2)) + Math.abs(q.x - x))),
      ).toBeLessThan(1e-6)
      expect(
        Math.min(...all.map((q) => Math.abs(q.z - (z + width / 2)) + Math.abs(q.x - x))),
      ).toBeLessThan(1e-6)
      for (const [a, b] of [
        [0, 1],
        [2, 3],
      ])
        expect(Math.min(...edges[a].flatMap((p) => edges[b].map((q) => p.distanceTo(q))))).toBeLessThan(
          1e-6,
        )
      for (const q of all) expect(q.x).toBeLessThanOrEqual(x + 1e-6)
    }
    // Fully open, the two folded pairs leave more than 1.1 m between them.
    const spans = [0, 1, 2, 3].map((i) => {
      doors.getMatrixAt(i, pose)
      return new Vector3().setFromMatrixPosition(pose).z
    })
    expect(spans[3] - spans[1]).toBeGreaterThan(1.1)
    middle.forEach((m, i) => {
      doors.getMatrixAt(i + 4, pose)
      expect(pose.equals(m)).toBe(true)
    })
    expect(doorGlass.instanceMatrix).toBe(doors.instanceMatrix)
  })

  it('touches GPU buffers only when a pose changes', () => {
    const { update, wheels, doors } = make()
    const versions = () => [wheels.instanceMatrix.version, doors.instanceMatrix.version]
    update(3, false, 0)
    const start = versions()
    update(3, true, 0)
    expect(versions()).toEqual(start)
    update(4, true)
    expect(versions()).toEqual([start[0] + 1, start[1]])
    update(4, true, 7)
    expect(versions()).toEqual([start[0] + 1, start[1] + 1])
    update(4, true, 1)
    expect(versions()).toEqual([start[0] + 1, start[1] + 1])
  })
})

describe('light and lifetime', () => {
  function compile(material: MeshStandardMaterial) {
    const shader = {
      uniforms: {} as Record<string, IUniform>,
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    }
    material.onBeforeCompile(shader as never, {} as WebGLRenderer)
    return shader
  }
  it('switches all lamps with one uniform and joins the path lighting', () => {
    const { root, body, glass, update } = make()
    const material = body.material as MeshStandardMaterial
    const lamps = lamplight([{ root }], new Group())
    const coach = compile(material),
      pane = compile(glass.material as MeshStandardMaterial)
    for (const { vertexShader, fragmentShader } of [coach, pane]) {
      expect(vertexShader).toContain('vFinish = finish;')
      expect(fragmentShader).toContain('uniform float busDusk;')
      expect(fragmentShader).toContain('#include <opaque_fragment>')
    }
    expect(coach.fragmentShader).toContain('float roughnessFactor = inside')
    expect(coach.fragmentShader).toContain('float metalnessFactor = coat==2')
    expect(coach.fragmentShader).toContain('lightOnPath(')
    expect(pane.fragmentShader).not.toContain('#include <premultiplied_alpha_fragment>')
    expect(coach.uniforms.busDusk).toBe(pane.uniforms.busDusk)
    update(0, true)
    expect(coach.uniforms.busDusk.value).toBe(1)
    update(0, false)
    expect(coach.uniforms.busDusk.value).toBe(0)
    lamps.dispose()
  })

  it('casts one closed low-poly hull from inside the sheet', () => {
    const { contact, body, wheels } = make()
    const { geometry } = contact
    expect([body.castShadow, wheels.castShadow, contact.castShadow]).toEqual([false, false, true])
    const visible = geometry.drawRange.count
    contact.onBeforeShadow(...([] as unknown as Parameters<Mesh['onBeforeShadow']>))
    const { start, count } = geometry.drawRange
    expect(start).toBe(visible)
    expect(count).toBe(geometry.index!.count - visible)
    const edges = new Map<string, number>()
    for (let i = start; i < start + count; i += 3) {
      const t = [0, 1, 2].map((k) => geometry.index!.getX(i + k))
      t.forEach((a, k) => {
        const key = a + ',' + t[(k + 1) % 3]
        edges.set(key, (edges.get(key) ?? 0) + 1)
        point.fromBufferAttribute(geometry.attributes.position, a)
        expect(Math.abs(point.x)).toBeLessThan(1.15)
        expect(point.y).toBeLessThan(3.84)
      })
    }
    for (const [key, uses] of edges) {
      expect(uses).toBe(1)
      expect(edges.get(key.split(',').reverse().join(','))).toBe(1)
    }
    contact.onAfterShadow(...([] as unknown as Parameters<Mesh['onAfterShadow']>))
    expect(geometry.drawRange).toEqual({ start: 0, count: visible })
  })

  it('releases every resource once and leaves its parent', () => {
    const { root, dispose } = make()
    const parent = new Group().add(root)
    const release = vi.fn()
    const resources = new Set<{ addEventListener(type: 'dispose', listener: () => void): void }>()
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      resources.add(node.geometry).add(node.material)
      if (node instanceof InstancedMesh) resources.add(node as never)
      if (node.material.map) resources.add(node.material.map)
    })
    for (const resource of resources) resource.addEventListener('dispose', release)
    dispose()
    dispose()
    // Six geometries, three materials, three instance sets and one sign sheet.
    expect(resources.size).toBe(13)
    expect(release).toHaveBeenCalledTimes(13)
    expect(parent.children).toHaveLength(0)
  })
})

it('fits the oncoming lane at the Havelchaussee stop beside rider and side camera', () => {
  const course = circuits.havel
  const stop = 8796
  // Road edge 5.80 m left of the riding line, as documented by havel-course.
  const lane = 4.2
  expect(lane + bus.width / 2).toBeLessThan(5.8 - 0.3)
  for (let s = stop - 40; s <= stop + 40; s += 2) {
    const p = course.at(s)
    const centre = { x: p.x + p.dz * lane, z: p.z - p.dx * lane }
    // Nearest corner of a straight 11.17 m body on the gently curved lane.
    for (const f of [-bus.length / 2, 0, bus.length / 2]) {
      const q = course.at(s + f)
      const x = centre.x + p.dx * f,
        z = centre.z + p.dz * f
      const lateral = (x - q.x) * q.dz - (z - q.z) * q.dx
      expect(lateral - bus.width / 2 - leftClearance(course, s + f)).toBeGreaterThan(0.45)
      expect(lateral - bus.mirrorReach - leftClearance(course, s + f)).toBeGreaterThan(0.25)
    }
  }
})
