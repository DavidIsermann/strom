import { createWorld, stock } from '../../src/world/renderer'

window.start = async () => {
  const options = { route: 'long', light: 'day', quality: 'auto', camera: 'chase', rider: stock }
  const world = await createWorld(document.querySelector('canvas'), options)
  let clock = 0
  window.draw = ([name, distanceM, seconds, camera]) => {
    if (name === 'begegnung') window.meeting(seconds - distanceM / 7)
    window.seconds = seconds
    window.prime(distanceM, seconds - 0.6)
    window.cost = { calls: 0, triangles: 0 }
    world.setOptions({ ...options, camera })
    world.draw((clock += 1000), {
      distanceM,
      speedMps: 7,
      effort: 0.52,
      cadenceRpm: 82,
      moving: true,
    })
    return window.cost
  }
  window.release = world.dispose
}
