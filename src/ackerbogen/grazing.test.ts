import { Matrix4, MeshLambertMaterial, Vector3 } from 'three'
import { afterAll, describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { Batch } from './batch'
import { animateHorses, tail } from './grazing'
import { Kind, reach } from './material'
import { farm } from './stock'

const ground = (x: number, z: number) => 6 + 0.15 * Math.sin(x * 0.31 + z * 0.18)
const solid = new Batch(false, 13000)
const horses = farm(circuits.long, ground, solid, new Batch(false, 512))
const material = new MeshLambertMaterial()
const { geometry } = solid.build('Horses', material, reach.farm).mesh
const update = animateHorses(horses, geometry)
const { position, grain } = geometry.attributes
const point = new Vector3()
afterAll(() => {
  geometry.dispose()
  material.dispose()
})

describe('Paddocks', () => {
  it('plants all four feet of each horse on sloping ground and never moves a hoof', () => {
    expect(horses).toHaveLength(6)
    for (const { x, z } of horses) {
      const soles = new Map<number, Vector3>()
      const feet: Vector3[] = []
      for (let i = 0; i < position.count; i++) {
        if (grain.getZ(i) !== Kind.Coat) continue
        point.fromBufferAttribute(position, i)
        if (Math.hypot(x - point.x, z - point.z) > 1 || point.y >= ground(point.x, point.z)) continue
        soles.set(i, point.clone())
        if (!feet.some((p) => p.distanceTo(point) < 0.2)) feet.push(point.clone())
      }
      expect(feet).toHaveLength(4)
      for (const p of feet) {
        expect(p.y - ground(p.x, p.z)).toBeGreaterThan(-0.05)
        expect(p.y - ground(p.x, p.z)).toBeLessThan(-0.02)
      }
      for (const time of [0.3, 5, 7200, 0]) {
        update(x, z, time)
        for (const [i, p] of soles) expect(point.fromBufferAttribute(position, i).equals(p)).toBe(true)
      }
    }
  })

  it('keeps the poll attached and the tail segments inextensible through a full gesture', () => {
    const inv = new Matrix4(),
      a = new Vector3(),
      b = new Vector3()
    for (const horse of horses) {
      let low = Infinity,
        high = -Infinity,
        error = 0,
        sweep = 0
      const tips = horse.ears.map(() => ({ min: Infinity, max: -Infinity }))
      let inhale = 0,
        exhale = Infinity
      for (let frame = 0; frame <= 300; frame++) {
        update(horse.x, horse.z, frame / 20)
        const { neck, head, hair, pollX, pollY, ears } = horse
        a.set(pollX, pollY, 0).applyMatrix4(neck.matrix)
        b.set(pollX, pollY, 0).applyMatrix4(head.matrix)
        error = Math.max(error, a.distanceTo(b))
        inv.copy(head.matrix).invert()
        for (let i = 0; i < ears.length; i++) {
          a.fromBufferAttribute(position, ears[i].end - 1).applyMatrix4(inv)
          tips[i].min = Math.min(tips[i].min, a.x)
          tips[i].max = Math.max(tips[i].max, a.x)
        }
        a.set(0, 1.12, 0.36).applyMatrix4(horse.ribs.matrix)
        b.set(0, 1.12, -0.36).applyMatrix4(horse.ribs.matrix)
        inhale = Math.max(inhale, a.distanceTo(b))
        exhale = Math.min(exhale, a.distanceTo(b))
        let bottom = Infinity
        for (let i = head.first; i < head.end; i++) {
          point.fromBufferAttribute(position, i)
          bottom = Math.min(bottom, point.y - ground(point.x, point.z))
        }
        low = Math.min(low, bottom)
        high = Math.max(high, bottom)
        for (let i = 1; i < hair.length; i++) {
          const [x, y, z] = tail[i]
          a.set(x, y, z).applyMatrix4(hair[i - 1].matrix)
          b.set(x, y, z).applyMatrix4(hair[i].matrix)
          error = Math.max(error, a.distanceTo(b))
        }
        b.applyMatrix4(inv.copy(hair[0].matrix).invert())
        sweep = Math.max(sweep, Math.abs(b.z - tail.at(-1)![2]))
      }
      expect(error).toBeLessThan(1e-8)
      expect(low).toBeGreaterThan(0)
      expect(high - low).toBeGreaterThan(0.18)
      expect(high - low).toBeLessThan(0.6)
      for (const tip of tips) expect(tip.max - tip.min).toBeGreaterThan(0.05)
      expect(inhale - exhale).toBeGreaterThan(0.01)
      expect(inhale - exhale).toBeLessThan(0.04)
      expect(sweep).toBeGreaterThan(0.3)
      expect(sweep).toBeLessThan(0.8)
    }
  })
})
