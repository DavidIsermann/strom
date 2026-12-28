import * as T from 'three'
import { overpasses } from '../paderborn-course'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset } from '../world/path'
import type { Field } from './field'

const stone = 0xdcc6a1,
  trim = 0x9d8e77,
  slate = 0x45535b,
  shadow = 0x353330

/** Bell towers above the surveyed footprints, including the pair on the Abdinghof. */
function towers(objects: StreetObjects, { ground }: Field) {
  function spire(x: number, z: number, w: number, h: number, roof: number, yaw: number, sides = 4) {
    const y = ground(x, z)
    const p = (u: number, v: number, t = 0) => ({
      x: x + u * Math.cos(yaw) + t * Math.sin(yaw),
      z: z - u * Math.sin(yaw) + t * Math.cos(yaw),
      y: y + v,
    })
    objects.box(p(0, h / 2 - 1), w, h + 2, w, yaw, stone)
    for (const v of [h * 0.68, h * 0.78, h - 0.65])
      objects.box(p(0, v), w * 1.07, 0.54, w * 1.07, yaw, trim)
    for (let i = 0; i < 4; i++) {
      const side = Math.PI * 0.5 * i
      for (const u of [-0.22, 0, 0.22]) {
        const v = w * 0.501
        const window = (t: number) =>
          p(w * u * Math.cos(side) + v * Math.sin(side), t, v * Math.cos(side) - w * u * Math.sin(side))
        objects.box(window(h * 0.885), w * 0.119, h * 0.105, 0.12, yaw + side, shadow)
        objects.globe(window(h * 0.938), w * 0.06, shadow)
      }
    }
    objects.cone(
      p(0, h + roof / 2),
      roof,
      w * (sides === 4 ? 0.8 : 0.65),
      0,
      yaw + Math.PI / sides,
      slate,
      sides,
    )
    objects.globe(p(0, h + roof), 0.36, 0xb5954e)
    objects.beam(p(0, h + roof), p(0, h + roof + 2.7), 0.085, 0x483e30)
    objects.beam(p(-0.83, h + roof + 1.79), p(0.83, h + roof + 1.79), 0.09, 0x483e30)
  }
  spire(233, 455, 15, 57, 33, 0.16)
  spire(71, 478, 7.6, 31, 16, 0.21)
  spire(74, 492, 7.6, 31, 16, 0.21)
  spire(300, 541, 9, 29, 17, -0.16, 8)
  spire(139, 781, 8, 31, 21, -0.28, 8)
  spire(-2035, 6073, 7.5, 26, 17, 0.51)
  spire(-3757, 4209, 8, 28, 21, 0.11)
  spire(-459, 857, 9.5, 36, 22, -0.17)

  // Schloß Hamborn, way 101340973. The paired towers face north. The smaller
  // stair turret sits at the inside corner of the courtyard, beside the road.
  function turret(x: number, z: number, radius: number, height: number) {
    const base = ground(x, z)
    const wall = height - 2 * radius
    const centre = (h: number) => ({ x, y: base + h, z })
    const ring = (a: number, b: number, r: number, t: number, color: number) =>
      objects.cone(centre((a + b) / 2), b - a, r * radius, t * radius, 0, color, 12)
    ring(-1, wall, 1, 1, 0xb9ac98)
    for (const h of [wall - 1.8, wall - 5.2, wall - 8.6]) {
      ring(h - 1.25, h - 1.06, 1.045, 1.045, trim)
      for (let i = 0; i < 6; i++) {
        const angle = ((i + 0.25) * Math.PI) / 3
        const r = 0.97 * radius
        const pos = { x: x + Math.sin(angle) * r, y: base + h, z: z + Math.cos(angle) * r }
        objects.box(pos, 0.93, 1.74, 0.14, angle, shadow)
      }
    }
    ring(wall, wall + radius * 0.65, 1.12, 0.92, slate)
    ring(wall + radius * 0.65, height - radius, 0.92, 0.48, slate)
    ring(height - radius, height - radius * 0.42, 0.46, 0.46, trim)
    ring(height - radius * 0.42, height, 0.58, 0.12, slate)
    objects.beam(centre(height), centre(height + 1.1), 0.055, trim)
  }
  turret(1318.8, 6747.5, 2.92, 20.6)
  turret(1350.1, 6746, 2.92, 20.1)
  turret(1331.1, 6760.8, 2.12, 15.1)
}

/** The motorway bridges and the much shorter B 64 crossing each carry two separate decks.
 * Follow the surveyed longitudinal slope. Seat both abutments and each pier on local ground. */
function viaducts(root: T.Group, objects: StreetObjects, course: Circuit, { ground }: Field) {
  const decks = new Surface()
  for (const { axes } of overpasses) {
    for (const axis of axes) {
      const short = axis.length < 50
      const half = short ? 5.3 : 5
      const depth = short ? 0.78 : 1.65
      const steps = axis.sections(3)
      for (let i = 1; i < steps.length; i++) {
        const a = steps[i - 1],
          b = steps[i]
        decks.strip(a, b, -half, half)
        decks.strip(a, b, half, -half, -depth)
        for (const side of [-half, half]) {
          decks.vertical(
            offset(a, side),
            offset(a, side, -depth),
            offset(b, side, -depth),
            offset(b, side),
            a.distance,
            b.distance,
          )
          const r = side * 0.97
          objects.beam(offset(a, r, 0.8), offset(b, r, 0.8), 0.08, 0x686966, false)
          objects.beam(offset(a, r), offset(a, r, 0.8), 0.055, 0x777976, false)
        }
      }

      // End walls fill the whole cross section down to the lower bank. Interior piers
      // stop under the slab. Leave a clear span at the crossing for both riding lines.
      const spans = Math.ceil(axis.length / 36)
      for (let i = 0; i <= spans; i++) {
        const p = axis.at((i * axis.length) / spans)
        const end = i === 0 || i === spans
        if (!end && course.project(p).separation < 14) continue
        const w = end ? 2 * half : 4.3
        const yaw = Math.atan2(p.dx, p.dz)
        const floor =
          Math.min(
            ...[-w / 2, 0, w / 2].map((r) => {
              const q = offset(p, r)
              return ground(q.x, q.z)
            }),
          ) - 1.5
        const top = p.y - (end ? 0.01 : depth)
        if (floor < top)
          objects.box({ ...p, y: (floor + top) / 2 }, w, top - floor, end ? 3 : 1.65, yaw, 0xaaa79c)
        if (!end) objects.box(offset(p, 0, -depth - 0.63), 6.4, 1.32, 2.3, yaw, 0x98958b)
      }
    }
  }
  decks.build(
    root,
    new T.MeshStandardMaterial({ color: 0x969892, side: T.DoubleSide }),
    'A 33 und B 64',
    true,
  )
}

const signs = [
  [22, 'Haxterberg', 'route'],
  [304, 'Markt', 'route'],
  [1210, 'Haxterberg', 'route'],
  [3288, 'Flugplatz', 'route'],
  [4861, 'Flugplatz Haxterberg', 'place'],
  [5586, 'Haxterberg', 'place'],
  [6826, 'Haxtergrund', 'place'],
  [8018, 'Schloß Hamborn', 'route'],
  [8505, 'Schloß Hamborn', 'town'],
  [10188, 'Borchen', 'route'],
  [13651, 'Borchen', 'town'],
  [14710, 'Altenau', 'water'],
  [15175, 'Alme', 'water'],
  [17286, 'Wewer', 'town'],
  [18350, 'Paderborn', 'route'],
  [21498, 'Paderborn', 'town'],
  [23835, 'Maspernplatz', 'route'],
] as const

function signposts(root: T.Group, objects: StreetObjects, course: Circuit, { ground }: Field) {
  const panel = new T.Group()
  panel.name = 'PB 3 · Wegweiser'
  root.add(panel)
  // Shared atlas with a generous gutter to keep mip levels from bleeding.
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const g = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const material = new T.MeshStandardMaterial({ map: texture, roughness: 0.72 })
  signs.forEach(([s, name, kind], i) => {
    const col = i % 2,
      row = Math.floor(i / 2)
    const route = kind === 'route'
    const ink = kind === 'town' ? '#171a1c' : route ? '#b32327' : '#ffffff'
    g.save()
    g.translate(col * 512 + 16, row * 208 + 16)
    g.fillStyle =
      kind === 'town' ? '#ffd03c' : kind === 'water' ? '#155489' : route ? '#fffdf9' : '#724332'
    g.fillRect(0, 0, 480, 176)
    g.strokeStyle = g.fillStyle = ink
    g.lineWidth = 7
    g.beginPath()
    g.roundRect(10, 10, 460, 156, 15)
    g.stroke()
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 66px Arial, sans-serif'
    if (route) {
      g.fillText('PB 3', 79, 89, 108)
      g.fillRect(148, 35, 5, 106)
    }
    g.fillText(name, route ? 304 : 240, 91, route ? 264 : 418)
    g.restore()
    const p = course.at(s),
      q = offset(p, 6.45),
      yaw = Math.atan2(p.dx, p.dz)
    q.y = ground(q.x, q.z)
    const w = kind === 'place' ? 3.02 : 2.43,
      h = (w * 176) / 480
    objects.beam({ ...q, y: q.y - 0.4 }, { ...q, y: q.y + 2.75 }, 0.06, 0x868988)
    objects.box({ ...q, y: q.y + 2.54 }, w + 0.02, h + 0.02, 0.08, yaw, 0x989b99)
    const geo = new T.PlaneGeometry(w, h)
    const uv = geo.attributes.uv
    for (let k = 0; k < uv.count; k++)
      uv.setXY(
        k,
        (col * 512 + 16 + 480 * uv.getX(k)) / 1024,
        1 - (row * 208 + 16 + 176 * (1 - uv.getY(k))) / 2048,
      )
    const face = new T.Mesh(geo, material)
    face.position.set(q.x - 0.052 * p.dx, q.y + 2.54, q.z - 0.052 * p.dz)
    face.rotation.y = yaw + Math.PI
    face.name = name
    panel.add(face)
  })
}

export function places(course: Circuit, field: Field) {
  const root = new T.Group()
  root.name = 'Paderborn · Dom, Schloß und Wegweiser'
  const objects = new StreetObjects()
  towers(objects, field)
  viaducts(root, objects, course, field)
  signposts(root, objects, course, field)
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.8 }))
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
