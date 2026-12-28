import * as THREE from 'three'
import { Builder, type Vec } from '../riverlife/geometry'
import { Surface } from '../world/geometry'
import { offset, seeded, type XYZ } from '../world/path'
import type { Walker } from '../world/quay'
import { type QuayBatches, solid } from './batches'
import { bistro, geraniums, palm, trestle } from './furniture'
import { fittings } from './fittings'
import { between, type Side } from './profile'

const cloth = [0xb52828, 0xeee0bf, 0x233876, 0x254887]
const bone = 0xffeed1,
  iron = 0x323937,
  copper = 0xaa7140,
  wood = 0x995d32
// Four-metre bays, measured from the start line. Keep the Pegeluhr forecourt open.
const sections = [
  { from: 12, to: 21, style: 0, front: -4.24 },
  { from: 22, to: 33, style: 1, front: -4.76 },
  { from: 33, to: 48, style: 2, front: -4.12 },
  { from: 58, to: 72, style: 3, front: -4.42 },
  { from: 73, to: 85, style: 1, front: -4.93 },
]

/** Hand-lettered valances and pavement boards share one local, mipmapped atlas. */
function lettering() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'
  for (let i = 0; i < cloth.length; i++) {
    const y = 448 - 64 * i
    c.fillStyle = '#' + cloth[i].toString(16)
    c.fillRect(0, y, 1024, 64)
    c.strokeStyle = c.fillStyle = i === 1 ? '#6c3720' : '#fff3d6'
    c.lineWidth = 2
    c.fillRect(0, y + 56, 1024, 2)
    for (const x of [70, 954]) {
      c.beginPath()
      c.arc(x, y + 15, 4, 0, Math.PI * 2)
      c.moveTo(x, y + 19)
      c.lineTo(x, y + 46)
      c.moveTo(x - 9, y + 24)
      c.lineTo(x + 9, y + 24)
      c.moveTo(x - 14, y + 33)
      c.quadraticCurveTo(x, y + 58, x + 14, y + 33)
      c.stroke()
      c.beginPath()
      c.arc(x, y + 29, 22, 0, Math.PI * 2)
      c.stroke()
    }
    c.font = 'bold 49px Georgia, serif'
    c.fillText('Kasematten', 340, y + 45)
    c.font = 'italic 31px Georgia, serif'
    c.fillText(['Düsseldorfer Alt', 'Am Rhein', 'Rheinwerft', 'Düsseldorf'][i], 735, y + 42)
  }
  c.fillStyle = '#243332'
  c.fillRect(0, 0, 1024, 256)
  for (const [i, title] of ['Altbier', 'Eiskaffee', 'Flammkuchen'].entries()) {
    const x = 96 + i * 192
    c.strokeStyle = c.fillStyle = '#fcf1d3'
    c.strokeRect(x - 85, 12, 170, 231)
    c.font = 'italic bold 27px Georgia, serif'
    c.fillText(title, x, 57, 159)
    c.fillStyle = '#e7b76c'
    c.fillRect(x - 55, 77, 110, 2)
    c.font = 'italic 21px Georgia, serif'
    for (const [k, s] of ['Hausgemacht', '•', 'Kaffee &', 'Kuchen'].entries())
      c.fillText(s, x, 115 + 30 * k)
  }
  // Two backlit shelves share the remaining atlas space. Bottles are part of
  // the recessed bar back, not an array of little meshes behind the glass.
  const rng = seeded(71)
  c.fillStyle = '#322922'
  c.fillRect(576, 0, 448, 256)
  for (const y of [114, 237]) {
    for (let i = 0; i < 18; i++) {
      const x = 589 + i * 24
      const h = 32 + rng() * 30
      c.fillStyle = ['#7b894a', '#c47a31', '#407165', '#954524', '#aca67c'][Math.floor(rng() * 5)]
      c.fillRect(x - 7, y - h, 14, h)
      c.fillRect(x - 3, y - h - 23, 6, 25)
      c.fillStyle = i % 3 ? '#ece0bd' : '#d78344'
      c.fillRect(x - 6, y - h * 0.79, 12, h * 0.43)
      c.fillRect(x - 4, y - h - 24, 8, 6)
      c.fillStyle = '#ffffff74'
      c.fillRect(x - 6, y - h + 1, 2, h - 3)
    }
    c.fillStyle = '#e69749'
    c.fillRect(577, y, 446, 6)
    c.fillStyle = '#ffdc96'
    c.fillRect(577, y - 1, 446, 2)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.92 })
}

export function terraceEdge(station: number) {
  return sections.find((s) => station >= s.from && station < s.to)?.front
}

function v({ x, y, z }: XYZ): Vec {
  return [x, y, z]
}

export function terraces(
  station: (i: number) => Side,
  root: THREE.Group,
  props: QuayBatches,
  people: Walker[],
  pendants?: XYZ[],
) {
  const signs = new Surface(1)
  for (const [section, { from, to, front, style }] of sections.entries()) {
    const frame = new Builder(2)
    const color = cloth[style]
    const trim = style === 1 ? 0x9b6845 : bone
    for (let i = from; i < to; i++) {
      const a = station(i),
        b = station(i + 1),
        p = a.p
      const yaw = Math.atan2(p.dx, p.dz)
      const n = i - from
      const edge = (s: Side, h: number, r = front) => offset(s.p, r, h)
      const back = (s: Side, h: number, r = 0.3) => edge(s, h, s.wall + r)
      const line = (u: XYZ, w: XYZ, r: number, paint: number) => frame.beam(v(u), v(w), r, paint)
      const across = (u: XYZ, w: XYZ, y: XYZ, z: XYZ, paint: number, dark = 1, light = dark) =>
        frame.quad(v(u), v(w), v(y), v(z), paint, dark, light)
      const fascia = (l: XYZ, r: XYZ) =>
        signs.quad(
          l,
          r,
          { ...r, y: r.y + 0.307 },
          { ...l, y: l.y + 0.307 },
          0.003,
          style / 8 + 0.004,
          0.994,
          0.117,
        )

      // Seamed canvas slopes down to a rolled leading edge. Opposing gradients
      // catch the slight sag between the folding arms even in the shade.
      const clothPoint = (s: Side, h: number, t: number) => between(back(s, h, -0.04), edge(s, h), t)
      const seam = (s: Side, j: number) =>
        clothPoint(s, 3.27 - 0.102 * j - 0.066 * Math.sin((j * Math.PI) / 4), j / 4)
      for (let k = 0; k < 4; k++) {
        across(seam(a, k), seam(a, k + 1), seam(b, k + 1), seam(b, k), color, 0.96, 1.08)
      }
      fascia(edge(a, 2.553), edge(b, 2.553))
      line(edge(a, 2.857), edge(b, 2.857), 0.028, trim)
      line(edge(a, 2.562), edge(b, 2.562), 0.016, trim)
      const arm = (h: number, t: number) => between(clothPoint(a, h, t), clothPoint(b, h, t), 0.058)
      line(arm(3.116, 0.046), arm(2.784, 0.969), 0.042, iron)
      line(arm(2.13, 0.052), arm(2.916, 0.63), 0.035, iron)
      line(edge(a, 2.78, front - 0.18), edge(b, 2.78, front - 0.18), 0.06, iron)
      for (const s of [a, b]) {
        if (s === a ? n % 2 !== 0 : i !== to - 1) continue
        line(edge(s, 0, front - 0.18), edge(s, 2.83, front - 0.18), 0.057, iron)
        line(edge(s, 2.3, front - 0.18), clothPoint(s, 2.89, 0.81), 0.036, iron)
        line(edge(s, 0, front - 0.18), edge(s, 0.22, front - 0.18), 0.102, iron)
      }
      for (const s of [a, b]) {
        if (s === a ? i !== from : i !== to - 1) continue
        if (s === b && sections[section + 1]?.from === to) continue
        const l = back(s, 2.553),
          r = edge(s, 2.553)
        fascia(s === a ? l : r, s === a ? r : l)
        across(back(s, 2.855), back(s, 3.266), edge(s, 2.857), edge(s, 2.855), color)
        line(back(s, 2.55), edge(s, 2.55), 0.024, trim)
      }

      // Recessed serving windows, amber transoms, a continuous wooden counter
      // and the warm reflection under each copper pendant.
      const bar = (h: number, t: number, r = 0.28) => between(back(a, h, r), back(b, h, r), t)
      across(bar(0.04, 0.04), bar(0.04, 0.96), bar(2.64, 0.96), bar(2.64, 0.04), 0x2d3e42, 0.46, 1.36)
      for (let j = 0; j <= 4; j++) {
        const f = 0.04 + 0.23 * j
        line(bar(0.05, f, 0.32), bar(2.67, f, 0.32), 0.041, iron)
        if (j === 4) break
        across(
          bar(2.08, f, 0.3),
          bar(2.08, f + 0.23, 0.3),
          bar(2.45, f + 0.23, 0.3),
          bar(2.45, f, 0.3),
          (i + j) % 3 === 1 ? 0xc38647 : 0x7d583d,
          1.32,
          0.42,
        )
      }
      for (const h of [1.01, 2.06, 2.48, 2.65])
        line(bar(h, 0.035, 0.32), bar(h, 0.965, 0.32), 0.046, iron)
      if (n % 4 !== 2) {
        const t = n % 2 ? 0.055 : 0.498
        signs.quad(
          bar(1.055, t, 0.293),
          bar(1.055, t + 0.439, 0.293),
          bar(2.039, t + 0.439, 0.293),
          bar(2.039, t, 0.293),
          0.568,
          0.505,
          0.426,
          0.49,
        )
        const tap = n % 2 ? 0.69 : 0.29
        line(bar(1, tap, 0.694), bar(1.44, tap, 0.694), 0.053, 0xc3ac77)
        line(bar(1.43, tap - 0.067, 0.694), bar(1.43, tap + 0.067, 0.694), 0.038, 0xc7ab75)
        for (const k of [-0.054, 0.054])
          line(bar(1.404, tap + k, 0.694), bar(1.53, tap + k, 0.74), 0.024, iron)
        across(
          bar(0, 0.05, 0.79),
          bar(0, 0.95, 0.79),
          bar(0.99, 0.95, 0.79),
          bar(0.99, 0.05, 0.79),
          0x80472e,
          0.41,
          1.23,
        )
        across(bar(1, 0.04, 0.3), bar(1, 0.96, 0.3), bar(1, 0.96, 0.91), bar(1, 0.04, 0.91), copper)
        line(bar(1, 0.04, 0.9), bar(1, 0.96, 0.9), 0.053, 0xb47c4c)
        for (const t of [0.05, 0.95])
          across(bar(0, t), bar(0, t, 0.79), bar(0.997, t, 0.79), bar(0.997, t), iron)
      }
      for (const t of [0.25, 0.75]) {
        line(between(seam(a, 1), seam(b, 1), t), bar(2.32, t, 1.34), 0.013, iron)
        line(bar(2.33, t, 1.34), bar(2.21, t, 1.34), 0.131, copper)
        line(bar(2.21, t, 1.34), bar(2.16, t, 1.34), 0.091, 0xffdb94)
        pendants?.push(bar(2.14, t, 1.34))
      }

      // Two service lanes on deep terraces, a single row in front of the narrow bays.
      const at = (r: number, z: number, h = 0) => between(edge(a, h, r), edge(b, h, r), z)
      const table = (r: number, t: number, occupancy: number) => {
        const pos = at(r, t)
        props.add(bistro, pos, yaw, 148, 37)
        props.shade(pos, yaw, 3.6, 1.65)
        for (const side of [-1, 1]) {
          const chair = at(r + side * 0.96, t)
          if (occupancy === 2 || (occupancy === 1 && side === -1))
            people.push({ ...chair, heading: yaw - side * Math.PI * 0.5, action: 'sit' })
        }
      }
      const outer = front - 1.48
      if (n % 4 === 0 && front - a.wall > 5.33 && front - a.wall < 6.55) {
        people.push({ ...at(a.wall + 1.35, 0.72), heading: yaw - Math.PI * 0.5, action: 'stand' })
      }
      const deep = front - a.wall > 6.55
      table(outer, 0.29, [2, 1, 2, 0, 2, 2, 1][(n + section) % 7])
      if (deep) table(outer - 2.79, 0.61, n % 3 === 0 ? 2 : 0)
      if (n % 3 === 1) {
        const high = at(front - 1.36, 0.755)
        props.add(trestle, high, yaw, 133, 38)
        props.shade(high, yaw, 3, 1.59)
        if (n % 2) people.push({ ...at(front - 1.38, 0.544), action: 'stand', heading: yaw + Math.PI })
      } else if (n % 3 === 0) {
        const pot = at(front - 0.095, 0.806)
        props.add(n % 2 === 0 ? palm : geraniums, pot, yaw, 148, 39)
        props.shade(pot, yaw, 1.29, 1.38)
      } else {
        table(outer, 0.736, n % 2 === 0 ? 2 : 0)
      }

      if (n === 0 || n === 6) {
        const r = front + 0.18,
          t = 0.42
        const foot = (side: number, h: number, delta: number) => at(r + side * 0.333, t + delta, h)
        for (const side of [-1, 1])
          for (const direction of [-1, 1]) {
            line(foot(side, 0, direction * 0.084), foot(side, 1.15, 0), 0.038, 0x865030)
          }
        for (const h of [0.176, 1.111])
          line(foot(-1, h, -0.084 * (1 - h / 1.15)), foot(1, h, -0.084 * (1 - h / 1.15)), 0.039, wood)
        signs.quad(
          foot(-1, 0.179, -0.071),
          foot(1, 0.179, -0.071),
          foot(1, 1.109, -0.003),
          foot(-1, 1.109, -0.003),
          ((section + n / 6) % 3) * 0.1875 + 0.003,
          0.508,
          0.181,
          0.484,
        )
        props.shade(at(r, t), yaw, 1.16, 1.18)
      }
    }
    const mesh = new THREE.Mesh(solid(frame), props.finish)
    mesh.name = 'Kasematten · ' + (section + 1)
    mesh.receiveShadow = mesh.castShadow = true
    root.add(mesh)
  }
  signs.build(root, lettering(), 'Kasematten · Volants & Tafeln')
  fittings(station, props)
}
