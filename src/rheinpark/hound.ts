import { Bone, Skeleton, SkinnedMesh, Sphere, Vector3, type Material } from 'three'
import type { Pedestrian } from '../promenade-people'
import { clamp } from '../world/path'
import { Batch } from './batch'
import type { Patch, Point } from './sites'

const chestnut = 0xb4622c,
  caramel = 0xd38c46,
  bib = 0xf5e2c1,
  mantle = 0x392d29,
  nose = 0x211c1c,
  trim = 0x188488

// A scent hound stopping on the lawn. Its four paws stay planted through the
// weight shift. The line clips to a waist belt and the back of the harness,
// independent of the shared crowd's wardrobe, handedness and walking speeds.
export function hound(site: Patch, people: Pedestrian[], material: Material) {
  people.push(site.guest(0.67, 1.38, 0.8), site.guest(-0.81, 2.25, -1.08))
  const g = new Batch(true)
  const bones: Bone[] = []
  function bone(name: string, xyz: Point, parent?: Bone) {
    const b = new Bone()
    b.name = name
    b.position.set(...xyz)
    parent?.add(b)
    g.joint = bones.push(b) - 1
    return b
  }
  const base = bone('Paws', [0, 0, 0])
  for (const s of [-1, 1]) {
    const x = s * 0.091
    const front = -0.21 + s * 0.048,
      rear = 0.263 + s * 0.042
    for (const z of [front, rear]) {
      const floor = site.floor(x, z)
      g.oval([x, floor + 0.031, z], 0.043, 0.032, 0.069, bib)
      const hock: Point = [x, z === front ? 0.142 : 0.146, z + (z === front ? 0.019 : 0.035)]
      g.rod([x, floor + 0.038, z + 0.017], hock, 0.031, bib, 0.027)
      if (z === front) {
        g.rod(hock, [x, 0.42, -0.168], 0.027, caramel, 0.051)
        g.oval([x, 0.351, -0.169], 0.051, 0.109, 0.059, chestnut, 0.24)
      } else {
        const knee: Point = [x, 0.271, 0.171 + s * 0.035]
        g.rod(hock, knee, 0.034, chestnut, 0.054)
        g.oval([x, 0.212, 0.232 + s * 0.038], 0.044, 0.096, 0.045, chestnut, -0.72)
        g.oval([x, 0.372, 0.197 + s * 0.025], 0.068, 0.153, 0.092, chestnut, 0.21)
      }
    }
  }
  const waist = site.floor(0.67, 1.38) + 0.959
  const leash = (i: number): Point => {
    const f = i / 14
    return [0.119 + 0.61 * f, 0.481 + (waist - 0.481) * f - 1.22 * f * (1 - f), -0.094 + 1.331 * f]
  }
  for (let i = 0; i < 14; i++)
    g.rod(leash(i), leash(i + 1), 0.01, i === 0 || i === 13 ? 0xc38d49 : 0x295a58)
  const body = bone('Chest', [0, 0.42, 0], base)
  g.oval([0, 0.409, 0], 0.124, 0.137, 0.318, caramel, -0.06, 12)
  g.oval([0, 0.391, -0.157], 0.128, 0.162, 0.148, bib, 0, 12)
  g.oval([0, 0.419, 0.171], 0.146, 0.135, 0.158, chestnut)
  g.oval([0, 0.467, 0.04], 0.131, 0.101, 0.267, mantle, -0.022, 12)
  g.oval([0, 0.422, -0.088], 0.136, 0.153, 0.032, trim, 0, 12)
  g.rod([0, 0.559, -0.094], [0, 0.552, -0.19], 0.015, trim)
  g.oval([0.12, 0.481, -0.092], 0.018, 0.021, 0.022, 0xe3bc72)
  const neck = bone('Neck', [0, 0.022, -0.199], body)
  g.rod([0, 0.425, -0.201], [0, 0.611, -0.355], 0.119, caramel, 0.088, 12)
  g.oval([0, 0.47, -0.264], 0.105, 0.113, 0.113, bib)
  g.rod([0, 0.56, -0.314], [0, 0.585, -0.335], 0.105, 0xc54d33, 0.1, 12)
  const head = bone('Nose', [0, 0.166, -0.147], neck)
  g.oval([0, 0.633, -0.372], 0.117, 0.116, 0.131, caramel, 0.26, 12)
  g.oval([0, 0.598, -0.459], 0.079, 0.057, 0.118, bib, -0.17, 10)
  g.oval([0, 0.557, -0.465], 0.067, 0.033, 0.091, mantle)
  g.oval([0, 0.604, -0.561], 0.047, 0.034, 0.033, nose)
  g.oval([0, 0.682, -0.459], 0.023, 0.071, 0.036, bib, 0.54)
  for (const s of [-1, 1]) {
    g.oval([s * 0.066, 0.663, -0.464], 0.021, 0.021, 0.015, nose)
    g.oval([s * 0.068, 0.668, -0.476], 0.006, 0.005, 0.005, 0xfffcdd, 0, 5)
  }
  const ears = [-1, 1].map((s) => {
    const ear = bone('Ear', [0.092 * s, 0.067, -0.007], head)
    g.oval([0.119 * s, 0.568, -0.338], 0.038, 0.128, 0.077, 0x844323, -0.22, 10)
    return ear
  })
  const tail = bone('Tail', [0, 0.056, 0.25], body)
  g.rod([0, 0.476, 0.248], [0, 0.54, 0.426], 0.043, chestnut, 0.034)
  g.oval([0, 0.535, 0.417], 0.035, 0.035, 0.041, chestnut)
  const tip = bone('Brush', [0, 0.064, 0.17], tail)
  g.rod([0, 0.54, 0.42], [0, 0.662, 0.52], 0.035, caramel, 0.026)
  g.rod([0, 0.654, 0.513], [0, 0.771, 0.551], 0.028, bib, 0.011)
  const mesh = new SkinnedMesh(g.build(), material)
  mesh.add(base)
  mesh.bind(new Skeleton(bones))
  mesh.boundingSphere = new Sphere(new Vector3(0, 0.52, 0.45), 1.4)
  mesh.name = 'Rheinpark · Schnüffelpause'
  function pose(t: number) {
    const lift = clamp(0.65 + 1.05 * Math.sin(t * 0.58 + 0.1), 0, 1)
    const alert = lift * lift * (3 - 2 * lift)
    const sniff = (1 - alert) * Math.sin(t * 9.5)
    body.rotation.x = 0.021 * (alert - 1) + 0.009 * Math.sin(t * 2.15)
    neck.rotation.set(-1.49 + 1.52 * alert + 0.021 * sniff, -0.18 + 0.23 * Math.sin(t * 1.52), 0, 'YXZ')
    head.rotation.set(
      0.31 - 0.39 * alert + 0.056 * sniff,
      -0.19 - 0.53 * alert * Math.sin(t * 0.87),
      0.12 * Math.cos(t * 1.96),
    )
    for (let i = 0; i < ears.length; i++) {
      const ear = ears[i]
      ear.rotation.x = -0.83 * neck.rotation.x - head.rotation.x + 0.065 * Math.sin(t * 5 + i)
      ear.rotation.z = (i * 2 - 1) * (0.05 + 0.088 * alert)
    }
    const wag = t * 6.4 + 1.35 * Math.sin(0.82 * t)
    tail.rotation.set(0.35 - 0.49 * alert, (0.25 + 0.41 * alert) * Math.sin(wag), 0, 'YXZ')
    tip.rotation.set(0.19 * Math.sin(3 * t), 0.41 * Math.sin(wag - 0.92), 0, 'YXZ')
  }
  return { mesh, pose }
}
