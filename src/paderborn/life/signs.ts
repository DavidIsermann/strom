import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import type { P } from '../../messe/geometry'
import type { Circuit } from '../../world/course'
import type { Stage } from '../../world/renderer'
import { Part, Sections, streetMaterial } from './kit'
import type { Level } from './level'
import data from './life.json'
import { ranges, SECTION } from './ranges'

const WIDTH = 2048,
  HEIGHT = 1024
/** Cells of the atlas in pixels, with a gutter inside. */
const town = { w: 340, h: 222 },
  blade = { w: 256, h: 64 }
const gutter = 3
const yellow = '#f5c518',
  ink = '#15181a',
  red = '#b5202b',
  white = '#f8f6ef'
const steel = 0x8d9391

type Arm = [compass: number, lines: string[]]
type Cell = { x: number; y: number; w: number; h: number }

/** "(Bf)(R) Paderborn 4.8 km" becomes name and distance. The symbols for stations and
 * routes in brackets are pictograms on the real sign. */
export function destination(text: string) {
  const plain = text
    .replace(/\((?:Bf|R|Fzs)\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const [, name, far] = plain.match(/^(.*?)(?:\s+([\d.,]+)\s*km)?$/)!
  return { name, far: far?.replace('.', ',') ?? '' }
}

function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const g = canvas.getContext('2d')!
  const cells = new Map<string, Cell>()
  let row = 0,
    x = 0
  function cell(id: string, { w, h }: { w: number; h: number }, paint: () => void) {
    const known = cells.get(id)
    if (known) return known
    if (x + w > WIDTH) {
      x = 0
      row += h
    }
    if (row + h > HEIGHT) throw new RangeError('The sign atlas is full.')
    g.save()
    g.translate(x, row)
    g.beginPath()
    g.rect(0, 0, w, h)
    g.clip()
    paint()
    g.restore()
    const found = { x: x + gutter, y: row + gutter, w: w - 2 * gutter, h: h - 2 * gutter }
    cells.set(id, found)
    x += w
    return found
  }
  function text(value: string, x: number, y: number, size: number, width: number, color: string) {
    g.fillStyle = color
    g.font = `bold ${size}px Arial, sans-serif`
    g.fillText(value, x, y, width)
  }
  /** Signs 310 and 311 of the German traffic code. */
  function place(name: string, leaving: boolean) {
    return cell(name + leaving, town, () => {
      const { w, h } = town
      g.fillStyle = yellow
      g.fillRect(0, 0, w, h)
      g.strokeStyle = ink
      g.lineWidth = 5
      g.beginPath()
      g.roundRect(9, 9, w - 18, h - 18, 14)
      g.stroke()
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      text(name, w / 2, leaving ? h / 2 : 88, 52, w - 44, ink)
      if (!leaving) text('Kreis Paderborn', w / 2, 160, 27, w - 60, ink)
      else {
        g.strokeStyle = '#c4242c'
        g.lineWidth = 13
        g.beginPath()
        g.moveTo(22, h - 30)
        g.lineTo(w - 22, 30)
        g.stroke()
      }
    })
  }
  /** Red on white, as on all cycle signposts in North Rhine-Westphalia. */
  function arm(lines: string[]) {
    return cell(lines.join('|'), blade, () => {
      const { w, h } = blade
      g.fillStyle = white
      g.fillRect(0, 0, w, h)
      g.textBaseline = 'middle'
      const shown = lines.slice(0, 2).map(destination)
      shown.forEach(({ name, far }, i) => {
        const y = shown.length === 1 ? h / 2 : 19 + i * 27
        g.textAlign = 'left'
        text(name, 10, y, 21, far ? 176 : 236, red)
        g.textAlign = 'right'
        if (far) text(far, w - 10, y, 21, 52, red)
      })
    })
  }
  /** Square plate with a bicycle between two signposts, or where the wording is unknown. */
  function bicycle() {
    return cell('bicycle', { w: blade.h, h: blade.h }, () => {
      const s = blade.h
      g.fillStyle = white
      g.fillRect(0, 0, s, s)
      g.strokeStyle = red
      g.lineWidth = 3.4
      for (const cx of [19, 45]) {
        g.beginPath()
        g.arc(cx, 39, 9, 0, 2 * Math.PI)
        g.stroke()
      }
      g.beginPath()
      for (const [i, [x, y]] of [
        [19, 39],
        [26, 24],
        [40, 24],
        [31, 39],
        [19, 39],
      ].entries())
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      g.moveTo(45, 39)
      g.lineTo(39, 18)
      g.lineTo(44, 17)
      g.moveTo(31, 39)
      g.lineTo(25, 19)
      g.moveTo(21, 19)
      g.lineTo(29, 19)
      g.stroke()
    })
  }
  function texture() {
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    return map
  }
  return { place, arm, bicycle, texture }
}

class Faces {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly uv: number[] = []
  private readonly index: number[] = []
  /** Corners from the lower left, as the reader sees them. */
  add(corners: [P, P, P, P], { x, y, w, h }: Cell, [nx, nz]: [number, number]) {
    const start = this.position.length / 3
    corners.forEach((p, i) => {
      this.position.push(...p)
      this.normal.push(nx, 0, nz)
      this.uv.push((x + (i === 1 || i === 2 ? w : 0)) / WIDTH, 1 - (y + (i < 2 ? h : 0)) / HEIGHT)
    })
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.index)
    geometry.computeBoundingSphere()
    return geometry
  }
}

/** Town signs and cycle signposts, wording as recorded in OpenStreetMap. */
export function createSigns(course: Circuit, level: Level): Stage {
  const root = new Group()
  root.name = 'Paderborn · Ortstafeln und Wegweiser'
  const sheet = atlas()
  const sections = new Sections(SECTION)
  const faces = new Map<number, Faces>()
  const rad = Math.PI / 180
  const at = (x10: number, z10: number, yaw: number) => {
    const x = x10 / 10,
      z = z10 / 10
    const { distance } = level.locate(x, z)
    const i = Math.floor(distance / SECTION)
    let face = faces.get(i)
    if (!face) faces.set(i, (face = new Faces()))
    return { p: new Part(sections.at(distance), x, level(x, z), z, yaw), face }
  }
  /** Both sides of an upright plate around its own centre. The front looks along -v. */
  function plate(
    p: Part,
    face: Faces,
    u: number,
    low: number,
    w: number,
    h: number,
    off: number,
    cells: [Cell, Cell],
  ) {
    cells.forEach((cell, i) => {
      const s = i ? 1 : -1
      // Seen from the front, the reader's left is at +u.
      const l = u - (s * w) / 2,
        r = u + (s * w) / 2
      face.add(
        [
          p.point(l, low, s * off),
          p.point(r, low, s * off),
          p.point(r, low + h, s * off),
          p.point(l, low + h, s * off),
        ],
        cell,
        [s * Math.sin(p.yaw), s * Math.cos(p.yaw)],
      )
    })
  }
  for (const [x, z, yaw, name] of data.towns as [number, number, number, string][]) {
    const { p, face } = at(x, z, yaw * rad)
    for (const u of [-0.42, 0.42])
      p.round(
        u,
        0.05,
        [
          [-0.4, 0.035],
          [2.72, 0.035],
        ],
        steel,
        6,
      )
    p.box(0, 2.05, 0, 1.03, 0.67, 0.03, 0xb9a040)
    plate(p, face, 0, 2.06, 1, 0.65, 0.021, [sheet.place(name, false), sheet.place(name, true)])
  }
  for (const [x, z, arms] of data.posts as [number, number, Arm[]][]) {
    if (!arms.length) {
      const near = level.locate(x / 10, z / 10)
      const { dx, dz } = course.at(near.distance)
      const { p, face } = at(x, z, Math.atan2(dx, dz))
      p.round(
        0,
        0.045,
        [
          [-0.4, 0.035],
          [2.62, 0.035],
        ],
        steel,
        6,
      )
      p.box(0, 2.24, 0, 0.32, 0.32, 0.025, 0xa3a7a4)
      const cell = sheet.bicycle()
      plate(p, face, 0, 2.25, 0.3, 0.3, 0.017, [cell, cell])
      continue
    }
    const top = 2.68 + arms.length * 0.29
    const { p } = at(x, z, 0)
    p.round(
      0,
      0,
      [
        [-0.4, 0.038],
        [top, 0.038],
        [top + 0.03, 0.001],
      ],
      steel,
      6,
    )
    arms.forEach(([compass, lines], i) => {
      // The blade runs along +u, so its yaw follows the compass from there.
      const { p, face } = at(x, z, (90 - compass) * rad)
      const low = 2.68 + (arms.length - 1 - i) * 0.29
      p.box(0.56, low, 0, 1.02, 0.262, 0.024, 0xa3a7a4)
      const cell = sheet.arm(lines)
      plate(p, face, 0.55, low + 0.006, 1, 0.25, 0.0165, [cell, cell])
      // The red head points the way on both sides.
      for (const s of [-1, 1]) {
        const v = s * 0.012
        const tip: P[] = [
          [1.07, low, v],
          [1.21, low + 0.131, v],
          [1.07, low + 0.262, v],
        ]
        if (s < 0) tip.reverse()
        p.face(tip[0], tip[1], tip[2], null, 0xb5202b)
      }
    })
  }
  const { material, setDusk } = streetMaterial()
  const cells = sections.build(root, material, 'Pfosten', [40, 110, ranges.signs], -1)
  const print = new MeshStandardMaterial({ map: sheet.texture(), roughness: 0.62, side: DoubleSide })
  print.name = 'Paderborn · Beschriftung'
  print.userData.roadLight = true
  const panels = Array.from(faces, ([i, f]) => {
    const mesh = new Mesh(f.build(), print)
    mesh.name = 'Beschriftung · ' + i
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  })
  function update(x: number, z: number) {
    cells.update(x, z)
    for (const mesh of panels) {
      const { center, radius } = mesh.geometry.boundingSphere!
      mesh.visible = Math.hypot(center.x - x, center.z - z) - radius < ranges.signs
    }
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk,
    dispose() {
      root.removeFromParent()
      cells.dispose()
      for (const { geometry } of panels) geometry.dispose()
      material.dispose()
      print.map!.dispose()
      print.dispose()
      root.clear()
    },
  }
}
