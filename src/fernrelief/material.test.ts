import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { pageSize, X, Z } from './field'
import { makeSurface } from './material'
import type { Page } from './mesh'

afterEach(() => vi.unstubAllGlobals())

function maps(material: THREE.Material) {
  const shader = {
    uniforms: {},
    vertexShader: '',
    fragmentShader: '',
  } as THREE.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  return {
    horizon: shader.uniforms.horizonMap.value as THREE.Texture<ImageBitmap>,
    detail: shader.uniforms.detailMap.value as THREE.DataTexture,
    parcel: shader.uniforms.parcelMap.value as THREE.Texture<ImageBitmap>,
  }
}

async function setup() {
  const bitmap = vi.fn(async () => ({ close: vi.fn() }))
  vi.stubGlobal('createImageBitmap', bitmap)
  vi.stubGlobal(
    'fetch',
    async (path: string) =>
      new Response(path.endsWith('.bin') ? new Uint8Array(512 * 512 * 4) : 'image'),
  )
  const surface = await makeSurface(new AbortController().signal)
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), surface.material)
  const page: Page = { x: X, z: Z, i: 0, j: 0, photo: true, mesh }
  return { surface, bitmap, page }
}

it('keeps the shared maps alive across eviction and reloads a fresh page after a return', async () => {
  const { surface, page } = await setup()
  const { horizon, detail } = maps(surface.material)
  const dispose = vi.spyOn(horizon, 'dispose')
  horizon.onUpdate!(horizon)
  detail.onUpdate!(detail)
  expect(horizon.image.close).toHaveBeenCalledOnce()
  expect(detail.image.data).toBeNull()

  surface.update([page], X, Z, 0)
  await vi.waitFor(() => expect(page.mesh.material).not.toBe(surface.material))
  const local = maps(page.mesh.material)
  expect(local.horizon).toBe(horizon)
  expect(local.detail).toBe(detail)
  expect(local.parcel.image.close).not.toHaveBeenCalled()
  local.parcel.onUpdate!(local.parcel)
  surface.update([page], X + 2 * pageSize, Z, 1)
  expect(page.mesh.material).toBe(surface.material)
  expect(local.parcel.image.close).toHaveBeenCalledOnce()
  expect(dispose).not.toHaveBeenCalled()

  surface.update([page], X, Z, 2)
  await vi.waitFor(() => expect(page.mesh.material).not.toBe(surface.material))
  const replacement = maps(page.mesh.material).parcel
  expect(replacement).not.toBe(local.parcel)
  surface.dispose()
  expect(replacement.image.close).toHaveBeenCalledOnce()
  expect(horizon.image.close).toHaveBeenCalledOnce()
  expect(dispose).toHaveBeenCalledOnce()
})

it('closes a bitmap that finishes decoding after the scene has gone away', async () => {
  const { surface, bitmap, page } = await setup()
  const close = vi.fn()
  let complete!: () => void
  bitmap.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve({ close })
      }),
  )
  surface.update([page], X, Z, 0)
  await vi.waitFor(() => expect(bitmap).toHaveBeenCalledTimes(2))
  surface.dispose()
  complete()
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(page.mesh.material).toBe(surface.material)
})
