// Make sure headless Chrome really renders before constructing a full world.
import { launchReview } from './review.mjs'
import { captureError } from './diagnostics.mjs'

const browser = await launchReview({
  channel: process.env.CHROME ?? 'chrome',
  headless: true,
  args: ['--enable-gpu', '--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 96, height: 96 } })
  const errors = []
  page.on('console', (m) => captureError(errors, m))
  const result = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const gl = canvas.getContext('webgl2')
    if (!gl) throw Error('WebGL 2 unavailable')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const device = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    const pixel = new Uint8Array(4)
    for (let i = 0; i < 6; i++) {
      gl.clearColor(i % 2, 1, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.readPixels(47, 47, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      if (
        gl.getError() ||
        gl.isContextLost() ||
        pixel[0] !== (i % 2) * 255 ||
        pixel[1] !== 255 ||
        pixel[2] !== 0 ||
        pixel[3] !== 255
      )
        throw Error('Invalid WebGL pixel')
    }
    return {
      device,
      maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      hdr: !!gl.getExtension('EXT_color_buffer_float'),
    }
  })
  console.log(JSON.stringify({ chrome: browser.version(), ...result, errors }))
  if (errors.length || !result.hdr || result.maxTexture < 4096)
    throw Error('WebGL capability test failed')
  if (process.env.SOFTWARE === '1') {
    if (!/swiftshader/i.test(result.device)) throw Error('Expected SwiftShader')
  } else if (process.env.STROM_VULKAN === '1') {
    if (!/vulkan/i.test(result.device) || /swiftshader|llvmpipe|lavapipe/i.test(result.device))
      throw Error('Expected hardware Vulkan')
  }
} finally {
  await browser.close()
}
