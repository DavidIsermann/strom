import { expect, it } from 'vitest'
import { MeshStandardMaterial } from 'three'
import { createModel } from '../src/cycling-life/model'
import { checkFirstEncounter } from '../tools/rides/encounter.mjs'

const fade = { material: 'MeshStandardMaterial', fade: true }
const depth = { material: 'MeshDepthMaterial', fade: false }
const near = { material: 'MeshStandardMaterial', fade: false }

it('requires the distant commuter followed by both colour and shadow for the approaching bike', () => {
  const material = new MeshStandardMaterial()
  const bike = createModel('commuter', material)
  try {
    const draw = (distance, program, frame) => {
      bike.pose(
        { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, travel: 0, seed: 0, greeting: 0 },
        distance,
        1,
      )
      return { ...program, frame, indices: bike.mesh.geometry.index.count }
    }
    const distant = draw(100, fade, 200)
    const visible = draw(29, near, 400)
    const shadow = draw(29, depth, 400)
    const nearest = draw(12, depth, 500)
    const rider = { ...depth, frame: 2, indices: 888 }
    const check =
      (draws, links = [fade, depth, near]) =>
      () =>
        checkFirstEncounter({ skinning: links, skinDraws: draws })
    expect(check([])).toThrow(/distant/i)
    expect(check([rider])).toThrow(/distant/i)
    expect(check([distant, visible, rider])).toThrow(/shadow/i)
    expect(check([distant, { ...shadow, frame: 1 }])).toThrow(/shadow/i)
    expect(check([distant, { ...shadow, mapped: true }])).toThrow(/shadow/i)
    expect(check([rider, distant, visible, shadow])).not.toThrow()
    const closest = { ...nearest, ...near }
    expect(check([distant, nearest])).toThrow(/colour/i)
    expect(check([distant, shadow, { ...visible, frame: 1 }])).toThrow(/colour/i)
    expect(check([distant, shadow, { ...visible, mapped: true }])).toThrow(/colour/i)
    expect(check([distant, shadow, { ...visible, fade: true }])).toThrow(/colour/i)
    expect(check([distant, shadow, closest])).toThrow(/colour/i)
    expect(check([{ ...distant, mapped: true }, shadow, visible])).toThrow(/distant/i)
    expect(check([distant, nearest, closest])).not.toThrow()
    expect(check([distant, shadow, nearest, closest])).not.toThrow()
    expect(check([distant, shadow], [fade, { ...depth, afterStart: true }])).toThrow(/linked/)
  } finally {
    bike.dispose()
    material.dispose()
  }
})
