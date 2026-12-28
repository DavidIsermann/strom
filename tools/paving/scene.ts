import { DefaultLoadingManager } from 'three'
import { createWorld, stock, type CameraView, type WorldOptions } from '../../src/world/renderer'

// Wait for the actual texture decodes, including a change of environment.
let ready = Promise.resolve()
DefaultLoadingManager.onStart = () => {
  ready = new Promise<void>((resolve) => {
    DefaultLoadingManager.onLoad = resolve
  })
}

export async function init(canvas: HTMLCanvasElement, camera: CameraView) {
  let options: WorldOptions = { route: 'city', light: 'day', quality: 'high', camera, rider: stock }
  const world = await createWorld(canvas, options)
  const gl = canvas.getContext('webgl2')!

  function draw(distanceM: number) {
    // Reset the chase filter so even adjacent stations are independent.
    world.setOptions({ ...options, camera: camera === 'wide' ? 'cockpit' : 'wide' })
    world.setOptions(options)
    world.draw(1000, { distanceM, speedMps: 0, cadenceRpm: 0, effort: 0, moving: false })
  }

  function sample(s: number) {
    draw(s)
    const w = Math.floor(canvas.width / 2),
      h = Math.floor(canvas.height / 5)
    const pixels = new Uint8Array(4 * w * h)
    gl.readPixels(Math.floor(w / 2), 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }

  return {
    async change(light: WorldOptions['light']) {
      options = { ...options, light }
      world.setOptions(options)
      await ready
    },
    picture(distanceM: number) {
      draw(distanceM)
      console.log(options.light, distanceM, JSON.stringify(world.stats))
      return canvas.toDataURL().split(',')[1]
    },
    stability() {
      const first = sample(-0.00025),
        next = sample(0.00025),
        pause = sample(0.00025)
      let delta = 0
      for (let i = 0; i < next.length; i++) {
        if (next[i] !== pause[i]) throw new Error('Stationary paving changed')
        delta += Math.abs(first[i] - next[i])
      }
      const mean = delta / (next.length * 0.75)
      console.log('Mean RGB change over 0.5 mm at lap seam', mean.toFixed(3))
      if (mean > 2) throw new Error('Texture phase jump over lap seam')
    },
    dispose: world.dispose,
  }
}
