import {
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Vector3,
} from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { flight, ramp, reaches, tau } from './flight'
import { gullGeometry, plumage } from './gull'
import { mallards } from './mallards'

export function createBirds(course: Circuit): Stage {
  const root = new Group()
  root.name = 'Rhein · Wasservögel'
  const sites = reaches(course)
  const material = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
    transparent: true,
    forceSinglePass: true,
  })
  // Keep the wings at true scale through the fade. Allow another ten metres
  // beyond it on the CPU for the camera trailing the bike.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      diffuseColor.a *= 1.0 - smoothstep(128.0, 192.0, length(vViewPosition));
      if (diffuseColor.a < 0.001) discard;
      #include <opaque_fragment>
    `,
    )
  }
  const geometry = gullGeometry()
  const flock = new InstancedMesh(geometry, material, 6)
  flock.instanceMatrix.setUsage(DynamicDrawUsage)
  flock.name = 'Möwen'
  root.add(flock)
  const pair = course.id === 'long' ? mallards(course.geography.eastBank) : null
  if (pair) root.add(pair.root)
  const pose = new Mesh(geometry, material)
  // Allocate the weight texture at full capacity before reducing count.
  flock.setMorphAt(0, pose)
  const before = new Vector3(),
    after = new Vector3()
  const p = pose.position

  function update(x: number, z: number, time: number) {
    pair?.update(x, z, time)
    let count = 0
    for (const site of sites) {
      if ((site.x - x) ** 2 + (site.z - z) ** 2 > 360 ** 2) continue
      for (let i = 0; i < site.birds && count < flock.instanceMatrix.count; i++) {
        const power = flight(site, i, time, p)
        if ((p.x - x) ** 2 + (p.z - z) ** 2 > 202 ** 2) continue

        // Centred differences soften the roll into the turn. No integrated
        // state to resynchronise after a pause or jump to another reach.
        const dt = 0.62
        flight(site, i, time - dt, before)
        flight(site, i, time + dt, after)
        const vx = after.x - before.x,
          vz = after.z - before.z
        const run = Math.hypot(vx, vz)
        const ax = (after.x + before.x - 2 * p.x) / (dt * dt)
        const az = (after.z + before.z - 2 * p.z) / (dt * dt)
        const roll = Math.atan2(vx * az - vz * ax, run * 9.81)
        const pitch = Math.atan2(before.y - after.y, run) - 0.038
        const cycles = (3.09 + 0.137 * i) * time + i * 0.312 + 0.13 * Math.sin(2.1 * time + i)
        const trim = roll * 1.8 + 0.15 * Math.sin(time + i)
        p.y -= power * 0.014 * Math.sin(tau * cycles - 0.6)
        pose.rotation.set(pitch, Math.atan2(vx, vz), roll, 'YXZ')
        pose.scale.setScalar(1 - 0.017 * i)
        pose.updateMatrix()
        plumage(pose, cycles, power, Math.sign(trim) * ramp(Math.abs(trim)))
        flock.setMatrixAt(count, pose.matrix)
        flock.setMorphAt(count, pose)
        count++
      }
    }
    flock.visible = count > 0
    flock.count = count
    if (count) {
      flock.instanceMatrix.needsUpdate = true
      flock.morphTexture!.needsUpdate = true
      flock.computeBoundingSphere()
    }
  }

  function dispose() {
    root.removeFromParent()
    root.clear()
    flock.dispose()
    pair?.dispose()
    geometry.dispose()
    material.dispose()
  }

  const start = course.position(0)
  update(start.x, start.z, 0)
  return { root, update, dispose }
}
