import { expect, it } from 'vitest'
import { captureError } from '../tools/rides/diagnostics.mjs'

it('catches broken GPU programs even when Chrome continues drawing and logs only warnings', () => {
  const errors = []
  function emit(message, level = 'warning') {
    captureError(errors, { text: () => message, type: () => level })
  }
  emit('Canvas2D: Multiple readback operations')
  emit('THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.')
  expect(errors).toEqual([])
  emit('THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false')
  for (let i = 0; i < 80; i++) emit('WebGL: INVALID_OPERATION: useProgram: program not valid')
  emit('WebGL2: OUT_OF_MEMORY')
  emit('Missing image', 'error')
  expect(errors).toHaveLength(4)
})
