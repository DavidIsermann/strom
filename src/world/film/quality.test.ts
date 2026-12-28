import * as THREE from 'three'
import { expect, it } from 'vitest'
import { createFilm } from '.'
import type { Quality } from '../sky'

function studio(available: boolean) {
  let target: THREE.WebGLRenderTarget | null = null
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const bike = new THREE.Mesh()
  const light = new THREE.DirectionalLight()
  scene.add(light)
  const commands: string[] = []
  function record(verb: string, pass: THREE.Scene) {
    if (pass === scene) commands.push(verb + ' scene')
    else if (pass.children.includes(bike)) {
      expect(pass.children).toEqual([light, bike])
      commands.push(verb + (target ? ' HDR' : ' screen'))
    }
  }
  const renderer = {
    extensions: { has: () => available },
    capabilities: { maxSamples: 4 },
    getRenderTarget: () => target,
    setRenderTarget: (value: THREE.WebGLRenderTarget | null) => {
      target = value
    },
    getDrawingBufferSize: (size: THREE.Vector2) => size.set(1440, 820),
    getScissor: (rect: THREE.Vector4) => rect,
    getScissorTest: () => false,
    setScissor: () => {},
    setScissorTest: () => {},
    compileAsync: async () => {},
    compile: (pass: THREE.Scene) => record('link', pass),
    render: (pass: THREE.Scene) => record('draw', pass),
  } as unknown as THREE.WebGLRenderer
  const film = createFilm(renderer)
  return {
    prepare: (quality: Quality) => film.prepare(scene, camera, quality, [bike]),
    draw(quality: Quality) {
      film.draw(scene, camera, quality, false, false)
      expect(target).toBeNull()
      expect(light.parent).toBe(scene)
      expect(bike.parent).toBeNull()
    },
    commands,
    dispose: film.dispose,
  }
}

it.each(['auto', 'eco'] as const)(
  'compiles passing riders on each output only once, starting in %s',
  async (quality) => {
    const world = studio(true)
    const next = quality === 'eco' ? 'high' : 'eco'
    const first = quality === 'eco' ? 'screen' : 'HDR'
    const second = quality === 'eco' ? 'HDR' : 'screen'
    try {
      await world.prepare(quality)
      world.draw(quality)
      world.draw(next)
      world.draw('high')
      world.draw('auto')
      world.draw('eco')
      expect(world.commands).toEqual([
        'link ' + first,
        'draw ' + first,
        'draw scene',
        'link ' + second,
        'draw scene',
        'draw scene',
        'draw scene',
        'draw scene',
      ])
    } finally {
      world.dispose()
    }
  },
)

it('shares direct output for all settings when floating point colour is unavailable', async () => {
  const world = studio(false)
  try {
    await world.prepare('auto')
    world.draw('eco')
    world.draw('high')
    expect(world.commands).toEqual(['link screen', 'draw screen', 'draw scene', 'draw scene'])
  } finally {
    world.dispose()
  }
})
