import { afterEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { makeMaterial } from './material'
import { rhine } from './grid'
import { createTerrain } from './index'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mockImages() {
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8Array(4) }) }),
    }),
  })
  return vi.spyOn(THREE.ImageLoader.prototype, 'loadAsync').mockResolvedValue({} as HTMLImageElement)
}

async function surface() {
  mockImages()
  const pixels = Uint8Array.of(1, 2, 3, 4)
  const material = await makeMaterial(pixels, { ...rhine, textureWidth: 1, textureHeight: 1 })
  function compile() {
    const shader = {
      uniforms: {},
      vertexShader: '',
      fragmentShader: '',
    } as THREE.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    return {
      field: shader.uniforms.terrainField.value as THREE.DataTexture,
      grass: shader.uniforms.grassMap.value as THREE.CanvasTexture,
    }
  }
  return { material, pixels, compile }
}

it('releases only the uploaded pixels and reuses the texture on shader changes', async () => {
  const { material, pixels, compile } = await surface()
  const { field, grass } = compile()
  const { source, version } = field
  const dispose = vi.spyOn(field, 'dispose')
  expect(field.image.data).toBe(pixels)
  field.onUpdate!(field)
  expect(field.image).toEqual({ width: 1, height: 1, data: null })
  expect(field.source).toBe(source)
  expect(field.version).toBe(version)
  expect(grass.image.width).toBe(512)
  grass.onUpdate!(grass)
  expect(grass.image.width).toBe(0)
  expect(compile().field).toBe(field)
  expect(dispose).not.toHaveBeenCalled()
  material.dispose()
  expect(dispose).toHaveBeenCalledOnce()
})

it('also releases sources for a discarded scene that never reached the renderer', async () => {
  const { material, compile } = await surface()
  const { field, grass } = compile()
  material.dispose()
  expect(field.image.data).toBeNull()
  expect(grass.image.width).toBe(0)
  expect(field.onUpdate).toBeNull()
})

it('cleans up other detail maps when a JPEG is missing, including a late arrival', async () => {
  let finish!: (image: HTMLImageElement) => void
  mockImages()
    .mockRejectedValueOnce(new Error('missing'))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
  const dispose = vi.spyOn(THREE.CanvasTexture.prototype, 'dispose')
  await expect(makeMaterial(new Uint8Array(4))).rejects.toThrow('grass.jpg')
  finish({} as HTMLImageElement)
  await vi.waitFor(() => expect(dispose).toHaveBeenCalledTimes(3))
})

it('overlaps JPEG requests but keeps field failure first and allocates no canvases on fallback', async () => {
  const images = mockImages().mockRejectedValueOnce(new Error('missing'))
  const canvas = vi.spyOn(document, 'createElement')
  let finish!: (response: Response) => void
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve
      }),
  )
  const terrain = createTerrain({ route: [], eastBank: [], westBank: [], bridges: [] })
  expect(images).toHaveBeenCalledTimes(4)
  await Promise.resolve()
  finish(new Response(null, { status: 404 }))
  await expect(terrain).rejects.toThrow('Missing local terrain')
  expect(canvas).not.toHaveBeenCalled()
})

it('skips both field and image requests on a cancelled start', async () => {
  const images = mockImages()
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const options = { route: [], eastBank: [], westBank: [], bridges: [] }
  const signal = AbortSignal.abort()
  await expect(createTerrain(options, signal)).rejects.toBe(signal.reason)
  expect(fetch).not.toHaveBeenCalled()
  expect(images).not.toHaveBeenCalled()
})
