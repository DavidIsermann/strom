import * as T from 'three'
import { benches, reeds } from '../paderborn/shores.json'
import type { Field } from '../paderborn/lakeField'
import { disposeGroup, StreetObjects } from '../world/geometry'
import { seeded } from '../world/path'

const patchSize = 128
const reedRange = 186
const bladesPerPatch = 17
const bladeColours = [0x91944e, 0x657638, 0x82924c, 0xb5a769, 0x788749]

/** Low, broken bands of vegetation on the DOP-green parts of the shore.
 * Small tiles keep the thin blades local even on the long north bank. */
function rushes(patches: number[][], material: T.Material, seed: number) {
  const rand = seeded(seed)
  const pos: number[] = [],
    rgb: number[] = []
  for (const [a, b, level] of patches) {
    const height = 0.46 + rand() * 1.08
    for (let i = 0; i < bladesPerPatch; i++) {
      const x = a / 10 + (rand() - 0.5) * 2.8
      const z = b / 10 + (rand() - 0.5) * 2.8
      const base = level / 10 - 0.25
      const y = base + height * (0.6 + 0.58 * rand())
      const angle = rand() * 2 * Math.PI
      const dx = Math.cos(angle) * 0.065,
        dz = Math.sin(angle) * 0.065
      const color = new T.Color(bladeColours[Math.floor(rand() * bladeColours.length)])
      pos.push(
        x - dx,
        base,
        z - dz,
        x + dx,
        base,
        z + dz,
        x + (rand() - 0.45) * 0.52,
        y,
        z + (rand() - 0.46) * 0.42,
      )
      for (const shade of [0.41, 0.46, 1.3]) rgb.push(color.r * shade, color.g * shade, color.b * shade)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const mesh = new T.Mesh(geo, material)
  mesh.name = 'Ufergräser'
  mesh.receiveShadow = true
  return mesh
}

export function fischteiche({ ground }: Field) {
  const root = new T.Group()
  root.name = 'Fischteiche und Paderauen · Ufersäume und Bänke'
  const objects = new StreetObjects()
  for (const [east, south, angle] of benches) {
    const x = east / 10,
      z = south / 10
    const base = ground(x, z)
    const p = (u: number, v: number, h: number) => ({
      x: x + Math.cos(angle) * u + Math.sin(angle) * v,
      z: z - Math.sin(angle) * u + Math.cos(angle) * v,
      y: base + h,
    })
    for (const side of [-1, 1]) {
      objects.box(p(side * 0.68, 0, 0.06), 0.17, 0.71, 0.45, angle, 0x535550)
      objects.box(p(side * 0.68, -0.23, 0.61), 0.071, 0.67, 0.06, angle, 0x545851)
    }
    for (const u of [-0.18, 0, 0.18]) objects.box(p(0, u, 0.45), 1.96, 0.078, 0.16, angle, 0x96623d)
    for (const y of [0.7, 0.89]) objects.box(p(0, -0.19, y), 1.96, 0.17, 0.068, angle, 0xae7850)
  }
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.87 }))
  const plants = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const cells = new Map<number, number[][]>()
  for (const p of reeds) {
    const key = Math.floor(p[0] / (10 * patchSize)) * 1024 + Math.floor(p[1] / (10 * patchSize))
    const group = cells.get(key) ?? []
    group.push(p)
    cells.set(key, group)
  }
  const groups = [...cells].map(([key, v]) => rushes(v, plants, key + 4372))
  root.add(...groups)
  return {
    root,
    update(x: number, z: number) {
      for (const mesh of groups) {
        const { center, radius } = mesh.geometry.boundingSphere!
        mesh.visible = (x - center.x) ** 2 + (z - center.z) ** 2 < (reedRange + radius) ** 2
      }
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
