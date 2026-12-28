import { Color, Vector3 } from 'three'
import type { Ground } from '../deichweg/profile'
import { clamp, mix, offset, Path, seeded } from '../world/path'
import type { Frame, Layer } from './batch'
import { bark, litter } from './atlas'

/** Private terraces above the towpath in Bockum, on either side of the public
 * steps from Am Damm. Course metres along, metres left of the riding line.
 * See README.md for the survey behind each item and for what is estimated. */
export type Layers = { crown: Layer; branches: Layer; shoots: Layer; skirt: Layer }
export const gardenSpan = { from: 24315, to: 24441.5 }
export const riverSteps = { at: 24329.75, width: 1.25, near: 2.3, far: 15.8 }
export const gates = [24404.4, 24434.15]
export const gardenReach = 95
// Single leaves cannot be told apart further up the bank than this.
const fine = 7.5

// The scene's bank is eased for the smoothed road and climbs up to four metres
// further back than DGM1. Move each surveyed offset to the matching height.
const bank = [
  [0, 0],
  [4.9, 5.1],
  [8.3, 10.6],
  [10.4, 12.6],
  [10.7, 12.95],
]
export function onBank(d: number) {
  const next = bank.findIndex(([real]) => real >= d)
  const i = next < 0 ? bank.length - 1 : Math.max(1, next)
  const [a, u] = bank[i - 1],
    [b, v] = bank[i]
  return mix(u, v, clamp((d - a) / (b - a), 0, 1))
}

// Individual rounded shrubs on the bed below the terraces, in decimetres from
// 24,330 m and from the riding line. Read off the state orthophoto.
const cushions =
  '39,60 44,70 50,57 63,78 67,62 77,81 82,53 83,67 99,59 101,73 112,66 118,72 125,51 131,60 131,76 142,55 145,71 152,63 154,51 159,69 164,80 166,59 185,64 189,51 195,61 199,75 206,55 208,77 212,61 222,60 227,74 231,56 236,75 240,56 241,69 251,59 253,73 262,56 264,68 277,54 280,72 288,62 291,80 300,74 307,55 308,74 314,66 319,53 320,76 327,61 329,72 340,55 340,80 343,64 358,64 360,83 361,52 367,73 368,57 380,74 384,55 385,65 398,57 411,82 412,60 422,81 429,60 442,73 448,63 461,60 466,78 488,72 494,62 499,76 524,57'

const greens = [0x74824a, 0x828b50, 0x5f7743, 0x8b8755, 0x6b7c50]
// Course metres, metres left, radius, height, tint. West of the steps first,
// then the groups that part the upper hedge, then the neighbours' plots.
const shrubs: number[][] = [
  [24316.6, 5.7, 1, 1.7, 0x5d7440],
  [24315.9, 9.9, 1.2, 2.3, 0x7a804a],
  [24318.5, 5.4, 0.9, 1.5, 0x71823f],
  [24318.2, 9.3, 1.3, 1.9, 0x4f683d],
  [24320, 7.4, 0.85, 1.2, 0x6e7750],
  [24321.8, 5.7, 0.72, 1.3, 0x8b8f48],
  [24323.4, 7.2, 1.05, 1, 0x62784a],
  [24323.9, 10, 0.95, 1.7, 0x73824a],
  [24325.8, 9.4, 1.35, 2.1, 0x546d42],
  [24326.6, 6.9, 0.98, 1.4, 0x4b6a3c],
  [24327.6, 11.9, 1.2, 2.5, 0x668349],
  [24327.6, 8.3, 0.72, 1.3, 0x5b7844],
  [24349.2, 11.1, 1.05, 1.8, 0x65833f],
  [24349.6, 12.7, 0.95, 2.3, 0x5b7a40],
  [24355.9, 12.2, 0.92, 2.2, 0x6f8b43],
  [24356.3, 10.9, 0.8, 1.6, 0x63803f],
  [24364.7, 12.5, 1.08, 2.4, 0x718356],
  [24372.7, 12.6, 0.92, 2.6, 0x72833f],
  [24391.6, 10.6, 0.7, 0.8, 0x5d7147],
  [24396.7, 10.9, 0.85, 0.9, 0x516843],
  [24393.4, 7.6, 0.5, 0.5, 0x7d8154],
  [24400.1, 8.4, 0.55, 0.6, 0x74794c],
  [24401.9, 9.1, 0.72, 0.8, 0x667348],
  [24387.7, 9.4, 0.62, 0.7, 0x80835a],
  [24406.2, 8.9, 0.8, 1.2, 0x586d43],
  [24407.4, 5.4, 1.55, 3.6, 0x7b8054],
  [24413.4, 10.6, 1.1, 1.5, 0x7c6f50],
  [24411.2, 12.4, 0.8, 0.9, 0x67784a],
]

const plaster = new Color(0xc6c1b3),
  concrete = new Color(0xa19b8e),
  boards = new Color(0xb39d7b),
  steel = new Color(0x929994),
  iron = new Color(0x3b4240),
  loam = new Color(0x51452f),
  cover = new Color(0x5d6b37)
const meadow = [0x727d45, 0x5f7038, 0x8d8a52].map((c) => new Color(c))
const up = new Vector3(0, 1, 0)

type Spot = [s: number, left: number]
type Hedge = {
  from: Spot
  to: Spot
  width: number
  height: [number, number]
  tint: number
  tile: number
}

const hedges: Hedge[] = [
  // Evergreen row beside the steps, uphill to downhill so that it faces the rider.
  { from: [24331.45, 14], to: [24331.45, 6.3], width: 1.3, height: [2.4, 2], tint: 0x4d6440, tile: 0 },
  // The level hedge along the towpath in front of the terraced house.
  {
    from: [24333.3, 4.16],
    to: [24383.7, 4.16],
    width: 1.16,
    height: [1.16, 1.12],
    tint: 0x72823f,
    tile: 1,
  },
  // Upper hedge, interrupted where the terraces are divided.
  {
    from: [24333.2, 11.85],
    to: [24348.1, 11.85],
    width: 1.5,
    height: [1.85, 1.85],
    tint: 0x5c7d3a,
    tile: 1,
  },
  {
    from: [24357.3, 12.2],
    to: [24363.7, 12.2],
    width: 0.95,
    height: [1.7, 1.75],
    tint: 0x638343,
    tile: 1,
  },
  {
    from: [24366, 12.05],
    to: [24371.8, 12.05],
    width: 1.2,
    height: [1.5, 1.65],
    tint: 0x6b7b42,
    tile: 0,
  },
  {
    from: [24373.7, 11.85],
    to: [24382.6, 11.85],
    width: 1.5,
    height: [1.65, 1.6],
    tint: 0x778447,
    tile: 1,
  },
  // Next plot: boundary, then a darker front with a gate at its far end.
  {
    from: [24384.75, 11.2],
    to: [24384.75, 5.1],
    width: 0.95,
    height: [1.8, 1.5],
    tint: 0x567341,
    tile: 1,
  },
  {
    from: [24384.5, 4.3],
    to: [24403.5, 4.3],
    width: 1,
    height: [1.55, 1.42],
    tint: 0x4c6639,
    tile: 0,
  },
  // Tall hedge of the last plot, with a second gate, and its far return.
  {
    from: [24409.2, 4.32],
    to: [24433.4, 4.32],
    width: 1.8,
    height: [3.4, 2.9],
    tint: 0x58743f,
    tile: 0,
  },
  {
    from: [24435.3, 4.32],
    to: [24440.6, 4.32],
    width: 1.8,
    height: [2.75, 2.7],
    tint: 0x58743f,
    tile: 0,
  },
  { from: [24440.2, 13.4], to: [24440.2, 5.6], width: 1.3, height: [2.5, 2.7], tint: 0x55703f, tile: 0 },
]

// From, to, front edge and height of the terrace above the ground at its rear.
const terraces = [
  [24332.75, 24348, 12.95, 0.75],
  [24350.6, 24355.1, 12.95, 0.75],
  [24357.1, 24363.4, 13.1, 0.75],
  [24366.2, 24371.7, 13.3, 0.75],
  [24373.8, 24381.1, 12.95, 0.75],
  [24387.4, 24403.6, 12.7, 0.4],
]

export function plantGardens(path: Path, ground: Ground, layers: Layers) {
  const { crown, branches, shoots, skirt } = layers
  const left = (s: number, d: number) => {
    const p = offset(path.at(s), -d)
    return ground(p.x, p.z)
  }
  // The offline terrain has a level bank and no houses. Build no terrace there.
  const sloping = left(24340, 13) - left(24340, 5) > 1.5
  const items: { s: number; draw: () => void }[] = []

  /** Local x follows the path, y is up from `floor` and z leads away from it. */
  function plant(s: number, d: number, margin: number, height: number, draw: (f: Frame) => void) {
    items.push({
      s,
      draw() {
        const frame: Frame = {
          at: path.at(s),
          side: -1,
          floor: left(s, d),
          edge: d - margin,
          height,
          reach: gardenReach,
        }
        draw(frame)
        for (const layer of Object.values(layers)) layer.finishPlant(frame)
      },
    })
  }

  function hedge({ from, to, width, height, tint, tile }: Hedge) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const count = Math.ceil(length / 1.2)
    const u = (to[0] - from[0]) / length,
      v = (to[1] - from[1]) / length
    const out = new Vector3(v, 0, -u)
    const along = new Vector3(u, 0, v)
    const spot = (t: number): Spot => [mix(from[0], to[0], t), mix(from[1], to[1], t)]
    // Shears leave a level line with slight dips, shared by neighbouring sections.
    const top = (i: number) => {
      const [s, d] = spot(i / count)
      return (
        left(s, d) + mix(...height, i / count) + 0.035 * Math.sin(i * 1.93) + 0.02 * Math.cos(i * 4.1)
      )
    }
    for (let i = 0; i < count; i++) {
      const [s, d] = spot((i + 0.5) / count)
      const half = 0.5 * width
      const parallel = Math.abs(u) > 0.5
      plant(s, d, parallel ? half : 0.5 * (length / count), 9, (frame) => {
        const random = seeded(Math.round(s * 911 + d * 37))
        const jitter = (n: number) => (2 * random() - 1) * n
        const step = length / count
        const a = top(i) - frame.floor,
          b = top(i + 1) - frame.floor
        frame.height = Math.max(a, b)
        const h = (a + b) / 2
        const place = (t: number, y: number, q: number) =>
          new Vector3(0, y, d).addScaledVector(along, t * step).addScaledVector(out, q)
        const root = (t: number, q: number) => {
          const p = place(t, 0, q)
          return left(s + p.x, p.z) - frame.floor - 0.12
        }
        const colour = new Color(tint)
        const deep = colour.clone().multiplyScalar(0.62)
        // An opaque, shaded interior keeps the clipped volume closed at any distance.
        const inner = half - 0.13
        const skin = (row: number, column: number): [number, number, number] => [
          [0.3, 0.62, 0.95][row] + 0.08 * Math.sin(3 * column + i),
          (i + column) % 2 ? 0.94 : 0.07,
          0.34 + 0.3 * row,
        ]
        for (const side of [1, -1]) {
          const rows = [0, 0.5, 1].map((y) =>
            [-0.5, 0.5].map((t) => {
              const foot = root(t, side * inner),
                crest = (t < 0 ? a : b) - 0.11
              return place(t, mix(foot, crest, y), side * inner)
            }),
          )
          crown.sheet(frame, rows, out.clone().multiplyScalar(side), deep, litter, skin)
        }
        const lid = [1, -1].map((side) =>
          [-0.5, 0.5].map((t) => place(t, (t < 0 ? a : b) - 0.11, side * inner)),
        )
        crown.sheet(frame, lid, up, deep, litter, (row, column) => [
          1.15,
          skin(row, column)[1],
          0.4 + row * 0.5,
        ])
        for (const t of [i ? 0 : -0.5, i === count - 1 ? 0.5 : 0]) {
          if (!t) continue
          const rows = [0, 0.5, 1].map((y) =>
            [1, -1].map((side) =>
              place(t, mix(root(t, side * inner), (t < 0 ? a : b) - 0.11, y), side * inner),
            ),
          )
          crown.sheet(frame, rows, along.clone().multiplyScalar(2 * t), deep, litter, skin)
        }

        // Twigs lie nearly in the clipped faces. Finer layers fill the cut.
        function twig(layer: Layer, tier: number, size: number, y: number, face: Vector3, t: number) {
          const cap = face === up
          const swing = Math.atan2(face.z, face.x) + Math.PI / 2
          const q = cap ? jitter(half - 0.1) : half - 0.07 + jitter(0.03)
          const tip = cap ? place(t, h - 0.03 + jitter(0.03), q) : place(0, y + 0.52 * size, 0)
          const joint = tip.clone()
          if (cap) joint.add(new Vector3(jitter(0.75), -0.34, jitter(0.75)).multiplyScalar(size))
          else {
            const end = Math.abs(face.dot(along)) > 0.5
            const w = end ? 0.5 * step - 0.06 : q
            tip
              .addScaledVector(face, w)
              .addScaledVector(end ? out : along, t * (end ? width - 0.2 : step))
            joint.copy(tip).addScaledVector(face, -0.36 * size)
            joint.y -= size
            joint.x += jitter(0.35 * size)
          }
          const normal = face.clone().multiplyScalar(cap ? 1 : 0.94)
          normal.y += 0.3
          normal.x += jitter(0.35)
          normal.z += jitter(0.35)
          const light = (0.44 + 0.42 * clamp(y / h, 0, 1)) * (1 + jitter(0.2))
          layer.spray(
            frame,
            joint,
            tip,
            size * 1.3,
            swing + jitter(0.5),
            normal.normalize(),
            colour.clone().multiplyScalar(light),
            4 * tier + (random() < 0.8 ? tile : Math.floor(3 * random())),
            0.12 + 0.12 * tier,
            0.32 + 0.36 * random(),
          )
        }
        const faces = [out]
        if (!i) faces.push(along.clone().negate())
        if (i === count - 1) faces.push(along)
        for (const [layer, tier, size, each] of [
          [crown, 0, 0.72, 2],
          [branches, 1, 0.5, 3],
          [shoots, 2, 0.31, 4],
        ] as const) {
          if (tier === 2 && d > fine) continue
          // Coarser foliage on the tall hedge, at the same cover.
          const scale = h > 2.4 ? 1.3 : 1
          for (const face of faces) {
            const rows = Math.max(1, Math.round(h / (0.92 * size * scale + 0.05)))
            for (let row = 0; row < rows; row++)
              for (let k = 0; k < each; k++) {
                const y = ((row + 0.35 + 0.4 * random()) * h) / rows
                twig(layer, tier, size * scale, y, face, (k + 0.5 + jitter(0.35)) / each - 0.5)
              }
          }
          for (let k = 0; k < each * (width > 1.4 ? 2 : 1); k++)
            twig(layer, tier, size, h, up, jitter(0.5))
        }
      })
    }
  }

  function shrub(s: number, d: number, r: number, h: number, tint: number) {
    plant(s, d, r + 0.12, h + 0.12, (frame) => {
      const random = seeded(Math.round(s * 703 + d * 91))
      const jitter = (n: number) => (2 * random() - 1) * n
      const family = Math.floor(3 * random())
      const colour = new Color(tint).multiplyScalar(0.92 + jitter(0.12))
      const big = r > 0.75
      for (const [layer, tier, count, size] of [
        [crown, 0, big ? 11 : 6, 1],
        [branches, 1, big ? 15 : 6, 0.66],
        [shoots, 2, big ? 22 : 8, 0.38],
      ] as const) {
        if (tier === 2 && d > fine) continue
        for (let j = 0; j < count; j++) {
          const phi = j * 2.4 + jitter(0.4) + tier
          const y = Math.sqrt((j + 0.5) / count)
          const reach =
            Math.sqrt(Math.max(0.05, 1 - (1.02 * y - 0.35) ** 2 * 1.6)) * r * (1 - 0.12 * random())
          const c = Math.cos(phi),
            z = Math.sin(phi)
          const tip = new Vector3(c * reach, h * (0.18 + 0.82 * y), d + z * reach)
          const joint = new Vector3(
            tip.x - c * size * r * 0.72,
            Math.max(-0.08, tip.y - size * mix(0.75, 0.5, y) * Math.min(h, 1.5 * r)),
            tip.z - z * size * r * 0.72,
          )
          const normal = new Vector3(c, 0.25 + 1.1 * y, z).normalize()
          layer.spray(
            frame,
            joint,
            tip,
            r * size * 1.6,
            phi + Math.PI / 2 + jitter(0.4),
            normal,
            colour.clone().multiplyScalar((0.4 + 0.45 * y) * (1 + jitter(0.18))),
            4 * tier + family,
            0.2 + 0.2 * tier,
            random(),
          )
        }
      }
    })
  }

  /** A mulched, overgrown bed draped onto the bank. The outline dips below it. */
  function bed(from: number, to: number, near: number, far: number, density: number) {
    const n = Math.ceil((to - from) / 1.6),
      m = Math.ceil((far - near) / 1.1)
    for (let i = 0; i < n; i++) {
      const s = mix(from, to, (i + 0.5) / n)
      plant(s, near + 1, 1, 9, (frame) => {
        const random = seeded(Math.round(s * 397 + near * 11))
        const step = (to - from) / n
        const node = (row: number, column: number) => {
          const x = (column - 0.5) * step,
            z = mix(near, far, row / m)
          const rim = !row || row === m || (!i && !column) || (i === n - 1 && !!column)
          const mound = 0.075 + 0.025 * Math.sin(1.7 * (s + x) + 2.3 * z)
          return new Vector3(x, left(s + x, z) - frame.floor + (rim ? -0.05 : mound), z)
        }
        crown.sheet(
          frame,
          Array.from({ length: m + 1 }, (_, row) => [node(row, 0), node(row, 1)]),
          new Vector3(0, 0.94, -0.34),
          loam.clone().lerp(cover, 0.75),
          litter,
          (row, column) => [
            0.86 + 0.16 * Math.sin(2.1 * row + 1.3 * (i + column)),
            (i + column) % 2 ? 0.95 : 0.06,
            0.34 + 0.6 * (row % 2),
          ],
        )
        // Low creepers. A few broad ones carry the green to the far view.
        for (const [layer, tier, share, size] of [
          [crown, 0, 0.8, 1],
          [branches, 1, 0.8, 0.72],
          [shoots, 2, 0.8, 0.42],
        ] as const) {
          const count = Math.round(density * share * step * (far - near) * 0.5)
          for (let j = 0; j < count; j++) {
            const x = (random() - 0.5) * step,
              z = mix(near + 0.35, tier === 2 ? Math.min(far, fine) : far - 0.3, random())
            const phi = random() * 2 * Math.PI
            const y = left(s + x, z) - frame.floor
            const tip = new Vector3(x + 0.5 * size * Math.cos(phi), 0, z + 0.5 * size * Math.sin(phi))
            tip.y = left(s + tip.x, tip.z) - frame.floor + 0.13 + 0.12 * random()
            layer.spray(
              { ...frame, edge: near - 0.3 },
              new Vector3(x - 0.3 * size * Math.cos(phi), y - 0.02, z - 0.3 * size * Math.sin(phi)),
              tip,
              size * 1.2,
              phi + Math.PI / 2,
              new Vector3(0.2 * Math.cos(phi), 0.95, -0.25).normalize(),
              new Color(greens[Math.floor(5 * random())]).multiplyScalar(0.44 + 0.2 * random()),
              4 * tier + Math.floor(3 * random()),
              0.12,
              random(),
            )
          }
        }
      })
    }
  }

  /** Short grass between shoulder and hedge, below the free camera. */
  function sward(from: number, to: number, near: number, far: number) {
    const n = Math.ceil((to - from) / 1.8)
    for (let i = 0; i < n; i++) {
      const s = mix(from, to, (i + 0.5) / n)
      plant(s, far, far - near, 0.42, (frame) => {
        const random = seeded(Math.round(s * 131))
        const node = (z: number, x: number) =>
          new Vector3(x, left(s + x, z) - frame.floor + (z < near ? -0.03 : 0.022), z)
        const half = (to - from) / n / 2
        crown.sheet(
          frame,
          [near - 0.12, near + 0.2, far + 0.35].map((z) => [node(z, -half), node(z, half)]),
          new Vector3(0, 0.98, -0.2),
          meadow[0],
          litter,
          (row, column) => [0.96 - 0.1 * (row % 2), (i + column) % 2 ? 0.95 : 0.06, 0.34 + 0.28 * row],
        )
        for (let k = 0; k < 11; k++) {
          const x = (random() - 0.5) * 1.8,
            z = mix(near + 0.22, far, random() ** 0.65)
          const root = new Vector3(x, left(s + x, z) - frame.floor - 0.03, z)
          const tip = root.clone()
          tip.x += (random() - 0.5) * 0.2
          tip.y += 0.13 + 0.15 * random()
          tip.z += (random() - 0.5) * 0.14
          ;(k % 3 ? skirt : branches).spray(
            frame,
            root,
            tip,
            0.36 + 0.24 * random(),
            (random() - 0.5) * 2.2,
            new Vector3(0, 0.6, -0.8),
            meadow[k % 3],
            12,
            0.3,
            random(),
          )
        }
      })
    }
  }

  // Masonry holds one smooth, neutral spot of the solid tile. A wider sample shows bark.
  function face(
    layer: Layer,
    frame: Frame,
    rows: Vector3[][],
    normal: Vector3,
    tint: Color,
    light = 1.3,
  ) {
    layer.sheet(frame, rows, normal, tint, bark, (row, column) => [
      light * (1 - 0.05 * ((row + column) % 2)),
      0.3242,
      0.1328,
    ])
  }
  function box(layer: Layer, frame: Frame, min: Vector3, max: Vector3, tint: Color, light = 1.3) {
    const p = (x: number, y: number, z: number) =>
      new Vector3(x ? max.x : min.x, y ? max.y : min.y, z ? max.z : min.z)
    face(
      layer,
      frame,
      [
        [p(0, 0, 0), p(1, 0, 0)],
        [p(0, 1, 0), p(1, 1, 0)],
      ],
      new Vector3(0, 0, -1),
      tint,
      light,
    )
    face(
      layer,
      frame,
      [
        [p(0, 0, 1), p(1, 0, 1)],
        [p(0, 1, 1), p(1, 1, 1)],
      ],
      new Vector3(0, 0, 1),
      tint,
      light,
    )
    face(
      layer,
      frame,
      [
        [p(0, 0, 0), p(0, 0, 1)],
        [p(0, 1, 0), p(0, 1, 1)],
      ],
      new Vector3(-1, 0, 0),
      tint,
      light,
    )
    face(
      layer,
      frame,
      [
        [p(1, 0, 0), p(1, 0, 1)],
        [p(1, 1, 0), p(1, 1, 1)],
      ],
      new Vector3(1, 0, 0),
      tint,
      light,
    )
    face(
      layer,
      frame,
      [
        [p(0, 1, 0), p(1, 1, 0)],
        [p(0, 1, 1), p(1, 1, 1)],
      ],
      up,
      tint,
      light * 1.06,
    )
  }

  /** Block steps which follow the bank and flatten into slabs at the bottom. */
  function flight(s: number, near: number, far: number, width: number) {
    const count = Math.round((far - near) / 0.36)
    const run = (far - near) / count
    let level = left(s, near)
    const tops = Array.from({ length: count }, (_, i) => {
      const target = Math.max(...[-0.5, 0, 0.5].map((x) => left(s + x * width, near + (i + 1) * run)))
      level = Math.max(level, target + 0.02)
      return level
    })
    for (let i = 0; i < count; i += 6) {
      const z0 = near + i * run
      plant(s, z0 + 1, 1, 9, (frame) => {
        const random = seeded(Math.round(z0 * 511))
        for (let k = i; k < Math.min(count, i + 6); k++) {
          const z = near + k * run
          const y = tops[k] - frame.floor,
            before = (k ? tops[k - 1] : tops[0] - 0.1) - frame.floor
          const w = width / 2
          const light = 0.98 + 0.12 * random()
          const point = (x: number, h: number, d: number) => new Vector3(x * w, h, d)
          face(
            crown,
            frame,
            [
              [point(-1, before - 0.03, z), point(1, before - 0.03, z)],
              [point(-1, y, z), point(1, y, z)],
            ],
            new Vector3(0, 0, -1),
            concrete,
            light * 0.8,
          )
          face(
            crown,
            frame,
            [
              [point(-1, y, z), point(1, y, z)],
              [point(-1, y, z + run), point(1, y, z + run)],
            ],
            up,
            concrete,
            light * 1.1,
          )
          for (const x of [-1, 1])
            face(
              crown,
              frame,
              [
                [point(x, before - 0.22, z), point(x, y - 0.24, z + run)],
                [point(x, y, z), point(x, y, z + run)],
              ],
              new Vector3(x, 0, 0),
              concrete,
              light * 0.85,
            )
        }
      })
    }
    return (d: number) => tops[clamp(Math.floor((d - near) / run), 0, count - 1)]
  }

  function handrail(s: number, near: number, far: number, level: (d: number) => number) {
    const n = Math.round((far - near) / 1.7)
    for (let i = 0; i < n; i++) {
      const a = mix(near, far, i / n),
        b = mix(near, far, (i + 1) / n)
      plant(s, a + 1, 1, 9, (frame) => {
        const y0 = level(a) - frame.floor,
          y1 = level(b) - frame.floor
        const r = 0.024
        box(crown, frame, new Vector3(-r, y0 - 0.1, a - r), new Vector3(r, y0 + 0.9, a + r), steel)
        for (const [x, h, k] of [
          [-r, 0.9, 0],
          [r, 0.9, 0],
          [0, 0.945, 1],
        ]) {
          const w = k ? r : 0
          face(
            crown,
            frame,
            [
              [
                new Vector3(x - w, y0 + h - (k ? 0 : 0.045), a),
                new Vector3(x - w, y1 + h - (k ? 0 : 0.045), b),
              ],
              [
                new Vector3(x + w, y0 + h + (k ? 0 : 0.045), a),
                new Vector3(x + w, y1 + h + (k ? 0 : 0.045), b),
              ],
            ],
            k ? up : new Vector3(Math.sign(x), 0, 0),
            steel,
          )
        }
      })
    }
  }

  function gate(s: number, d: number, width: number, height: number) {
    plant(s, d, 0.2, 9, (frame) => {
      const w = width / 2
      for (const x of [-w - 0.12, w + 0.12])
        box(
          crown,
          frame,
          new Vector3(x - 0.13, -0.2, d - 0.14),
          new Vector3(x + 0.13, height + 0.12, d + 0.14),
          plaster,
        )
      const n = Math.round(width / 0.13)
      for (let i = 0; i <= n; i++) {
        const x = mix(-w + 0.04, w - 0.04, i / n)
        face(
          branches,
          frame,
          [
            [new Vector3(x - 0.012, 0.08, d), new Vector3(x + 0.012, 0.08, d)],
            [new Vector3(x - 0.012, height - 0.03, d), new Vector3(x + 0.012, height - 0.03, d)],
          ],
          new Vector3(0, 0, -1),
          iron,
        )
      }
      for (const y of [0.1, height - 0.05])
        box(
          branches,
          frame,
          new Vector3(-w, y - 0.025, d - 0.02),
          new Vector3(w, y + 0.025, d + 0.02),
          iron,
        )
    })
  }

  function terrace([from, to, front, rise]: number[], tint: Color) {
    const mid = (from + to) / 2
    const base = Math.max(...[from, mid, to].map((s) => left(s, 14.4))) + rise
    const n = Math.ceil((to - from) / 2.6)
    for (let i = 0; i < n; i++) {
      const s = mix(from, to, (i + 0.5) / n)
      plant(s, front, 0.1, 9, (frame) => {
        const w = (to - from) / n / 2
        const y = base - frame.floor
        const foot = (x: number, z: number) => left(s + x, z) - frame.floor - 0.15
        const rows = [0, 1].map((k) => [-w, w].map((x) => new Vector3(x, k ? y : foot(x, front), front)))
        face(crown, frame, rows, new Vector3(0, 0, -1), tint, 1.05)
        box(
          crown,
          frame,
          new Vector3(-w, y, front - 0.06),
          new Vector3(w, y + 0.09, front + 0.26),
          plaster,
          1.2,
        )
        for (const x of [i ? 0 : -w, i === n - 1 ? w : 0]) {
          if (!x) continue
          // Close the sides back to the house.
          face(
            crown,
            frame,
            [0, 1].map((k) => [front, 13.7, 14.5].map((z) => new Vector3(x, k ? y : foot(x, z), z))),
            new Vector3(Math.sign(x), 0, 0),
            tint,
          )
        }
      })
    }
  }

  /** Low boundary walls running up the bank, stepped with it. */
  function boundary(s: number, near: number, far: number, height: number) {
    const n = Math.ceil((far - near) / 1.4)
    for (let i = 0; i < n; i++) {
      const a = mix(near, far, i / n),
        b = mix(near, far, (i + 1) / n)
      plant(s, a, 0.1, 9, (frame) => {
        const y = left(s, b) - frame.floor + height
        box(crown, frame, new Vector3(-0.12, -0.25, a), new Vector3(0.12, y, b), plaster, 1.05)
      })
    }
  }

  for (const plan of hedges) hedge(plan)
  for (const pair of cushions.split(' ')) {
    const [x, d] = pair.split(',').map((n) => Number(n) / 10)
    const random = seeded(Math.round(x * 5113 + d * 77))
    random()
    shrub(
      24330 + x,
      onBank(d),
      0.6 + 0.24 * random(),
      0.78 + 0.4 * random(),
      greens[Math.floor(5 * random())],
    )
  }
  for (const [s, d, r, h, tint] of shrubs) shrub(s, d, r, h, tint)
  // A closer row of perennials along the edge of the timber deck.
  for (let s = 24387.6, i = 0; s < 24403.4; s += 0.74 + 0.16 * Math.sin(i++ * 2.3))
    shrub(
      s,
      12.05 + 0.12 * Math.sin(i * 1.7),
      0.4 + 0.05 * Math.cos(i * 3.1),
      0.55 + 0.12 * Math.sin(i * 4.7),
      i % 4 ? 0x8a7a52 : 0x718050,
    )
  bed(24315, 24328.9, 4.7, 11.6, 0.8)
  bed(24332.3, 24383.8, 4.9, 12.8, 1)
  bed(24385.2, 24403.7, 5, 12.6, 1.2)
  bed(24405.5, 24409.2, 4.6, 14.2, 1)
  bed(24409.2, 24415.6, 5.4, 13.9, 1)
  sward(24315.5, 24328.7, 2.7, 4.7)
  sward(24331.8, 24383.5, 2.7, 3.6)
  sward(24384.6, 24403.3, 2.7, 3.75)
  sward(24405.4, 24414.6, 2.7, 3.4)
  const level = flight(riverSteps.at, riverSteps.near, riverSteps.far, riverSteps.width)
  if (sloping) {
    handrail(riverSteps.at - riverSteps.width / 2 - 0.07, 6.2, 15.4, level)
    for (const plan of terraces) terrace(plan, plan[3] > 0.5 ? plaster : boards)
    boundary(24383.95, 11.5, 14.2, 1.2)
    boundary(24407.75, 10.6, 13.9, 1)
  }
  // The pale post at the foot of the public steps shows on the photograph.
  plant(24331.05, 4.6, 0.1, 9, (frame) =>
    box(crown, frame, new Vector3(-0.09, -0.2, 4.62), new Vector3(0.09, 1.05, 4.88), plaster),
  )
  gate(gates[0], 4.1, 1.05, 1.15)
  gate(gates[1], 4.1, 1.1, 1.3)
  flight(gates[0], 5.2, 12.3, 1)
  flight(gates[1], 5.4, 9.4, 1)

  return items.sort((a, b) => a.s - b.s)
}
