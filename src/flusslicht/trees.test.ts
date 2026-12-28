import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { geometry as forestGeometry } from '../grunewald/geometry'
import { model } from '../grunewald/growth'
import { materials as forestMaterials } from '../grunewald/material'
import { renderTrees } from '../nordgruen/render'
import { forestHorizon, treeGrowth } from '../trees/coverage'
import { grow } from '../trees/forms'
import { geometry } from '../trees/geometry'
import { treeMaterials } from '../trees/material'
import { progressiveTrees } from '../trees/progression'
import { port, rhine } from '../trees/transitions'
import { silhouettes } from './silhouettes'

it('uses each colour pass’s live rider and horizon, even with a shared atlas', () => {
  const atlas = new THREE.Texture()
  const main = treeMaterials(atlas, rhine.fade)
  const harbour = treeMaterials(atlas, port.fade)
  const forest = forestMaterials(new THREE.Texture())
  const layer = silhouettes(new THREE.Vector3(0, 1, 0))
  const world = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(5, -4, 0)
  const bush = grow(3)
  const shrub = model(5)
  const sources = [main.material, harbour.material, forest.surface].map((material) => {
    const shape = progressiveTrees((i, level, layout) =>
      material === forest.surface
        ? forestGeometry(shrub, i, level, layout)
        : geometry(bush, i, level, layout),
    )
    const geo = shape(material === forest.surface ? 5 : 3, 'far')
    const source = new THREE.InstancedMesh(geo, material, 1)
    world.add(source)
    return source
  })
  layer.update(world, camera)
  const cards = layer.scene.children.filter((m) => m instanceof THREE.InstancedMesh)
  expect(cards).toHaveLength(3)
  const viewers = [main.viewerTime, harbour.viewerTime, forest.viewer]
  const released = vi.fn()
  for (const [i, source] of sources.entries()) {
    const pass = cards[i].material as THREE.ShaderMaterial
    pass.addEventListener('dispose', released)
    expect(cards[i].instanceMatrix.array).toEqual(source.instanceMatrix.array)
    expect(pass.uniforms.leaves.value).toBe(source.material.map)
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '',
    }
    source.material.onBeforeCompile(
      shader as THREE.WebGLProgramParametersWithUniforms,
      { getContext: () => ({ getContextAttributes: () => null }) } as unknown as THREE.WebGLRenderer,
    )
    expect(shader.vertexShader).toContain(treeGrowth)
    const direct = shader.uniforms.viewer ?? shader.uniforms.treeViewerTime
    expect(pass.uniforms.viewer.value).toBe(direct.value)
    const ranges = shader.uniforms.ranges ?? shader.uniforms.treeTransition
    expect(pass.uniforms.ranges.value).toBe(ranges.value)
    viewers[i].set(0.13, 0.27, 8)
    expect(pass.uniforms.viewer.value.toArray()).toEqual([0.13, 0.27, 8])
    expect(pass.vertexShader).toContain(treeGrowth)
    if (source.material === forest.surface) {
      expect(pass.defines.FOREST).toBe(1)
      expect(pass.vertexShader).toContain(forestHorizon)
    } else {
      const fade = source.material === main.material ? rhine.fade : port.fade
      expect(pass.defines.FOREST).toBeUndefined()
      expect(pass.uniforms.treeHorizon.value).toBe(shader.uniforms.treeHorizon.value)
      expect(pass.uniforms.treeHorizon.value.toArray()).toEqual([fade.start, fade.end])
    }
  }
  sources[1].visible = false
  layer.update(world, camera)
  expect(cards.map((card) => card.visible)).toEqual([true, false, true])
  layer.dispose()
  expect(released).toHaveBeenCalledTimes(3)
  expect(sources.every((mesh) => mesh.instanceMatrix.count === 1)).toBe(true)
})

vi.mock('../trees/atlas', async (original) => ({
  ...(await original<typeof import('../trees/atlas')>()),
  paintAtlas: () => new THREE.Texture(),
}))

// Run the actual scalar selection from the vertex shader on the CPU.
function ownsCard(pass: THREE.ShaderMaterial, index: number, d: number) {
  const tests = pass.vertexShader.match(/bool farCard = [^;]+;\s*bool activeTree = [^;]+;/)![0]
  const owns = new Function(
    'gl_InstanceID',
    'offsets',
    'ranges',
    'd',
    tests.replaceAll('bool ', 'const ') + ' return activeTree',
  )
  return owns(index, pass.uniforms.offsets.value, pass.uniforms.ranges.value, d)
}

it('keeps one draw and one full poplar throughout both handovers', () => {
  const grove = renderTrees([{ kind: 'poplar', x: -4639, y: 7, z: -5536, height: 27 }])
  const layer = silhouettes(new THREE.Vector3(0, 1, 0))
  const world = new THREE.Scene().add(grove.root)
  const camera = new THREE.PerspectiveCamera()
  const matrix = new THREE.Matrix4()
  let width: number | undefined
  let card: THREE.BufferGeometry | undefined
  const seen = new Set<string>()
  for (const distance of [210, 180, 176, 175, 174, 160, 150, 71, 68, 67, 66, 50, 5, 120, 180]) {
    grove.update(-4639, -5536 + distance, 0)
    layer.update(world, camera)
    const visible = layer.scene.children.filter((m) => m instanceof THREE.InstancedMesh && m.visible)
    expect(visible).toHaveLength(1)
    const mesh = visible[0] as THREE.InstancedMesh
    const pass = mesh.material as THREE.ShaderMaterial
    card ??= mesh.geometry
    expect(mesh.geometry).toBe(card)
    expect(mesh.geometry.index!.count).toBe(6)
    expect(mesh.count).toBe(grove.root.children.filter((m) => m.visible).length)
    let owners = 0
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      expect(matrix.elements.slice(12, 15)).toEqual([-4639, 7, -5536])
      expect(matrix.elements[5]).toBe(27)
      const span = Math.hypot(matrix.elements[0], matrix.elements[2])
      width ??= span
      expect(span).toBeCloseTo(width, 4)
      if (ownsCard(pass, i, distance)) {
        const { x, y } = pass.uniforms.offsets.value
        seen.add(i < x ? 'far' : i < y ? 'middle' : 'near')
        owners++
      }
    }
    expect(owners).toBe(1)
    const revision = mesh.instanceMatrix.version
    grove.update(-4639, -5536 + distance + 0.1, 1)
    layer.update(world, camera)
    expect(mesh.instanceMatrix.version).toBe(revision)
  }
  expect(seen).toEqual(new Set(['near', 'middle', 'far']))
  layer.dispose()
  grove.dispose()
})

it('refreshes changed matrix runs at constant count and after a hidden frame', () => {
  const grove = renderTrees(
    [0, 5000].map((x) => ({ kind: 'poplar' as const, x, y: 5, z: 0, height: 20 })),
  )
  const layer = silhouettes(new THREE.Vector3(0, 1, 0))
  const world = new THREE.Scene().add(grove.root)
  const camera = new THREE.PerspectiveCamera()
  const frame = (x: number) => {
    grove.update(x + 30, 0, 0)
    layer.update(world, camera)
    return layer.scene.children.find((m) => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh
  }
  const mesh = frame(0)
  expect(mesh.instanceMatrix.array[12]).toBe(0)
  expect(frame(5000).instanceMatrix.array[12]).toBe(5000)
  expect(frame(2500).visible).toBe(false)
  expect(frame(0).instanceMatrix.array[12]).toBe(0)
  expect(mesh.visible).toBe(true)
  const released = vi.fn()
  mesh.addEventListener('dispose', released)
  layer.dispose()
  expect(released).toHaveBeenCalledOnce()
  grove.dispose()
})

it('packs mixed distances in a single draw and moves the segment boundaries on a cut', () => {
  const roots = [10, 65, 110, 165, 230, 250]
  const grove = renderTrees(roots.map((x) => ({ kind: 'poplar' as const, x, y: 5, z: 0, height: 20 })))
  const layer = silhouettes(new THREE.Vector3(0, 1, 0))
  const world = new THREE.Scene().add(grove.root)
  const camera = new THREE.PerspectiveCamera()
  for (const x of [0, 200, -500, 60, 0]) {
    grove.update(x, 0, 0)
    layer.update(world, camera)
    const meshes = layer.scene.children.filter((m) => m instanceof THREE.InstancedMesh)
    expect(meshes).toHaveLength(1)
    const mesh = meshes[0]
    const positions = []
    for (let i = 0; i < mesh.count; i++) {
      const root = mesh.instanceMatrix.array[i * 16 + 12]
      if (ownsCard(mesh.material as THREE.ShaderMaterial, i, Math.abs(root - x))) positions.push(root)
    }
    expect(positions.sort((a, b) => a - b)).toEqual(roots)
  }
  layer.dispose()
  grove.dispose()
})
