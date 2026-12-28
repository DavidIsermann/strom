import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
} from 'three'
import { Path, type Section, type XYZ } from '../world/path'
import { ramp } from './flight'
import { Loft, type Vec } from './loft'

function mallard(drake: boolean, dipping: boolean) {
  const b = new Loft()
  const flank = drake ? 0xb5b3aa : 0xad8752
  const bib = drake ? 0x713729 : 0x936a40
  const back = drake ? 0x595449 : 0x664c30
  const head = drake ? 0x15573e : 0xb68f5c
  const bill = drake ? 0xedb838 : 0xc07d3f
  const dark = 0x262528
  b.body(
    [
      [-0.268, 0.09, 0, 0, 0xaaa493],
      [-0.238, 0.074, 0.044, 0.011, 0xe7ddc9],
      [-0.193, 0.048, 0.063, 0.049, drake ? dark : back],
      [-0.145, 0.031, 0.074, 0.072, drake ? dark : flank],
      [-0.106, 0.027, 0.091, 0.083, flank],
      [-0.042, 0.026, 0.105, 0.09, flank],
      [0.016, 0.029, 0.101, 0.092, flank],
      [0.073, 0.036, 0.093, 0.094, bib],
      [0.126, 0.042, 0.075, 0.081, bib],
      [0.158, 0.042, 0.051, 0.058, bib],
      [0.178, 0.039, 0, 0, bib],
    ],
    16,
    (color, up, row) => {
      if (row >= 2 && row <= 7 && up > 0.67) return back
      if (!drake && row % 2 && up < 0.28) return 0x725335
      return color
    },
  )
  // The folded secondaries leave a narrow blue speculum visible at
  // the trailing end, bounded by two pale bars.
  for (const side of [-1, 1]) {
    b.transform = ([x, y, z]) => [x + side * (0.092 - 1.53 * (z + 0.008) ** 2), y, z]
    b.body(
      [
        [-0.212, 0.091, 0, 0, back],
        [-0.17, 0.078, 0.014, 0.016, back],
        [-0.15, 0.071, 0.017, 0.019, 0xeee1c8],
        [-0.143, 0.069, 0.017, 0.02, dark],
        [-0.129, 0.068, 0.018, 0.022, 0x384676],
        [-0.09, 0.067, 0.018, 0.023, 0x304688],
        [-0.082, 0.067, 0.019, 0.024, dark],
        [-0.073, 0.068, 0.019, 0.026, 0xf2e5cf],
        [-0.061, 0.069, 0.018, 0.028, back],
        [0.009, 0.072, 0.014, 0.029, back],
        [0.065, 0.071, 0, 0, bib],
      ],
      10,
      (color, up) => (up > 0.42 ? back : up < -0.46 ? flank : color),
    )
  }

  // Pitch about the base of the neck. During a feeding dip the crown
  // stays above the water and the bill passes through the water plane.
  function nod([x, y, z]: Vec): Vec {
    const a = dipping ? 1.02 * ramp((y - 0.066) / 0.08) : 0
    const tuck = 0.036 * ramp((0.092 - z) / 0.055)
    return [
      x,
      0.099 + (y - 0.099) * Math.cos(a) - (z - 0.083 + tuck) * Math.sin(a),
      0.083 + (y - 0.099) * Math.sin(a) + (z - 0.083) * Math.cos(a),
    ]
  }
  b.transform = ([x, y, z]) => nod([x, z, -y])
  b.body(
    [
      [0.055, -0.078, 0.082, 0.088, bib],
      [0.082, -0.088, 0.075, 0.078, bib],
      [0.111, -0.088, 0.062, 0.065, bib],
      [0.127, -0.093, 0.05, 0.054, bib],
      [0.134, -0.099, 0.045, 0.048, bib],
      [0.136, -0.102, 0.044, 0.047, drake ? 0xf1eddd : flank],
      [0.142, -0.106, 0.043, 0.046, drake ? 0xf1eddd : flank],
      [0.144, -0.107, 0.043, 0.046, head],
      [0.151, -0.123, 0.043, 0.055, head],
      [0.161, -0.141, 0.043, 0.064, head],
      [0.179, -0.15, 0.048, 0.071, head],
      [0.191, -0.15, 0.051, 0.071, drake ? head : 0x694d32],
      [0.199, -0.148, 0.052, 0.069, drake ? head : 0x432d19],
      [0.207, -0.146, 0.051, 0.065, head],
      [0.223, -0.144, 0.047, 0.057, head],
      [0.238, -0.145, 0.038, 0.044, drake ? 0x16412f : 0x543a21],
      [0.247, -0.146, 0.024, 0.028, drake ? 0x163f2e : 0x432d19],
      [0.251, -0.146, 0, 0, drake ? 0x152f26 : 0x412c19],
    ],
    18,
  )
  b.transform = nod
  b.eye(0.046, 0.2, 0.177, 0.006, 0x382a18)
  b.body(
    [
      [0.197, 0.182, 0.024, 0.019, bill],
      [0.235, 0.174, 0.021, 0.012, bill],
      [0.269, 0.169, 0.024, 0.009, bill],
      [0.282, 0.167, 0.017, 0.006, bill],
      [0.287, 0.166, 0, 0, dark],
    ],
    10,
    (color, up) => (!drake && up > 0.6 ? dark : color),
  )
  return b.geometry()
}

// Soft contact patch and two short wave crests. All vertices stay on y=0.
function ripples() {
  const xyz: number[] = [],
    rgba: number[] = [],
    indices: number[] = []
  function ribbon(rows: number[][], color: Vec) {
    for (const [j, [x, z, width, opacity]] of rows.entries()) {
      const first = xyz.length / 3
      for (const f of [-1, 0, 1]) {
        xyz.push(x + f * width, 0, z)
        rgba.push(...color, f === 0 ? opacity : 0)
      }
      if (j) for (const k of [first, first + 1]) indices.push(k - 3, k - 2, k, k, k - 2, k + 1)
    }
  }
  ribbon(
    [
      [0, 0.22, 0.07, 0],
      [0, 0.06, 0.21, 0.79],
      [0, -0.12, 0.23, 0.62],
      [0, -0.38, 0.11, 0],
    ],
    [0.01, 0.024, 0.026],
  )
  for (const side of [-1, 1]) {
    ribbon(
      [
        [0, 0.19, 0.02, 0],
        [0.103 * side, 0.066, 0.021, 0.46],
        [0.157 * side, -0.103, 0.033, 0.38],
        [0.228 * side, -0.31, 0.041, 0.31],
        [0.45 * side, -1.02, 0.064, 0],
      ],
      [0.78, 0.88, 0.85],
    )
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  geo.setIndex(indices)
  return geo
}

function swim(bank: Section, index: number, time: number, out: XYZ) {
  const t = time + bank.distance
  const angle = 0.104 * t + 0.22 * Math.sin(0.21 * t) + index * (0.62 + 0.11 * Math.sin(0.17 * t))
  const along = 4.8 * Math.sin(angle)
  const across = 6.6 + 1.87 * Math.cos(angle)
  out.x = bank.x + along * bank.dx - across * bank.dz
  out.y = 0
  out.z = bank.z + along * bank.dz + across * bank.dx
  return Math.atan2(bank.dx, bank.dz) + Math.atan2(1.87 * Math.sin(angle), 4.8 * Math.cos(angle))
}

export function mallards(shore: XYZ[]) {
  const bank = new Path(shore, false)
  const sites = [bank.at(6900, 12), bank.at(8090, 12)]
  const root = new Group()
  root.name = 'Stockenten'
  const geo = mallard(true, false)
  const keys = [mallard(true, true), mallard(false, false), mallard(false, true)]
  for (const name of ['position', 'normal', 'color'] as const) {
    geo.morphAttributes[name] = keys.map((k) => k.getAttribute(name))
  }
  const birds = new InstancedMesh(
    geo,
    new MeshLambertMaterial({ vertexColors: true, transparent: true }),
    2,
  )
  const wake = new InstancedMesh(
    ripples(),
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
    2,
  )
  wake.renderOrder = 2
  root.add(birds, wake)
  const pose = new Mesh(geo, birds.material)
  function update(x: number, z: number, time: number) {
    root.visible = false
    for (const site of sites) {
      const distance = Math.hypot(site.x - x, site.z - z)
      if (distance > 92) continue
      root.visible = true
      birds.material.opacity = wake.material.opacity = ramp((92 - distance) / 34)
      for (let i = 0; i < 2; i++) {
        const yaw = swim(site, i, time, pose.position)
        const t = time + i * 9.4 + site.distance
        const dip = ramp((Math.sin(t * 0.35) - 0.91) / 0.075)
        pose.rotation.set(0, yaw, 0, 'YXZ')
        pose.scale.set(1, 1, 1 - 0.25 * dip + 0.07 * Math.sin(t * 3))
        pose.updateMatrix()
        wake.setMatrixAt(i, pose.matrix)
        pose.rotation.x = 0.014 * Math.sin(t * 1.94) + 0.097 * dip
        pose.rotation.z = 0.032 * Math.sin(t * 2.7)
        pose.position.y += 0.005 * Math.sin(t * 2.1)
        pose.scale.setScalar(i ? 0.94 : 1)
        pose.updateMatrix()
        birds.setMatrixAt(i, pose.matrix)
        const w = pose.morphTargetInfluences!
        w[0] = i ? 0 : dip
        w[1] = i ? 1 - dip : 0
        w[2] = i ? dip : 0
        birds.setMorphAt(i, pose)
      }
      birds.morphTexture!.needsUpdate = true
      for (const mesh of [birds, wake]) {
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }
      break
    }
  }
  function dispose() {
    for (const mesh of [birds, wake]) {
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    root.clear()
  }
  return { root, update, dispose }
}
