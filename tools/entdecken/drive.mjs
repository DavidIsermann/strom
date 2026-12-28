import { mount } from '../../entdecken/rider'
import { createWorld } from '../../src/world/renderer'
import { kit, frame, pose, rpm, effort, formats } from '../../entdecken/frame'

export async function shoot({ route, light, distanceM, clock }, format, draft) {
  const canvas = document.querySelector('canvas')
  const world = await createWorld(canvas, { route, light, camera: 'chase', quality: 'high', rider: kit })
  const motion = {
    speedMps: 0,
    distanceM,
    worldSeconds: clock,
    moving: true,
    effort,
    cadenceRpm: rpm,
    playback: { ...pose(0), cut: 0 },
  }
  let empty = false
  let lighting
  window.compose = (camera, bike, scene, renderer, sky, rider, lamps, contact) => {
    frame(camera, format)
    camera.position.applyQuaternion(bike.quaternion).add(bike.position)
    camera.quaternion.premultiply(bike.quaternion)
    const inverse = bike.quaternion.clone().invert()
    const sun = scene.children.find((c) => c.isDirectionalLight)
    const fill = scene.children.find((c) => c.isHemisphereLight)
    lighting = {
      lamp: lamps.lampRider.value.toArray(),
      lampDirection: lamps.lampDirection.value.clone().applyQuaternion(inverse).toArray(),
      direction: sky.direction.clone().applyQuaternion(inverse).toArray(),
      sun: sun.color.toArray().map((c) => c * sun.intensity),
      sky: fill.color.toArray().map((c) => c * fill.intensity),
      ground: fill.groundColor.toArray().map((c) => c * fill.intensity),
      exposure: renderer.toneMappingExposure,
      tail: Number(light === 'dusk'),
    }
    // Preserve the actual cast and contact shadows. Suppress the two bicycle
    // light sprites on the plate but keep the pool on the road.
    renderer.shadowMap.autoUpdate = !empty
    rider.root.visible = !empty
    if (empty) {
      if (light === 'dusk') lamps.root.geometry.drawRange.count -= 2
      // The road mesh can lie a few centimetres above the course spline.
      // Print the original soft contact even there, with a tighter core
      // directly under the two tyre patches, in bike coordinates.
      contact.material.depthTest = false
      for (const wheel of ['Rear wheel', 'Front wheel']) {
        const patch = contact.clone()
        patch.position.z = rider.root.getObjectByName(wheel).position.z
        patch.scale.set(0.19, 0.14, 1)
        bike.add(patch)
      }
    }
  }
  function draw() {
    world.draw(100000, motion, 'home')
    if (!draft && (canvas.width !== formats[format].width || canvas.height !== formats[format].height))
      throw Error(world.stats.resolution)
  }
  try {
    for (let i = 0; i < 5; i++) {
      draw()
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    draw()
    const reference = canvas.toDataURL('image/jpeg', 0.97).split(',')[1]
    empty = true
    draw()
    const plate = canvas.toDataURL('image/webp', 0.86).split(',')[1]
    return { reference, plate, lighting }
  } finally {
    world.dispose()
  }
}

export function poster(light) {
  const canvas = document.querySelector('canvas')
  const rider = mount(canvas)
  try {
    rider.resize(672, 1008, 1)
    rider.light(light, light, 0)
    rider.draw(0)
    return canvas.toDataURL('image/webp', 0.94).split(',')[1]
  } finally {
    rider.dispose()
  }
}
