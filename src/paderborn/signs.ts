import * as T from 'three'
import type { Circuit } from '../world/course'
import type { StreetObjects } from '../world/geometry'
import { offset } from '../world/path'
import type { Field } from './lakeField'

const valleySigns = [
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

// PB 1 signs near mapped guideposts. Captions describe the ride, not
// a transcription of the local routing instructions.
export const lakeSigns = [
  [15, 'Seentour', 'route'],
  [1221, 'Fischteiche', 'route'],
  [2842, 'Fischteiche', 'place'],
  [4159, 'Talleseen', 'route'],
  [7021, 'Waldsee', 'route'],
  // The Eschenweg and the open canal occupy the right verge here.
  [12248, 'Lippesee', 'route', -6.45],
  [15023, 'Lippesee', 'place', -6.45],
  [16323, 'Sande', 'route'],
  [17076, 'Lippesee', 'route'],
  [18494, 'Schloß Neuhaus', 'route'],
  [21465, 'Schloss Neuhaus', 'place'],
  [23141, 'Padersee', 'route'],
  [24013, 'Paderborn', 'route'],
  [25249, 'Maspernplatz', 'route'],
] as const

export function signposts(root: T.Group, objects: StreetObjects, course: Circuit, { ground }: Field) {
  const lakes = course.id === 'seentour'
  const routeId = lakes ? 'PB 1' : 'PB 3'
  const signs = lakes ? lakeSigns : valleySigns
  const panel = new T.Group()
  panel.name = routeId + ' · Wegweiser'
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
  signs.forEach(([s, name, kind, lateral = 6.45], i) => {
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
      g.fillText(routeId, 79, 89, 108)
      g.fillRect(148, 35, 5, 106)
    }
    g.fillText(name, route ? 304 : 240, 91, route ? 264 : 418)
    g.restore()
    const p = course.at(s),
      q = offset(p, lateral),
      yaw = Math.atan2(p.dx, p.dz)
    q.y = ground(q.x, q.z)
    const w = kind === 'place' ? 3.02 : 2.43,
      h = (w * 176) / 480,
      centre = q.y + 2.54
    // Seat the board on the post. Its 6 cm radius would reach through the lettering.
    objects.beam({ ...q, y: q.y - 0.4 }, { ...q, y: centre - h / 2 }, 0.06, 0x868988)
    objects.box({ ...q, y: centre }, w + 0.02, h + 0.02, 0.08, yaw, 0x989b99)
    const geo = new T.PlaneGeometry(w, h)
    const uv = geo.attributes.uv
    for (let k = 0; k < uv.count; k++)
      uv.setXY(
        k,
        (col * 512 + 16 + 480 * uv.getX(k)) / 1024,
        1 - (row * 208 + 16 + 176 * (1 - uv.getY(k))) / 2048,
      )
    const face = new T.Mesh(geo, material)
    face.position.set(q.x - 0.052 * p.dx, centre, q.z - 0.052 * p.dz)
    face.rotation.y = yaw + Math.PI
    face.name = name
    panel.add(face)
  })
}
