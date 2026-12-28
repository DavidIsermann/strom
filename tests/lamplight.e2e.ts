import { expect, test } from '@playwright/test'
import { shader } from '../src/world/lamplight'

test('the actual fragment shader lights only the path-facing side of a wall', async ({ page }) => {
  const values = await page.evaluate((source) => {
    // All four pixels sample the same light and the same relief normal. The
    // surface faces away, across, towards the lamp and up (like the pavement).
    const tile = document.createElement('canvas')
    tile.width = 4
    tile.height = 1
    const gl = tile.getContext('webgl2', { antialias: false })!
    const program = gl.createProgram()!
    function attach(type: number, body: string) {
      const part = gl.createShader(type)!
      gl.shaderSource(part, '#version 300 es\nprecision highp float;\n' + body)
      gl.compileShader(part)
      if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part)!)
      gl.attachShader(program, part)
      gl.deleteShader(part)
    }
    attach(
      gl.VERTEX_SHADER,
      `
      void main() {
        vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(p, 0., 1.);
      }`,
    )
    attach(
      gl.FRAGMENT_SHADER,
      `
      uniform vec3 cameraPosition;
      ${source}
      out vec4 result;
      void main() {
        vec3 n = vec3(1.,0.,0.);
        vec3 facing = gl_FragCoord.x < 1. ? -n :
                      gl_FragCoord.x < 2. ? vec3(0.,0.,1.) :
                      gl_FragCoord.x < 3. ? n : vec3(0.,1.,0.);
        result = vec4(lightOnPath(vec3(1.,0.,1.), n, facing) * .5, 1.);
      }`,
    )
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
    gl.useProgram(program)
    function tex(unit: number, name: string, data: number[]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(data))
      gl.uniform1i(gl.getUniformLocation(program, name), unit)
    }
    tex(0, 'lampCells', [1, 0, 0, 0])
    tex(1, 'lampList', [2, 4, 1, 0])
    gl.uniform4f(gl.getUniformLocation(program, 'lampGrid'), 0, 0, 1, 1)
    gl.disable(gl.DITHER)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const rgba = new Uint8Array(16)
    gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    if (gl.getError() !== gl.NO_ERROR) throw Error('Could not render the lighting sample')
    return [rgba[0], rgba[4], rgba[8], rgba[12]]
  }, shader)
  const [away, grazing, facing, path] = values
  expect(away).toBe(0)
  expect(facing).toBeGreaterThan(100)
  expect(Math.abs(grazing - facing / 2)).toBeLessThan(1)
  expect(path).toBe(facing)
})
