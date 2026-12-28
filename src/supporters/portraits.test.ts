import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import {
  BoxGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  ShaderLib,
  Texture,
  type WebGLRenderer,
  type MeshDepthMaterial,
  type MeshStandardMaterial,
  type Object3D,
  type BufferGeometry,
  type InstancedBufferAttribute,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import * as geography from '../long-course'
import { fanSpots } from '../messe'
import { createNorthWalks } from '../north-walks'
import { unpack, type Face } from '../portraits/library'
import { bone, cap, shoulder, sideOffset } from '../promenade-people/rig'
import { fabric } from '../promenade-people/wardrobe'
import { Path } from '../world/path'
import { createSupporters } from './index'
import { grip, matchKit } from './kit'
import { kits, printAtlas } from './print'

const road = new Path(geography.route)
const ground = () => 4
function library(): Face[] {
  return Array.from({ length: 8 }, () => ({
    geometry: new BoxGeometry(),
    reference: new Color(0xe4bba1),
    map: new Texture<ImageBitmap>(),
  }))
}
function portraits(root: Object3D) {
  const heads: InstancedMesh[] = []
  root.traverse((node) => {
    if (node instanceof InstancedMesh && node.geometry.hasAttribute('actor')) heads.push(node)
  })
  return heads
}
function count(heads: InstancedMesh[]) {
  return heads.reduce((n, mesh) => n + mesh.count, 0)
}
function faceRows(root: Object3D) {
  const rows = new Map<number, Matrix4>()
  for (const mesh of portraits(root)) {
    const actor = mesh.geometry.getAttribute('actor')
    for (let i = 0; i < mesh.count; i++) {
      const m = new Matrix4()
      mesh.getMatrixAt(i, m)
      const row = actor.getX(i)
      expect(rows.has(row)).toBe(false)
      rows.set(row, m)
    }
  }
  return rows
}
function hasPart(geometry: BufferGeometry, joint: number, pigment?: number) {
  const binding = geometry.getAttribute('figureJoints')
  for (let i = 0; i < binding.count; i++) {
    if (binding.getX(i) === joint && (pigment === undefined || binding.getW(i) === pigment)) return true
  }
  return false
}

describe('Stockum · RHP1', () => {
  it('keeps the portrait collar and the supporter kit in separate shader channels', () => {
    const group = createSupporters(geography, ground, library())
    try {
      const face = portraits(group.root)[0].material as MeshStandardMaterial
      const program = { ...ShaderLib.standard, uniforms: {} }
      face.onBeforeCompile(program as Parameters<typeof face.onBeforeCompile>[0], {} as WebGLRenderer)
      for (const stage of [program.vertexShader, program.fragmentShader]) {
        const varyings = [...stage.matchAll(/\bvarying\s+\w+\s+(\w+)\s*;/g)].map((m) => m[1])
        expect(varyings.filter((name) => name === 'vSkin')).toHaveLength(1)
        expect(varyings).toContain('vFanKit')
      }
      expect(program.fragmentShader).toContain('mod(vFanKit,2.)')
      expect(program.fragmentShader).toContain('vSkin.a')
    } finally {
      group.dispose()
    }
  })

  it('keeps facial landmarks, cap and glasses in the middle distance without a second face', () => {
    for (const kit of kits) {
      const m = matchKit(kit, 1)
      expect(hasPart(m, bone.head, fabric.skin)).toBe(true)
      expect(hasPart(m, bone.head, fabric.lip)).toBe(true)
      if (kit === 'home') expect(hasPart(m, cap)).toBe(true)
      if (kit === 'retro' || kit === 'home' || kit === 'away')
        expect(hasPart(m, bone.glasses, fabric.lens)).toBe(true)
      expect(m.index!.count / 3).toBeLessThan(1600)
      m.dispose()
    }
  })

  it('meets both sides of the trouser leg at the same seam across detail levels', () => {
    for (const detail of [1, 2] as const) {
      const model = matchKit('home', detail, detail === 2)
      const { position: p, figureJoints: b } = model.attributes
      const seam = [new Set<string>(), new Set<string>()]
      for (let i = 0; i < p.count; i++) {
        if (Math.abs(p.getY(i) + 0.347) > 1e-5 || p.getX(i) >= 0) continue
        if (b.getW(i) !== fabric.trouser && b.getW(i) !== fabric.calf) continue
        const side = b.getW(i) === fabric.trouser ? 0 : 1
        seam[side].add([p.getX(i), p.getZ(i)].map((x) => x.toFixed(5)).join())
      }
      expect(seam[0].size).toBeGreaterThan(4)
      expect(seam[1]).toEqual(seam[0])
      model.dispose()
    }
  })

  it('keeps the ends of the sunglasses inside the long hair at the ears', () => {
    const model = matchKit('away', 2, true)
    const { position: p, figureJoints: b } = model.attributes
    const tips = new Set<number>()
    for (let i = 0; i < p.count; i++) {
      if (b.getX(i) !== bone.glasses || b.getW(i) !== fabric.frame || -p.getZ(i) > 0.03) continue
      expect(Math.abs(p.getX(i))).toBeLessThan(0.075)
      tips.add(Math.sign(p.getX(i)))
    }
    expect(tips.size).toBe(2)
    model.dispose()
  })

  it('uses the existing cloth atlas for the cap badge and releases its pixels after upload', () => {
    const model = matchKit('home', 2, true)
    const { uv, figureJoints: b } = model.attributes
    const map = printAtlas()
    let red = 0,
      cream = 0
    for (let i = 0; i < uv.count; i++) {
      if (b.getX(i) !== cap || b.getW(i) !== fabric.accent) continue
      const { width, height, data } = map.image
      const k = (Math.floor(uv.getY(i) * height) * width + Math.floor(uv.getX(i) * width)) * 4
      if (data![k + 1] > 200) cream++
      if (data![k + 1] < 30 && data![k] > 160) red++
    }
    expect(Math.min(red, cream)).toBeGreaterThan(0)
    map.onUpdate?.(map)
    expect(map.image.data).toBeNull()
    model.dispose()
    map.dispose()
  })

  it.each(['classic', 'terrace'] as const)('wraps all four fingers around the %s grip', (kit) => {
    const model = matchKit(kit, 2, true)
    const { position: p, figureJoints: b } = model.attributes
    for (const sign of kit === 'classic' ? [1] : [-1, 1]) {
      const joint = bone.hand + (sign > 0 ? sideOffset : 0)
      const around = new Set<number>()
      for (let i = 0; i < p.count; i++) {
        if (b.getX(i) !== joint || Math.abs(p.getY(i) + 0.157) > 0.008) continue
        if (sign * p.getX(i) < shoulder - 0.022) around.add(Math.round(-p.getZ(i) / 0.018 + 1.5))
      }
      for (const digit of [0, 1, 2, 3]) expect(around.has(digit)).toBe(true)
    }
    model.dispose()
  })

  it.each(['retro', 'away'] as const)(
    'tucks both %s scarf ends under the wrap above the collar',
    (kit) => {
      const model = matchKit(kit, 2, true)
      const p = model.getAttribute('position'),
        b = model.getAttribute('figureJoints')
      let left = 0,
        right = 0
      for (let i = 0; i < p.count; i++) {
        if (b.getX(i) !== bone.spine || b.getY(i) !== grip || b.getZ(i) !== 0) continue
        const x = p.getX(i),
          depth = -p.getZ(i)
        expect((x / 0.12) ** 2 + ((depth - 0.019) / 0.108) ** 2).toBeLessThan(1)
        if (x < 0) left++
        else right++
      }
      expect(Math.min(left, right)).toBeGreaterThan(0)
      model.dispose()
    },
  )

  it('uses the same radial neck normals through the inner edge of all five collars', () => {
    for (const kit of ['retro', 'away', 'home', 'classic', 'terrace'] as const) {
      const model = matchKit(kit, 2, true)
      const p = model.getAttribute('position'),
        b = model.getAttribute('figureJoints'),
        n = model.getAttribute('normal')
      let seam = 0
      for (let i = 0; i < p.count; i++) {
        if (b.getX(i) !== bone.spine || b.getY(i) !== bone.head || Math.abs(p.getY(i) - 0.534) > 1e-5)
          continue
        expect(Math.abs(n.getY(i))).toBeLessThan(0.2)
        const weight = (0.534 - 0.495) / 0.085
        expect(b.getZ(i)).toBeCloseTo(weight * weight * (3 - 2 * weight), 5)
        seam++
      }
      expect(seam).toBeGreaterThan(24)
      model.dispose()
    }
  })

  it.each([true, false])(
    'shares only static data with the north walks, fans disposed first = %s',
    (fansFirst) => {
      const faces = library()
      const released = vi.fn()
      for (const { geometry, map } of faces) {
        geometry.addEventListener('dispose', released)
        map.addEventListener('dispose', released)
      }
      const fans = createSupporters(geography, ground, faces)
      const people = createNorthWalks(geography, ground, faces)
      const a = portraits(fans.root),
        b = portraits(people.root)
      expect(a).toHaveLength(8)
      expect(b).toHaveLength(8)
      for (const [i, face] of faces.entries()) {
        expect(face.geometry.hasAttribute('actor')).toBe(false)
        for (const mesh of [a[i], b[i]]) {
          expect(mesh.geometry.index).toBe(face.geometry.index)
          for (const [key, attr] of Object.entries(face.geometry.attributes))
            expect(mesh.geometry.getAttribute(key)).toBe(attr)
          expect((mesh.material as MeshStandardMaterial).map).toBe(face.map)
          expect((mesh.customDepthMaterial as MeshDepthMaterial).map).toBe(face.map)
        }
        expect(a[i].instanceMatrix).not.toBe(b[i].instanceMatrix)
        expect(a[i].geometry.getAttribute('actor')).not.toBe(b[i].geometry.getAttribute('actor'))
      }
      const arena = road.at(1885),
        walk = road.at(151)
      fans.update(arena.x, arena.z, 1.3)
      const rows = () => a.map((m) => Array.from(m.geometry.getAttribute('actor').array))
      const snapshot = rows()
      people.update(walk.x, walk.z, 3)
      expect(count(a)).toBe(3)
      expect(count(b)).toBeGreaterThan(0)
      expect(rows()).toEqual(snapshot)
      const [first, other, spot] = fansFirst ? [fans, people, walk] : [people, fans, arena]
      first.dispose()
      first.dispose()
      expect(released).not.toHaveBeenCalled()
      other.update(spot.x, spot.z, 4)
      expect(faceRows(other.root).size).toBeGreaterThan(0)
      other.dispose()
      other.dispose()
      expect(released).toHaveBeenCalledTimes(16)
    },
  )

  it('matches exactly one head to each close body and retains built-in heads farther away', () => {
    const fans = createSupporters(geography, ground, library())
    const kits = new Set<string>()
    for (const { x, z } of fanSpots) {
      fans.update(x, z, 2.4)
      const rows = faceRows(fans.root)
      expect(rows.size).toBeGreaterThanOrEqual(2)
      expect(rows.size).toBeLessThanOrEqual(6)
      for (const mesh of fans.root.children) {
        if (
          !(mesh instanceof InstancedMesh) ||
          !mesh.visible ||
          !mesh.geometry.hasAttribute('personInfo')
        )
          continue
        const near = mesh.name.includes('LOD0')
        expect(hasPart(mesh.geometry, bone.head, fabric.skin)).toBe(!near)
        if (near) {
          kits.add(mesh.name)
          expect(hasPart(mesh.geometry, bone.spine, fabric.skin)).toBe(true)
          if (mesh.name.includes('home')) expect(hasPart(mesh.geometry, cap)).toBe(true)
        }
        for (let i = 0; i < mesh.count; i++) {
          const index = mesh.geometry.getAttribute('personInfo').getX(i)
          const m = new Matrix4()
          mesh.getMatrixAt(i, m)
          if (near) expect(rows.get(index)).toEqual(m)
          else expect(rows.has(index)).toBe(false)
          rows.delete(index)
        }
      }
      expect(rows.size).toBe(0)
    }
    expect(kits.size).toBe(5)
    fans.update(0, 0, 45)
    expect(count(portraits(fans.root))).toBe(0)
    fans.dispose()
  })

  it('keeps the original heads if any page is missing', () => {
    const pages = library()
    pages.pop()
    const stage = createSupporters(geography, ground, pages)
    const p = road.at(1885)
    stage.update(p.x, p.z, 1)
    expect(portraits(stage.root)).toHaveLength(0)
    for (const m of stage.root.children) {
      if (m instanceof InstancedMesh) expect(hasPart(m.geometry, bone.head, fabric.skin)).toBe(true)
    }
    stage.dispose()
  })

  it('seeks to the same expressions and identities after a detail change or another pass', () => {
    const stage = createSupporters(geography, ground, library())
    const heads = portraits(stage.root)
    function frame(s: number, t: number) {
      const p = road.at(s)
      stage.update(p.x, p.z, t)
      return heads.map((mesh) => {
        const actor = mesh.geometry.getAttribute('actor')
        return Array.from({ length: mesh.count }, (_, i) => [
          actor.getY(i),
          actor.getZ(i),
          actor.getW(i),
        ])
      })
    }
    const initial = frame(1885, 1.3)
    expect(initial.flat()).toHaveLength(3)
    expect(frame(1885, 2.4)).not.toEqual(initial)
    expect(frame(34195, 1.3)).toEqual(initial)
    expect(frame(1913, 1.3).flat()).toHaveLength(0)
    frame(1782, 6)
    expect(frame(1885, 1.3)).toEqual(initial)
    const versions = () =>
      heads.map((m) => [
        (m.geometry.getAttribute('actor') as InstancedBufferAttribute).version,
        m.instanceMatrix.version,
      ])
    const uploads = versions()
    frame(1940, 8)
    frame(151, 12)
    expect(versions()).toEqual(uploads)
    stage.dispose()
  })

  const cache = process.env.PORTRAITS_CACHE
  it.skipIf(!cache)('bounds draw cost on both passes with the local eight-page library', () => {
    const pages = unpack(gunzipSync(readFileSync(cache + '/heads.bin')))
    const faces = pages.map(({ geometry, reference }) => ({
      geometry,
      reference,
      map: new Texture<ImageBitmap>(),
    }))
    const stage = createSupporters(geography, ground, faces)
    const heads = portraits(stage.root)
    let peak = 0,
      calls = 0,
      close = 0
    for (const start of [1580, 33900]) {
      let seen = 0
      for (let i = 0; i < 620; i++) {
        const p = road.at(start + i)
        stage.update(p.x, p.z, i / 9)
        let triangles = 0,
          draws = 0
        for (const mesh of stage.root.children) {
          if (!(mesh instanceof Mesh) || !mesh.visible) continue
          draws++
          triangles +=
            mesh instanceof InstancedMesh
              ? (mesh.count * mesh.geometry.index!.count) / 3
              : mesh.geometry.drawRange.count / 3
        }
        calls = Math.max(calls, draws)
        peak = Math.max(peak, triangles)
        seen = Math.max(seen, count(heads))
      }
      expect(seen).toBeGreaterThanOrEqual(3)
      close = Math.max(close, seen)
    }
    expect(close).toBeLessThanOrEqual(6)
    expect(calls).toBeLessThanOrEqual(16)
    expect(peak).toBeLessThan(180000)
    stage.dispose()
  })
})
