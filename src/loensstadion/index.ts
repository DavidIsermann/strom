import * as T from 'three'
import type { Field } from '../paderborn/lakeField'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'

// Fitted rectangles of OSM ways 547667656, 547667657 and 671228287.
// The long axes run slightly east of south in the Maspernplatz grid.
const clay = { x: -3631.98, z: -3747.16, bearing: 6.576, width: 71.68, length: 105.11 }
const grass = { x: -3538.25, z: -3740.33, bearing: 6.858, width: 63.85, length: 116.55 }
const stand = { x: -3591.29, z: -3748.92, bearing: 6.779, width: 8.05, length: 98.97 }
const visibility = 540
const rows = 12

function local(place: typeof clay) {
  const angle = (place.bearing * Math.PI) / 180
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return (u: number, v: number, y: number) => ({
    x: place.x + c * u + s * v,
    z: place.z - s * u + c * v,
    y,
  })
}

export function stadium({ ground }: Field) {
  const root = new T.Group()
  root.name = 'Hermann-Löns-Stadion'
  for (const field of [clay, grass]) {
    const face = new Surface()
    const toWorld = local(field)
    function corner(i: number, j: number) {
      const p = toWorld((i / 12 - 0.5) * field.width, (j / 20 - 0.5) * field.length, 0)
      p.y = ground(p.x, p.z) + 0.09
      return p
    }
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 20; j++)
        face.quad(
          corner(i, j),
          corner(i, j + 1),
          corner(i + 1, j + 1),
          corner(i + 1, j),
          i,
          j,
          1,
          1,
          field === grass && j % 2 ? 0.9 : 1,
        )
    face.build(
      root,
      new T.MeshStandardMaterial({
        color: field === clay ? 0xae7053 : 0x527a3e,
        vertexColors: true,
        roughness: 1,
      }),
      field === clay ? 'Ascheplatz' : 'Rasenplatz',
    )
  }
  // The roof rises towards the pitch. DOM1 gives 108.7–109.4 m NHN
  // across the canopy, 101.9 m on the field. Seat spacing is schematic.
  const metal = 0x4b575c
  const place = local(stand)
  const yaw = (stand.bearing * Math.PI) / 180
  const hardware = new StreetObjects()
  const roof = new Surface()
  const w = stand.width / 2,
    l = stand.length / 2
  roof.quad(
    place(-w, -l, 8.7),
    place(-w, l, 8.7),
    place(w, l, 9.4),
    place(w, -l, 9.4),
    0,
    0,
    stand.width,
    stand.length,
  )
  roof.build(
    root,
    new T.MeshStandardMaterial({ color: 0x41494e, side: T.DoubleSide, roughness: 0.77 }),
    'Tribünendach',
    true,
  )
  hardware.box(place(-w, 0, 5), 0.18, 7.4, stand.length, yaw, 0xaaa799)
  hardware.box(place(w, 0, 9.26), 0.16, 0.42, stand.length, yaw, 0xdedbc8)
  for (let i = 0; i <= 12; i++) {
    const v = (i / 12 - 0.5) * stand.length
    hardware.box(place(-w + 0.14, v, 5), 0.18, 7.4, 0.21, yaw, metal)
    hardware.beam(place(-w, v, 8.5), place(w, v, 9.2), 0.12, metal, false)
  }
  for (let i = 0; i < rows; i++) {
    const x = w - 0.55 - i * 0.6
    const y = 2.1 + i * 0.32
    hardware.box(place(x, 0, (y + 1.1) / 2), 0.61, y - 1.1, stand.length, yaw, 0x8e8d86)
    hardware.box(place(x, 0, y + 0.23), 0.32, 0.09, stand.length, yaw, 0x467c9c)
  }
  hardware.build(root, new T.MeshStandardMaterial({ roughness: 0.8 }))
  return {
    root,
    update(x: number, z: number) {
      root.visible = (x - stand.x) ** 2 + (z - stand.z) ** 2 < visibility ** 2
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
