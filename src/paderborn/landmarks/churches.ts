import { type Builder, type P, accent, brick, iron, pane, stone } from '../../kaiserswerth/fabric'
import { disc, lancet, louvre, romanesque, rose, tracery, twin } from './openings'
import { ashlar, gilt, limestone, patina, quoin, redTile, shadow, slateRoof } from './paints'
import { shell, wall, type XZ } from './shell'

const render = 0xe4ddcd
const grey = 0xb9b2a2

/** The four corners of a tower, clockwise seen from above so that wall() faces outside. */
type Corners = [XZ, XZ, XZ, XZ]

function sides(m: Builder, corners: Corners, build: (length: number, side: number) => void) {
  corners.forEach((a, i) => wall(m, a, corners[(i + 1) % 4], (n) => build(n, i)))
}

const mean = (c: Corners): XZ => [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]

function spike(m: Builder, x: number, z: number, y: number, size = 1.6) {
  m.round(x, z, y - 0.2, y + 0.3, 0.24, 0.24, gilt, 8)
  m.at(x, 0, z, 0.4, () => {
    m.box(0, y + 0.2, 0, 0.1, size, 0.1, iron)
    m.box(0, y + 0.2 + size * 0.6, 0, size * 0.5, 0.1, 0.1, iron)
  })
}

/** Rhombic helm. A flat face needs tip + eaves = twice the gable, which the DOM1 confirms. */
function rhombic(
  m: Builder,
  corners: Corners,
  eaves: number,
  tip: number,
  wallPaint: number,
  roof: number,
) {
  const gable = (eaves + tip) / 2
  const [cx, cz] = mean(corners)
  const top: P = [cx, tip, cz]
  const mid = corners.map((a, i): P => {
    const b = corners[(i + 1) % 4]
    return [(a[0] + b[0]) / 2, gable, (a[1] + b[1]) / 2]
  })
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4]
    m.face(wallPaint, [a[0], eaves, a[1]], [b[0], eaves, b[1]], mid[i])
    m.face(roof, [a[0], eaves, a[1]], mid[i], top, mid[(i + 3) % 4])
  })
  spike(m, cx, cz, tip)
}

function shaft(m: Builder, corners: Corners, base: number, top: number, paint: number) {
  sides(m, corners, (n) => m.panel(0, base, 0, n, top - base, paint))
}

export function abdinghof(m: Builder) {
  shell(m, 'abdinghof', {
    wall: limestone,
    roof: slateRoof,
    parts: { d56e: { roof: patina }, '5c14': { roof: patina } },
  })
  // West front with the two saddleback towers, left to right from north to south.
  wall(m, [65, 474.4], [67, 492.5], (n) => {
    for (const s of [-1, 1]) {
      const x = s * n * 0.336
      for (const k of [-1, 0, 1]) romanesque(m, x + k * 1.25, 41.4, 0.85, 2.7, ashlar, louvre)
      rose(m, x, 46.5, 0.05, 0.62, ashlar, 4)
      for (const y of [37.2, 30.4, 26.6, 20.8]) romanesque(m, x, y, 0.7, 1.4, ashlar)
      romanesque(m, x, 12.7, 1.4, 2.6, ashlar, 0x4b3526)
      for (const k of [-1, 1]) m.box(x + k * n * 0.158, 13, 0, 0.5, 32, 0.12, quoin)
    }
    m.box(0, 29, 0.05, n, 0.25, 0.25, ashlar)
    for (const k of [-1, 0, 1]) romanesque(m, k * 1.5, 29.8, 0.9, 2.3, ashlar)
    for (const s of [-1, 1]) romanesque(m, s * 0.75, 25, 0.7, 1.3, ashlar)
    lancet(m, 0, 12.7, 0.05, 6.4, 10, quoin, true, 6)
    lancet(m, 0, 12.7, 0.09, 5.7, 9.6, limestone, true, 6)
    for (const k of [-1, 0, 1])
      m.at(0, 0, 0.08, 0, () => romanesque(m, k * 0.95, 19.2, 0.62, 2.5, ashlar))
    lancet(m, 0, 12.7, 0.14, 4.2, 5.4, ashlar, true, 6)
    lancet(m, 0, 12.7, 0.19, 2.2, 4.1, 0x32291f, true, 6)
  })
  // Bell openings on the free sides of both towers.
  for (const [a, b] of [
    [
      [70.4, 473.8],
      [65, 474.4],
    ],
    [
      [65.5, 479.4],
      [70.9, 478.8],
    ],
    [
      [71.5, 486],
      [66.3, 486.6],
    ],
    [
      [67, 492.5],
      [72.1, 492],
    ],
    [
      [70.9, 478.8],
      [70.4, 473.8],
    ],
    [
      [72.1, 492],
      [71.5, 486],
    ],
  ] as [XZ, XZ][])
    wall(m, a, b, () => {
      for (const k of [-1, 0, 1]) romanesque(m, k * 1.2, 41.4, 0.8, 2.6, ashlar, louvre)
    })
  for (const [a, b, y, h] of [
    [[107.9, 473.2], [70.7, 476.9], 24.6, 3.4],
    [[72.2, 489.2], [109.1, 485.2], 24.6, 3.4],
    [[107.3, 466.8], [70, 470.9], 14.8, 4.1],
    [[72.6, 495.8], [109.8, 491.8], 14.8, 4.1],
  ] as [XZ, XZ, number, number][])
    wall(m, a, b, (n) => {
      for (let i = 0; i < 8; i++) romanesque(m, ((i - 3.5) * n) / 8, y, 1.3, h, ashlar)
    })
}

/** Street front of the Augustinian convent church, close to the riding line. */
export function michaelskloster(m: Builder, ground: (x: number, z: number) => number) {
  shell(m, 'michaelskloster', { wall: grey, roof: slateRoof })
  const y = ground(114, 313.6)
  const dress = stone(0xc1ae92)
  const facadeBrick = brick(0xb17b66)
  wall(m, [118, 317.95], [110.35, 309.5], (n) => {
    const w = n + 0.4
    const second = y + 6.2,
      foot = 19.9
    m.box(0, y - 2, 0.05, w, foot - y + 2, 0.5, facadeBrick)
    m.box(0, y - 2, 0.12, w + 0.2, 3, 0.6, dress)
    const pilasters = [-0.47, -0.2, 0.2, 0.47]
    for (const k of pilasters) {
      m.box(k * w, y, 0.35, 0.85, second - y, 0.35, dress)
      m.box(k * w, second + 0.7, 0.35, 0.8, foot - second - 0.7, 0.35, dress)
      m.box(k * w, second - 0.5, 0.4, 1.1, 0.5, 0.5, dress)
      m.box(k * w, foot - 0.55, 0.4, 1.05, 0.5, 0.5, dress)
    }
    for (const h of [second, foot]) m.box(0, h, 0.35, w + 0.5, 0.65, 0.9, dress)
    m.at(0, 0, 0.3, 0, () => romanesque(m, 0, y + 1.9, 1.7, 3.3, dress))
    m.at(0, 0, 0.3, 0, () => romanesque(m, 0, second + 1.3, 1.8, 4, dress))
    for (const s of [-1, 1]) {
      m.at(0, 0, 0.3, 0, () => rose(m, s * w * 0.335, second + 4.9, 0.02, 0.62, dress, 4))
      lancet(m, s * w * 0.335, y + 1.6, 0.34, 1.3, 2.9, dress, true)
      lancet(m, s * w * 0.335, second + 1.2, 0.34, 1.2, 2.4, dress, true)
    }
    // Upper stage with scrolls and a segmental pediment.
    m.box(0, foot + 0.6, 0.05, w * 0.52, 6.3, 0.5, facadeBrick)
    for (const s of [-1, 1]) {
      m.box(s * w * 0.22, foot + 0.6, 0.35, 0.75, 5.2, 0.35, dress)
      const scroll: [number, number][] = [
        [0.5, 0.6],
        [0.46, 1.9],
        [0.38, 2.5],
        [0.31, 3.8],
        [0.28, 5.4],
      ]
      scroll.slice(1).forEach(([k, h], i) => {
        const [j, g] = scroll[i]
        m.face(
          facadeBrick,
          [s * j * w, foot + 0.6, 0.2],
          [s * j * w, foot + g, 0.2],
          [s * k * w, foot + h, 0.2],
          [s * k * w, foot + 0.6, 0.2],
        )
        m.beam([s * j * w, foot + g, 0.25], [s * k * w, foot + h, 0.25], 0.4, dress, 0.7)
      })
      m.round(s * w * 0.47, 0.25, foot + 2, foot + 3, 0.3, 0.12, dress, 8)
    }
    m.box(0, foot + 5.8, 0.35, w * 0.56, 0.5, 0.9, dress)
    lancet(m, 0, foot + 6.2, 0.4, w * 0.46, 2.5, dress, true, 6)
    disc(m, 0, foot + 7.1, 0.5, 0.55, quoin, 10)
    lancet(m, 0, foot + 1.3, 0.36, 1.5, 3.8, dress, true)
    m.round(0, 0.5, foot + 1.8, foot + 3.9, 0.35, 0.16, quoin, 8)
    m.detail(1, () => {
      for (const s of [-1, 1])
        for (const h of [y + 5.2, second + 0.95]) m.panel(s * w * 0.335, h, 0.34, 1.5, 0.35, dress)
    })
  })
  for (const [a, b] of [
    [
      [109.3, 310.6],
      [84.3, 333.9],
    ],
    [
      [91, 341.1],
      [117.9, 317.9],
    ],
  ] as [XZ, XZ][])
    wall(m, a, b, (n) => {
      // Seven bays between the surveyed buttresses.
      for (let i = 0; i < 7; i++) romanesque(m, ((i - 3) * n) / 7, 14.4, 1.9, 3.7, 0x9c9486)
    })
}

/** Measured volumes only. No free photograph shows their windows well enough. */
export function chapels(m: Builder) {
  shell(m, 'alexius', { wall: render, roof: slateRoof })
  m.round(138.6, 455.2, 26, 31, 0.95, 0.9, render, 8)
  m.round(138.6, 455.2, 31, 33.8, 1.25, 0, slateRoof, 8)
  shell(m, 'bartholomaeus', { wall: limestone, roof: patina })
}

export function marktkirche(m: Builder) {
  shell(m, 'marktkirche', { wall: render, roof: redTile })
  // Jesuit front: white fields between giant orders of brown sandstone.
  const brown = stone(0xa98a63)
  wall(m, [153.5, 751.25], [128.4, 748.1], (n) => {
    const upper = 14.6
    m.box(0, 21, -0.25, n, 23, 0.6, render)
    m.box(0, 44, -0.25, upper, 13, 0.6, render)
    for (const k of [-0.475, -0.33, -0.235, 0.235, 0.33, 0.475]) {
      m.box(k * n, 24, 0.2, 1.3, 19.2, 0.5, brown)
      m.box(k * n, 24, 0.25, 1.6, 2.6, 0.7, brown)
      m.box(k * n, 42.3, 0.25, 1.6, 0.8, 0.7, brown)
    }
    for (const s of [-1, 1]) {
      m.box(s * (upper / 2 - 1.1), 44.9, 0.2, 2, 11.4, 0.5, brown)
      m.box(s * n * 0.34, 43, 0.3, n * 0.33, 1.4, 1, brown)
      // Volutes beside the upper storey, urns on the corners.
      m.box(s * n * 0.4, 44.4, 0.1, n * 0.2, 2, 0.5, render)
      m.beam([s * n * 0.48, 46.6, 0.1], [s * n * 0.31, 46.6, 0.1], 0.35, brown, 0.7)
      disc(m, s * n * 0.36, 48.5, 0.2, 1.7, brown, 14)
      disc(m, s * n * 0.365, 48.6, 0.26, 0.85, render, 12)
      m.box(s * n * 0.475, 46.6, 0.1, 1.2, 1.2, 0.9, brown)
      m.round(s * n * 0.475, 0.1, 47.8, 48.9, 0.45, 0.2, brown, 8)
      m.round((s * upper) / 2, 0.1, 57.7, 58.7, 0.4, 0.18, brown, 8)
      m.at(0, 0, 0.1, 0, () => romanesque(m, s * n * 0.285, 36.3, 1.5, 4, brown))
      disc(m, s * n * 0.285, 31.2, 0.12, 1.15, brown)
      disc(m, s * n * 0.285, 31.2, 0.18, 0.8, accent(pane, 'archGlass'))
    }
    m.box(0, 56.4, 0.3, upper + 0.8, 1.2, 1, brown)
    m.face(brown, [-upper * 0.46, 57.6, 0.5], [upper * 0.46, 57.6, 0.5], [0, 60.4, 0.5])
    disc(m, 0, 58.6, 0.56, 0.7, gilt)
    spike(m, 0, 0.4, 60.4, 2.4)
    disc(m, 0, 51.6, 0.12, 1.2, brown)
    disc(m, 0, 51.6, 0.18, 0.9, accent(pane, 'archGlass'))
    m.at(0, 0, 0.1, 0, () => tracery(m, 0, 32.6, 3.2, 12, 3, brown, true))
    lancet(m, 0, 24, 0.25, 4.6, 5.6, brown, true, 6)
    lancet(m, 0, 24, 0.32, 2.2, 4.2, 0x5d6a63, true, 6)
    m.box(0, 29.3, 0.4, 1.6, 2.4, 0.4, brown)
  })
  for (const [a, b] of [
    [
      [141, 794.7],
      [146.6, 752.1],
    ],
    [
      [135, 750.7],
      [129.1, 792.7],
    ],
  ] as [XZ, XZ][])
    wall(m, a, b, (n) => {
      for (let i = 0; i < 6; i++) romanesque(m, ((i - 2.5) * n) / 6.4, 43.7, 1.8, 4.4, ashlar)
    })
}

export function busdorf(m: Builder) {
  shell(m, 'busdorf', {
    wall: render,
    roof: slateRoof,
    parts: { '7475': { roof: 0x62796f }, '01f7': { roof: 0x62796f } },
  })
  const tower: Corners = [
    [586.9, 475.8],
    [595.9, 475],
    [595.1, 465.9],
    [586.1, 466.7],
  ]
  sides(m, tower, (n) => {
    for (const s of [-1, 1]) m.box(s * (n / 2 - 0.4), 22, 0.02, 0.8, 35.5, 0.14, ashlar)
    for (const y of [33.2, 45, 53.5]) m.box(0, y, 0.05, n, 0.25, 0.25, ashlar)
    for (const [y, h] of [
      [47.4, 2.6],
      [54.4, 2.6],
    ])
      twin(m, 0, y, 1.9, h, ashlar)
    m.at(0, 0, 0.1, 0, () => twin(m, 0, 59, 1.7, 2.6, ashlar))
  })
  m.round(591.2, 470.8, 63, 67.4, 1.5, 1.4, 0x62796f, 8)
  m.round(591.2, 470.8, 67.4, 69.4, 1.95, 1.5, patina, 8)
  m.round(591.2, 470.8, 69.4, 71, 1.5, 0.2, patina, 8)
  spike(m, 591.2, 470.8, 71)
}

export function herzJesu(m: Builder) {
  const walls = stone(0xa99b81)
  const slate = 0x3f4349
  shell(m, 'herzjesu', { wall: walls, roof: slateRoof, parts: { a0c9: null } })
  const tower: Corners = [
    [-457.4, 846.5],
    [-453.1, 853.9],
    [-445.8, 849.6],
    [-450.2, 842.2],
  ]
  const [x, z] = mean(tower)
  m.round(x, z, 53, 78, 3.9, 0, slate, 8, 0.65)
  spike(m, x, z, 78, 2.4)
  for (const [a, b] of tower) {
    const u = a + (x - a) * 0.15,
      v = b + (z - b) * 0.15
    m.round(u, v, 41, 54.6, 0.95, 0.95, walls, 8)
    m.round(u, v, 54.6, 64, 1.05, 0, slate, 8)
  }
  sides(m, tower, (n) => {
    tracery(m, 0, 42, 2, 7.2, 2, ashlar)
    m.box(0, 52, 0.1, n + 0.3, 0.5, 0.6, ashlar)
    m.box(0, 39.4, 0.1, n, 0.35, 0.4, ashlar)
    for (const s of [-1, 1]) lancet(m, s * 0.9, 35, 0.06, 0.7, 2.6, shadow)
    tracery(m, 0, 23.4, 2.6, 7.4, 3, ashlar)
  })
}

const nordTowers: Corners[] = [-2042.6, -2031.7].map((x) => [
  [x - 2.3, 6095.7],
  [x + 2.3, 6095.7],
  [x + 2.3, 6091.1],
  [x - 2.3, 6091.1],
])

export function nordborchen(m: Builder) {
  shell(m, 'nordborchen', { wall: render, roof: slateRoof })
  for (const tower of nordTowers) {
    shaft(m, tower, 40, 61, limestone)
    rhombic(m, tower, 61, 69, limestone, slateRoof)
    sides(m, tower, () => {
      twin(m, 0, 62, 1, 1.5, ashlar)
      twin(m, 0, 57.2, 1.3, 2, ashlar)
      m.box(0, 55.9, 0.05, 4.6, 0.22, 0.2, ashlar)
    })
  }
  // Sandstone front between the towers: three portals, a rose, the open gallery.
  wall(m, [-2040.3, 6095.6], [-2034, 6095.6], (n) => {
    m.box(0, 40, -0.4, n, 18.4, 0.7, limestone)
    rose(m, 0, 52.2, 0.05, 1.3, ashlar, 6)
    for (const k of [-1, 0, 1]) romanesque(m, k * 2, 45.4, 1.35, 2.9, ashlar, 0x7b4a2c)
    for (let i = 0; i < 6; i++) lancet(m, (i - 2.5) * 0.95, 55.8, 0.06, 0.66, 1.7, shadow, true)
  })
  for (const [a, b] of [
    [
      [-2024.6, 6075.5],
      [-2030.1, 6068.7],
    ],
    [
      [-2024.8, 6083.5],
      [-2024.6, 6075.5],
    ],
    [
      [-2029.6, 6090.3],
      [-2024.8, 6083.5],
    ],
    [
      [-2049, 6083],
      [-2043.9, 6090.1],
    ],
    [
      [-2048.7, 6075.2],
      [-2049, 6083],
    ],
    [
      [-2043.6, 6068.6],
      [-2048.7, 6075.2],
    ],
  ] as [XZ, XZ][])
    wall(m, a, b, (n) => {
      for (let i = 0; i < 4; i++)
        m.panel(((i - 1.5) * n) / 4.3, 50.2, 0.06, n / 5.6, 3.3, accent(pane, 'archGlass'))
    })
}

export function kirchborchen(m: Builder) {
  shell(m, 'kirchborchen', { wall: limestone, roof: slateRoof })
  const tower: Corners = [
    [-1689.7, 7154.3],
    [-1685.7, 7163.5],
    [-1676.8, 7159.6],
    [-1680.9, 7150.5],
  ]
  sides(m, tower, (n, side) => {
    for (const k of [-1, 0, 1]) twin(m, k * 2.5, 56.6, 1.35, 2.1, ashlar)
    for (const s of [-1, 1]) twin(m, s * 1.3, 52.6, 1.35, 2.1, ashlar)
    m.box(0, 61, 0.03, n, 0.3, 0.25, ashlar)
    // Stepped gables across the ridge, on the two sides the LoD2 roof leaves open.
    if (side % 2 === 1)
      for (let i = 0; i < 6; i++) {
        const w = n * (1 - i / 6)
        m.box(0, 61.2 + i * 1.12, -0.2, w, 1.14, 0.55, limestone)
      }
    if (side % 2 === 1) lancet(m, 0, 63.6, 0.14, 0.8, 1.8, shadow, true)
  })
}

export function wewer(m: Builder) {
  shell(m, 'wewer', { wall: limestone, roof: slateRoof })
  const tower: Corners = [
    [-3766.9, 4210.9],
    [-3758.4, 4211.9],
    [-3757.3, 4203],
    [-3765.9, 4202],
  ]
  shaft(m, tower, 20, 48, limestone)
  rhombic(m, tower, 48, 61.5, limestone, slateRoof)
  sides(m, tower, (n) => {
    for (const s of [-1, 1]) romanesque(m, s * 1.7, 43, 1.5, 3, ashlar, louvre)
    disc(m, 0, 50.2, 0.07, 1.05, gilt, 14)
    disc(m, 0, 50.2, 0.11, 0.9, 0x34383a, 14)
    m.box(0, 41.8, 0.05, n, 0.25, 0.22, ashlar)
  })
}
