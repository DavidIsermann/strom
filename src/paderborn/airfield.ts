import * as T from 'three'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, type XYZ } from '../world/path'
import type { Field } from './field'

const bounds = { west: 250, east: 2300, north: 2600, south: 6400 }
const white = 0xfffcf4,
  signal = 0xe63220

/** A club glider with tapered, upswept wings, a single wheel and a T-tail. */
function glider() {
  const root = new T.Group()
  const paint = new T.MeshStandardMaterial({ color: white, roughness: 0.26 })
  const red = new T.MeshStandardMaterial({ color: signal, roughness: 0.32 })
  const glass = new T.MeshStandardMaterial({ color: 0x264256, roughness: 0.13, metalness: 0.45 })
  function shell(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    material: T.Material,
  ) {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 20, 12), material)
    mesh.position.set(x, y, z)
    mesh.scale.set(rx, ry, rz)
    mesh.castShadow = true
    root.add(mesh)
  }
  shell(0, 0.66, 1.04, 0.39, 0.45, 1.94, paint)
  shell(0, 0.92, 1.27, 0.354, 0.414, 1.09, glass)
  shell(0, 0.21, 0.56, 0.091, 0.215, 0.215, glass)
  shell(0, 0.47, -4.58, 0.054, 0.107, 0.107, glass)
  const tail = new T.Mesh(new T.CylinderGeometry(0.3, 0.084, 4.7, 14), paint)
  tail.rotation.x = Math.PI / 2
  tail.position.set(0, 0.68, -2.14)
  tail.castShadow = true
  root.add(tail)
  function foil(points: number[][], width: number, material: T.Material) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, z)))
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: width,
      bevelSize: 0.02,
      bevelThickness: 0.018,
      bevelSegments: 2,
    })
    const part = new T.Mesh(geometry, material)
    part.castShadow = true
    root.add(part)
    return part
  }
  for (const sign of [-1, 1]) {
    const wing = (pts: number[][], mat: T.Material) => {
      const part = foil(
        pts.map(([x, z]) => [x * sign, z]),
        0.069,
        mat,
      )
      part.rotation.set(Math.PI / 2, sign * -0.044, 0)
      part.position.y = 0.95
    }
    wing(
      [
        [0, 0.64],
        [5, 0.5],
        [8.2, 0.29],
        [8.2, -0.18],
        [4, -0.36],
        [0, -0.52],
      ],
      paint,
    )
    wing(
      [
        [8.2, 0.29],
        [9, 0.17],
        [9, -0.09],
        [8.2, -0.18],
      ],
      red,
    )
  }
  const fin = foil(
    [
      [-0.84, 0.49],
      [0.15, 0.58],
      [0.59, 2.1],
      [-0.04, 2.1],
    ],
    0.085,
    paint,
  )
  fin.rotation.y = Math.PI / 2
  fin.position.set(-0.043, 0, -4.34)
  shell(0, 2.084, -4.63, 1.55, 0.059, 0.37, red)
  return root
}

// The two axes of 06/24 are offset from each other. Follow the local surface
// rather than cutting a flat platform through the summit.
function runway(
  root: T.Group,
  objects: StreetObjects,
  { ground }: Field,
  start: number[],
  end: number[],
  paved: boolean,
) {
  const [x, z] = start
  const dx = end[0] - x,
    dz = end[1] - z,
    len = Math.hypot(dx, dz)
  const yaw = Math.atan2(dx, dz)
  function at(s: number, r: number, h: number) {
    const u = x + (s * dx - r * dz) / len,
      v = z + (s * dz + r * dx) / len
    return { x: u, y: ground(u, v) + h, z: v }
  }
  const width = paved ? 7.5 : 15
  const strip = new Surface()
  for (let s = 0; s < len; s += 6) {
    const to = Math.min(len, s + 6)
    for (let r = -width; r < width; r += width / 2) {
      const t = r + width / 2
      strip.quad(at(s, r, 0.08), at(s, t, 0.08), at(to, t, 0.08), at(to, r, 0.08), r, s, t - r, to - s)
    }
    if (s % 42 === 0) {
      if (paved) objects.box(at(s + 6, 0, 0.13), 0.44, 0.05, 12, yaw, white)
      for (const r of [-width, width]) objects.box(at(s, r, 0.16), 1, 0.38, 1.6, yaw, white)
    }
  }
  strip.build(
    root,
    new T.MeshStandardMaterial({ color: paved ? 0x686966 : 0x6a873f, side: T.DoubleSide }),
    '06/24',
  )
}

function windsock(at: XYZ, objects: StreetObjects) {
  const foot = { ...at, y: at.y - 0.45 }
  const top = { ...at, y: at.y + 7.6 }
  objects.beam(foot, top, 0.061, 0xabadac)
  objects.globe(top, 0.115, signal)
  const sock = new T.Group()
  sock.position.copy(top)
  for (let i = 0; i < 5; i++) {
    const band = new T.Mesh(
      new T.CylinderGeometry(0.45 - (i + 1) * 0.056, 0.45 - i * 0.056, 0.715, 20, 1, true),
      new T.MeshStandardMaterial({ color: i % 2 ? white : signal, side: T.DoubleSide, roughness: 0.95 }),
    )
    band.position.x = 0.58 + (i + 0.5) * 0.71
    band.rotation.z = -Math.PI / 2
    band.castShadow = true
    sock.add(band)
  }
  const stays = new StreetObjects()
  for (const y of [-0.42, 0.42]) stays.beam({ x: 0, y: 0, z: 0 }, { x: 0.58, y, z: 0 }, 0.016, 0x403f3b)
  stays.build(sock, new T.MeshStandardMaterial())
  return sock
}

export function airfield(course: Circuit, field: Field) {
  const root = new T.Group()
  root.name = 'Flugplatz Paderborn-Haxterberg'
  const objects = new StreetObjects()
  const at = (s: number, r: number) => {
    const p = offset(course.at(s), r)
    p.y = field.ground(p.x, p.z)
    return p
  }
  runway(root, objects, field, [1063, 4027], [2036, 3503], false)
  runway(root, objects, field, [1343, 4017], [1871, 3733], true)
  const sock = windsock(at(4862, -8.2), objects)
  const plane = glider()
  plane.position.copy(at(4891, -16.2))
  plane.rotation.y = -2.21
  root.add(sock, plane)
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.8 }))
  return {
    root,
    update(x: number, z: number, time: number) {
      root.visible = x > bounds.west && x < bounds.east && z > bounds.north && z < bounds.south
      if (root.visible)
        sock.rotation.set(
          0,
          -0.81 + 0.16 * Math.sin(0.63 * time),
          -0.17 + 0.074 * Math.sin(time * 1.72),
          'YXZ',
        )
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
