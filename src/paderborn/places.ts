import * as T from 'three'
import { overpasses } from '../paderborn-course'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset } from '../world/path'
import type { Field } from './field'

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
  root.name = 'Paderborn · Brücken und Wegweiser'
  const objects = new StreetObjects()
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
