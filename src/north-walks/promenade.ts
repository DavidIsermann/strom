import { Group, Mesh } from 'three'
import { Builder, fabric, iron, stone, type P } from '../kaiserswerth/fabric'
import { offset, type Path } from '../world/path'
import { marketRamp, marketPoint, pavingHeight, type Bench } from './layout'

/** Painted iron ends, a slightly raked slatted back and a small brass plaque.
 * The origin is at ground level under the pelvis. Seats face local -Z. */
function seat(m: Builder, b: Bench) {
  m.at(b.x, b.y, b.z, -b.heading, () => {
    if (b.plinth) m.box(0, -0.24, -0.23, 2.44, 0.24, 1.44, stone(0x9b9587))
    const oak = 0x996340
    for (let i = 0; i < 5; i++) {
      m.box(0, 0.412, 0.185 - 0.106 * i, 2.02, 0.048, 0.098, i % 2 ? 0xab7247 : oak)
    }
    for (let i = 0; i < 4; i++) {
      m.box(0, 0.544 + 0.11 * i, 0.219 + 0.023 * i, 2.02, 0.097, 0.043, i % 2 ? oak : 0xac764e)
    }
    for (const x of [-0.84, 0.84]) {
      m.box(x, 0, -0.034, 0.132, 0.052, 0.543, iron)
      m.box(x, 0.353, -0.043, 0.082, 0.059, 0.556, iron)
      for (const sign of [-1, 1]) {
        m.beam([x, 0.029, -0.04 + sign * 0.19], [x, 0.37, -0.04 + sign * 0.12], 0.077, iron)
      }
      m.beam([x, 0.363, 0.204], [x, 0.966, 0.336], 0.065, iron)
      m.detail(1, () => {
        m.beam([x, 0.405, -0.188], [x, 0.656, -0.22], 0.041, iron)
        m.box(x, 0.65, 0.021, 0.082, 0.045, 0.528, iron)
        m.box(x, 0.695, 0.005, 0.081, 0.023, 0.48, oak)
        for (let i = 0; i < 4; i++)
          m.box(x, 0.582 + 0.11 * i, 0.195 + 0.023 * i, 0.019, 0.019, 0.009, iron)
      })
    }
    m.detail(1, () => {
      m.box(0, 0.784, 0.24, 0.237, 0.056, 0.012, 0xbf9756)
      m.box(0, 0.803, 0.231, 0.151, 0.01, 0.008, 0x76513a)
    })
  })
}

// The kerb is 17 cm wide. Meet its outer bevel and cover the gravel, without
// touching the asphalt. Stop at the existing rails and walls on the quay.
type Strip = [from: number, to: number, inner: number, outer: number, end?: number]
const park: Strip[][] = [
  [
    [14, 21, 1.47, 1.65, 4.52],
    [21, 300, 1.47, 4.52],
  ],
  [[300, 580, 1.47, 4.52]],
  [
    [580, 858, 1.47, 4.52],
    [858, 865, 1.47, 4.52, 1.65],
  ],
]
const quay: Strip[] = [
  [27889, 27894, 1.77, 1.97, 3.64],
  [27894, 27996, 1.77, 3.64],
  [27996, 28002, 1.77, 3.64, 3.19],
  [28002, 28084, 1.77, 3.19],
  [28084, 28088.5, 1.77, 3.69],
  [28088.5, 28109, 1.77, 3.19],
  [28109, 28243, 1.77, 3.28],
]
const market: Strip[] = [
  [27889, 28012, -1.77, -3.71],
  [28012, 28082, -1.77, -3.01],
  [28082, 28094, -1.77, -marketRamp[0][0]],
  [28094, 28114, -1.77, -3.98],
  [28114, 28243, -1.77, -3.32],
]

function pave(m: Builder, road: Path, [from, to, inner, outer, end = outer]: Strip, paint: number) {
  const count = Math.ceil((to - from) / 2)
  function row(i: number) {
    const t = i / count
    const p = road.at(from + t * (to - from))
    const across = outer + t * (end - outer)
    function at(d: number, rise = 0): P {
      const q = offset(p, d, pavingHeight + rise)
      return [q.x, q.y, q.z]
    }
    return [at(inner), at(across - Math.sign(across) * 0.13), at(across), at(across, -0.38)]
  }
  let a = row(0)
  function cap(r: P[]) {
    m.face(stone(0x716859), r[0], r[2], r[3], [r[0][0], r[3][1], r[0][2]])
  }
  cap(a)
  for (let i = 1; i <= count; i++) {
    const b = row(i)
    m.face(paint, a[0], a[1], b[1], b[0])
    m.face(stone(0x968d7f), a[1], a[2], b[2], b[1])
    m.face(stone(0x716859), a[2], a[3], b[3], b[2])
    a = b
  }
  cap(a)
}

function entrance(m: Builder, road: Path) {
  function at(s: number, i: number, up = 0): P {
    const { x, y, z } = marketPoint(road, s, i)
    return [x, y + up, z]
  }
  for (let i = 1; i < marketRamp.length; i++) {
    for (let s = 28082; s < 28094; s += 2)
      m.face(stone(0xab9987), at(s, i - 1), at(s, i), at(s + 2, i), at(s + 2, i - 1))
    for (const s of [28082, 28094])
      m.face(stone(0x716859), at(s, i - 1), at(s, i), at(s, i, -0.5), at(s, i - 1, -0.5))
  }
}

export function promenade(road: Path, benches: Bench[]) {
  const root = new Group()
  const { material, map } = fabric()
  function build(name: string, draw: (m: Builder) => void, bench: boolean) {
    const m = new Builder()
    draw(m)
    const { geometry, counts } = m.build()
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = true
    root.add(mesh)
    const { center, radius } = geometry.boundingSphere!
    return { mesh, center, limit: (radius + (bench ? 162 : 245)) ** 2, counts, bench }
  }
  const tiles = benches.map((b) => build('Rheinblick · Bank', (m) => seat(m, b), true))
  for (const stretches of park) {
    tiles.push(
      build(
        'Golzheim · Gehweg',
        (m) => {
          for (const strip of stretches) pave(m, road, strip, stone(0xaca592))
        },
        false,
      ),
    )
  }
  tiles.push(
    build(
      'Kaiserswerth · Markt und Anleger',
      (m) => {
        for (const strip of [...quay, ...market]) pave(m, road, strip, stone(0xab9987))
        entrance(m, road)
      },
      false,
    ),
  )

  return {
    root,
    update(x: number, z: number) {
      root.visible = false
      for (const { mesh, center, limit, counts, bench } of tiles) {
        const d = (x - center.x) ** 2 + (z - center.z) ** 2
        mesh.visible = d <= limit
        if (!mesh.visible) continue
        root.visible = true
        if (bench) {
          mesh.castShadow = d < 48 ** 2
          mesh.geometry.setDrawRange(0, counts[d < 36 ** 2 ? 1 : 0])
        }
      }
    },
    dispose() {
      root.clear()
      for (const { mesh } of tiles) mesh.geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
