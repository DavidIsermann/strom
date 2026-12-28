import { Group, Mesh } from 'three'
import { palaceMasonry } from './bond'
import { basilica, mill, remigius } from './churches'
import { townLighting } from './dusk'
import { Builder, blue, brick, clinker, fabric, lime, pi, tile } from './fabric'
import {
  burghof,
  customs,
  entrance,
  ferryInn,
  freiheit,
  garden,
  inn,
  jupp,
  stiftsplatz,
  werth,
} from './houses'
import { milestone } from './milestone'
import { palace } from './palace'
import { dyke, slipway, terrace, waterfront, type Options, type Ground } from './river'

type Plot = [x: number, z: number, radius: number, angle: number, model: (m: Builder) => void]
type Site = {
  name: string
  plots: Plot[]
  ranges: [number, number, number]
  along?: (m: Builder, options: Options, ground: Ground) => void
}

const homes: Site['ranges'] = [94, 308, 830]
const sites: Site[] = [
  {
    name: 'Bockumer Ufer · Gartenwirtschaft am Hasselberg',
    ranges: homes,
    plots: [
      [-3807.8, -11755.7, 10, 2.025, garden],
      [-3848, -11754, 0, 2.48, entrance],
      [-3807.1, -11769.5, 6.1, 0.37, (m) => inn(m, 10, 8.52, 3.54, 2.65, clinker, blue, 3, 1)],
    ],
  },
  {
    name: 'Wittlaer · Schwarzbach am Leinpfad',
    ranges: [90, 210, 390],
    plots: [],
    along: (m, o) => dyke(m, o.route, -2439, -10280, 24),
  },
  {
    name: 'Wittlaer · St. Remigius',
    ranges: [148, 536, 1510],
    plots: [[-2204, -10135.6, 0, -0.52, remigius]],
  },
  {
    name: 'Wittlaer · Brand’s Jupp',
    ranges: [115, 322, 770],
    plots: [
      [-2243.9, -10127.6, 8.8, 0.998, jupp],
      [
        -2236.4,
        -10132.6,
        6.9,
        0.998,
        (m) => inn(m, 19.4, 6.28, 9.85, 4.05, brick(0xb17256), blue, 6, 3),
      ],
    ],
  },
  {
    name: 'Wittlaer · Myriameterstein LIX',
    ranges: [48, 125, 270],
    plots: [],
    along: (m, o, ground) => milestone(m, o.route, ground),
  },
  {
    name: 'Wittlaer · Haus Werth',
    ranges: homes,
    plots: [[-2266.3, -9391.6, 9.9, -0.333, werth]],
    along: (m, o) => dyke(m, o.route, -2282, -9392, 64, true),
  },
  {
    name: 'Kaiserswerth · Stadt- und Stiftsmühle',
    ranges: [115, 481, 1430],
    plots: [[-2463.2, -8113.8, 6, 0, mill]],
  },
  {
    name: 'Herbert-Eulenberg-Weg · Schiffsanleger',
    ranges: [133, 325, 590],
    plots: [],
    along: (m, o) => waterfront(m, o, 'landing'),
  },
  {
    name: 'Kaiserswerth · Markt und Altes Zollhaus',
    ranges: [94, 335, 995],
    plots: [
      [-2527, -8022, 5.9, 2.073, (m) => inn(m, 13.7, 5.17, 4.37, 2.16, clinker, tile, 4, 1)],
      [
        -2532.8,
        -8004.6,
        10.8,
        2.07,
        (m) => inn(m, 19.58, 11.44, 14.61, 6.15, brick(0x87523b), blue, 6, 4, undefined, 4.78),
      ],
      [-2543.1, -7990.6, 6.8, 2.068, (m) => inn(m, 15.04, 6.72, 7.77, 3.39, clinker, tile, 5, 2)],
      [-2536.8, -7971.4, 8.22, 0.13, customs],
      [
        -2563,
        -7951.34,
        8.17,
        2.119,
        (m) => inn(m, 13.81, 10.14, 8.48, 4.5, 0xe5e3d8, blue, 4, 2, 0x444e43, 3.77),
      ],
      [-2549.1, -7949.9, 8, 0.266, (m) => inn(m, 16.33, 8.15, 8.38, 4.27, lime, tile, 5, 2)],
      [-2572.4, -7940.9, 4.56, 2.114, (m) => inn(m, 11.66, 4.27, 4.19, 2.37, clinker, blue, 4, 1)],
    ],
  },
  {
    name: 'Kaiserswerth · Rheinufermauer und Schiffsanker',
    ranges: [127, 307, 565],
    plots: [],
    along: (m, o) => waterfront(m, o, 'quay'),
  },
  {
    name: 'Kaiserswerth · Suitbertus-Stiftsplatz',
    ranges: homes,
    plots: [
      [-2576.8, -7912.1, 7.93, 0.222, stiftsplatz],
      [
        -2581.4,
        -7893.4,
        6.61,
        1.79,
        (m) => inn(m, 12.58, 9.2, 7.93, 4.41, 0xeae3ce, blue, 4, 2, 0x345248, 4.12),
      ],
      [
        -2585,
        -7876.7,
        7.68,
        1.871,
        (m) => inn(m, 13.36, 10.35, 8.71, 5.73, 0xeee4cc, blue, 4, 2, 0x38443e, 4.23),
      ],
      [
        -2593.3,
        -7821.5,
        5.45,
        0.111,
        (m) => inn(m, 9.13, 8.41, 6.64, 3.82, 0xd4b782, tile, 3, 2, 0x48626b),
      ],
    ],
  },
  {
    name: 'Kaiserswerth · St. Suitbertus',
    ranges: [109, 421, 1450],
    plots: [[-2609.15, -7845.2, 0, 0.052, basilica]],
  },
  {
    name: 'Kaiserpfalz · Palas und Klever Turm',
    ranges: [92, 412, 1050],
    plots: [[-2669.74, -7758.81, 0, pi / 2 + 0.2225, palace]],
  },
  {
    name: 'Kaiserswerth · Burghof und Haus Freiheit',
    ranges: homes,
    plots: [
      [-2650, -7667.4, 6.2, 1.714, burghof],
      [-2678.6, -7667.8, 6.24, 0.18, (m) => inn(m, 13.21, 6.05, 3.71, 2.64, lime, tile, 4, 1)],
      [-2693.2, -7661.71, 0, 1.99, terrace],
      [-2660.4, -7630.4, 6.54, 1.765, freiheit],
    ],
    along: (m, o) => waterfront(m, o, 'burghof'),
  },
  {
    name: 'Kaiserswerth · Alte Rheinfähre',
    ranges: homes,
    plots: [
      [-2799.8, -7315.8, 10.93, 2.086, ferryInn],
      [-2815.3, -7306.8, 7.12, 0.52, (m) => inn(m, 15.2, 8.36, 7.32, 3.94, brick(0x975e49), blue, 5, 2)],
    ],
  },
  { name: 'Langst–Kaiserswerth · Fähranleger', ranges: [128, 338, 694], plots: [], along: slipway },
]

// Circles for the building filter in the city layer. Use several
// small circles for elongated monuments and the mill's two annexes.
export const exclusions: { x: number; z: number; radius: number }[] = [
  ...sites.flatMap((site) =>
    site.plots.filter((p) => p[2] > 0).map(([x, z, radius]) => ({ x, z, radius })),
  ),
  ...[
    [-2193, -10142, 12.3],
    [-2202, -10137, 4.7],
    [-2472, -8115, 5.94],
    [-2472, -8093, 9.6],
    [-2602, -7845, 10.1],
    [-2587, -7844, 12.71],
    [-2575, -7844, 15.9],
    [-2561, -7842, 10.81],
    [-2663, -7742, 20.2],
    [-2673, -7717, 11.7],
    [-2657, -7723, 6.4],
    [-2664, -7766, 9.23],
    [-2661, -7669, 5.92],
  ].map(([x, z, radius]) => ({ x, z, radius })),
]

export function createOldTowns(options: Options, ground: Ground) {
  const root = new Group()
  root.name = 'Niederrhein · Historische Rheinfront'
  const { material, map } = fabric()
  const bonds = palaceMasonry(material)
  const lighting = townLighting(material)
  const lamps: Builder['lamps'] = []
  const landmarks = new Map([
    [remigius, 'remigius'],
    [basilica, 'basilica'],
    [palace, 'palace'],
    [mill, 'mill'],
  ] as const)
  const batches = sites.flatMap((site) => {
    const m = new Builder()
    for (const [x, z, , angle, model] of site.plots) {
      const y = ground(x, z)
      const landmark = landmarks.get(model)
      m.wash = landmark ? lighting.foundation(landmark, x, y, z, angle) : 0
      m.at(x, y, z, angle, () => model(m))
    }
    m.wash = 0
    site.along?.(m, options, ground)
    lamps.push(...m.lamps)
    const { geometry, counts } = m.build()
    if (!counts[2]) {
      geometry.dispose()
      return []
    }
    const mesh = new Mesh(geometry, material)
    mesh.name = site.name
    mesh.receiveShadow = true
    root.add(mesh)
    const { x, z } = geometry.boundingSphere!.center
    return [{ mesh, x, z, counts, ranges: site.ranges }]
  })

  function update(x: number, z: number, _timeSeconds: number) {
    lighting.update(x, z)
    for (const batch of batches) {
      const { mesh, counts, ranges } = batch
      const d2 = (x - batch.x) ** 2 + (z - batch.z) ** 2
      const [near, mid, far] = ranges
      mesh.visible = d2 < far * far
      if (!mesh.visible) continue
      const tier = d2 < near * near ? 2 : d2 < mid * mid ? 1 : 0
      mesh.castShadow = d2 < (mesh.geometry.boundingSphere!.radius + 51) ** 2
      mesh.geometry.setDrawRange(0, counts[tier])
    }
  }

  function dispose() {
    if (!batches.length) return
    root.removeFromParent()
    for (const { mesh } of batches) mesh.geometry.dispose()
    batches.length = 0
    material.dispose()
    map.dispose()
    bonds.dispose()
    root.clear()
  }

  update(0, 0, 0)
  return { root, lamps: Object.freeze(lamps), setDusk: lighting.setDusk, update, dispose }
}
