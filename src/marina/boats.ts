import { outline, type Builder, type Plan, type Vec } from '../riverlife/geometry'
import { glass, rubber, sides, spar, steel, teak, white } from './geometry'
import type { Boat } from './layout'
import { rig } from './rig'

const paint = [0xf1eee5, 0xd7e2e7, 0x243b51, 0xeae8df, 0x315e6c, 0xebece8, 0x8c4039, 0xcacdd0]
const canvas = [0x213b57, 0x2a455b, 0x8e3839, 0xd1bb93, 0x4c585b, 0x225e72]

/** Work in metres with the stem at +Z. Positive sheer raises the foredeck.
 * The aft sections of the sailing hull draw in above its waterline. */
function shell(b: Builder, fine: Builder, boat: Boat, deck: number) {
  const { kind, length, beam, finish, mooring } = boat
  const w = beam / 2,
    sail = kind === 'sloop',
    barge = kind === 'tjalk'
  const colour = barge ? 0x232e30 : paint[finish % paint.length]
  const accent = barge ? 0x9d542d : finish % 3 ? 0x263e52 : 0x427e89
  const frames: Plan = [
    [-0.47, sail ? 0.62 : 0.77, 0.08],
    [-0.458, sail ? 0.69 : 0.88, 0.068],
    [-0.43, sail ? 0.76 : 0.93, 0.04],
    [-0.28, 0.96, 0.01],
    [-0.04, 1, 0],
    [0.15, 0.95, 0.035],
    [0.29, 0.79, 0.09],
    [0.36, barge ? 0.75 : 0.62, 0.145],
    [0.41, barge ? 0.66 : 0.43, 0.21],
    [0.5, barge ? 0.26 : 0.014, 0.35],
  ]
  const plan: Plan = frames.map(([z, x, y]) => [z * length, w * x, y! * deck])
  b.band(plan, -0.54, 0.12, 0.66, 0.85, barge ? 0x834c36 : rubber, 0, 0.09, -0.09, -0.09)
  b.band(plan, 0.12, 0.22, 0.85, 0.89, barge ? teak : accent, 0.09, 0.13, -0.09, -0.06)
  b.band(plan, 0.22, deck - 0.13, 0.89, 1, colour, 0.13, 0.93, -0.06, 0)
  b.band(plan, deck - 0.13, deck - 0.055, 1, 1.018, barge ? teak : rubber, 0.93, 1)
  b.band(plan, deck - 0.055, deck, 1.018, 1, barge ? rubber : white, 1, 1)
  b.deck(plan, deck, barge ? teak : 0xd9d8c8, 1, 1)
  const edge = outline(plan, deck, 0.97, 1)
  for (const side of sides) {
    const base = side > 0 ? edge.slice(0, plan.length) : edge.slice(plan.length).reverse()
    const rail = base.map<Vec>(([x, y, z]) => [x, y + (barge ? 0.92 : 0.57), z])
    for (let i = sail || barge ? 0 : 4; i < plan.length; i++) {
      spar(fine, base[i], rail[i], 0.031, steel)
      if (i + 1 < plan.length) spar(fine, rail[i], rail[i + 1], 0.036, barge ? teak : steel)
    }
    // Suspended vinyl fenders with collars, plus a curved stern/bow line.
    for (const k of [-0.21, 0.12]) {
      const x = side * (w * 0.98 + 0.095),
        z = k * length
      spar(fine, [x * 0.87, deck + 0.06, z], [x, deck - 0.19, z], 0.022, rubber)
      const end = Math.max(0.15, deck - 0.83)
      spar(fine, [x, deck - 0.17, z], [x, end, z], 0.127, finish % 3 ? white : 0x254375, 0.102, 5)
      spar(fine, [x, deck - 0.19, z], [x, deck - 0.26, z], 0.133, rubber, 0.132, 5)
    }
    const near = mooring < 0 ? base[0] : base[plan.length - 2]
    const cleat: Vec = [side * w * 0.91, 0.65, mooring]
    const sag: Vec = [(near[0] + cleat[0]) / 2, (near[1] + 0.65) / 2 - 0.21, (near[2] + mooring) / 2]
    spar(fine, near, sag, 0.038, 0x685649)
    spar(fine, sag, cleat, 0.038, 0x685649)
    fine.box(...cleat, 0.11, 0.14, 0.23, steel)
  }
  if (!barge) {
    b.box(0, 0.35, -0.469 * length, w * 1.52, 0.14, 0.061 * length, white)
    fine.box(0, 0.43, -0.483 * length, w * 1.37, 0.04, 0.031 * length, teak)
  }
}

/** Two curved layers form the stepped cabin wall and raked smoked panes. */
function cabin(
  b: Builder,
  fine: Builder,
  plan: Plan,
  y: number,
  sill: number,
  top: number,
  rake: number,
  roof: number,
  light = 0,
) {
  b.band(plan, y, sill, 1, 1, white)
  const low = outline(plan, sill),
    high = outline(plan, top, 0.83, 0, rake)
  for (let i = 0; i < low.length; i++) {
    const j = (i + 1) % low.length
    b.pane(low[j], low[i], high[i], high[j], i % 3 ? glass : 0x253642, light * (i % 3 ? 1 : 0.31))
    spar(fine, low[i], high[i], 0.055, i % 2 ? white : rubber)
  }
  const cap: Plan = plan.map(([z, x]) => [z + rake, x * 0.91])
  b.band(cap, top, top + 0.128, 1, 0.97, roof)
  b.deck(cap, top + 0.128, roof, 0.97)
  fine.deck(cap, top, rubber, 1, 0, true)
}

function yacht(b: Builder, fine: Builder, boat: Boat, h: number, cover: number) {
  const { length: L, beam, finish } = boat
  const w = beam / 2
  const plan: Plan = [
    [-0.235 * L, 0.58 * w],
    [-0.14 * L, 0.7 * w],
    [0.14 * L, 0.61 * w],
    [0.305 * L, 0.32 * w],
  ]
  cabin(b, fine, plan, h - 0.01, h + 0.29, h + 0.58, -0.16, white, finish % 3 === 1 ? 0.57 : 0)
  fine.box(0, h + 0.72, 0.173 * L, 0.84, 0.06, 0.69, glass)
  // Vented hatch frame and a teak companionway hatch.
  for (const s of sides) fine.box(s * 0.431, h + 0.731, 0.173 * L, 0.039, 0.079, 0.76, steel)
  fine.box(0, h + 0.36, -0.242 * L, 0.63, 0.65, 0.16, teak)
  for (const dy of [0.27, 0.44, 0.61]) fine.box(0, h + dy, -0.242 * L - 0.09, 0.52, 0.028, 0.027, rubber)
  fine.box(0, h + 0.75, -0.126 * L, 0.9, 0.13, 0.66, teak)
  // Recessed cockpit with teak coamings and twin winches.
  b.box(0, h + 0.094, -0.337 * L, 1.19 * w, 0.12, 0.2 * L, teak)
  for (const side of sides) {
    fine.box(side * 0.57 * w, h + 0.22, -0.336 * L, 0.24, 0.31, 0.2 * L, white)
    fine.beam([side * 0.69 * w, h, -0.252 * L], [side * 0.69 * w, h + 0.48, -0.252 * L], 0.124, steel, 5)
  }
  // Helm and pedestal between the seats.
  fine.box(0, h + 0.46, -0.374 * L, 0.19, 0.73, 0.16, white)
  for (let i = 0; i < 10; i++) {
    const rim = (k: number): Vec => [
      0.38 * Math.cos((k * Math.PI) / 5),
      h + 0.85 + 0.38 * Math.sin((k * Math.PI) / 5),
      -0.38 * L,
    ]
    spar(fine, rim(i), rim(i + 1), 0.027, steel)
    if (i % 2 === 0) spar(fine, [0, h + 0.85, -0.38 * L], rim(i), 0.019, steel)
  }
  rig(
    b,
    fine,
    [0, h, 0.067 * L],
    L * (1.22 + 0.035 * (finish % 5)),
    w,
    [0, h * 1.34, 0.49 * L],
    [0, h + 0.1, -0.46 * L],
    cover,
    boat.heading,
  )
}

function runabout(b: Builder, fine: Builder, boat: Boat, h: number, cover: number) {
  const { length: L, beam, finish } = boat
  const w = beam / 2
  // Curved screen around the open cockpit, separate from the fabric bimini.
  b.box(0, h + 0.075, -0.108 * L, w * 1.57, 0.14, L * 0.56, teak)
  b.box(0, h + 0.205, -0.355 * L, 1.49 * w, 0.245, L * 0.13, white)
  b.box(0, h + 0.395, 0.114 * L, w * 1.31, 0.57, 0.45, 0x697781)
  for (const side of sides) {
    const low: Vec[] = [
      [side * w * 0.85, h + 0.31, -0.128 * L],
      [side * w * 0.82, h + 0.43, 0.114 * L],
      [side * w * 0.62, h + 0.47, 0.186 * L],
      [0, h + 0.47, 0.205 * L],
    ]
    const high: Vec[] = low.map(([x, y, z], i) => [
      x * 0.89,
      y + (i ? 0.59 : 0.096),
      z - (i ? 0.07 : 0) * L,
    ])
    for (let i = 0; i < 3; i++) {
      b.pane(low[i], low[i + 1], high[i + 1], high[i], glass)
      spar(fine, high[i], high[i + 1], 0.039, steel)
      if (i === 2) spar(fine, low[i], high[i], 0.043, rubber)
    }
    const x = side * w * 0.37
    fine.box(x, h + 0.32, -0.044 * L, w * 0.52, 0.31, 0.48, white)
    fine.box(x, h + 0.62, -0.078 * L, w * 0.52, 0.59, 0.13, white)
    fine.box(x, h + 0.68, -0.078 * L + 0.07, w * 0.46, 0.094, 0.035, cover)
    b.box(side * w * 0.786, h + 0.16, -0.134 * L, 0.15, 0.43, L * 0.48, white)
    if (finish % 3) {
      const aft: Vec = [side * 0.81 * w, h + 1.68, -0.351 * L]
      const middle: Vec = [side * 0.81 * w, h + 1.82, -0.176 * L]
      const fore: Vec = [side * 0.81 * w, h + 1.76, 0.013 * L]
      for (const point of [aft, fore])
        spar(b, [side * 0.77 * w, h + 0.28, -0.182 * L], point, 0.046, steel)
      for (const [a, c] of [
        [aft, middle],
        [middle, fore],
      ]) {
        b.quad(a, c, [0, c[1] + 0.09, c[2]], [0, a[1] + 0.09, a[2]], cover)
        fine.quad(a, c, [c[0], c[1] - 0.1, c[2]], [a[0], a[1] - 0.1, a[2]], cover)
      }
    }
  }
  // Cowling, gasket and lower leg of the outboard.
  const motor: Plan = [
    [-0.49 * L - 0.22, 0.165],
    [-0.49 * L, 0.269],
    [-0.49 * L + 0.206, 0.219],
  ]
  b.band(motor, 0.16, 0.82, 0.59, 1, rubber)
  b.band(motor, 0.82, 0.89, 1, 1, steel)
  b.band(motor, 0.89, 1.22, 1, 0.86, rubber)
  b.deck(motor, 1.22, steel, 0.86)
}

function motor(b: Builder, fine: Builder, boat: Boat, h: number, cover: number) {
  const { length: L, beam, kind, finish } = boat
  const w = beam / 2,
    fly = kind === 'flybridge'
  const top = h + (fly ? 1.88 : 1.28) + 0.095 * (finish % 4)
  const long = finish % 2 === 0
  const back = long ? -0.278 : -0.212,
    rake = long ? -0.045 : -0.086
  const plan: Plan = [
    [(back + 0.004) * L, w * 0.69],
    [(back + 0.048) * L, w * 0.855],
    [0.061 * L, w * 0.84],
    [0.163 * L, w * 0.755],
    [0.225 * L, 0.449 * w],
    [0.233 * L, 0.24 * w],
  ]
  cabin(
    b,
    fine,
    plan,
    h - 0.04,
    h + (long ? 0.62 : 0.44),
    top,
    rake * L,
    fly || long ? white : cover,
    finish % 4 === 1 || fly ? 0.23 + (finish % 3) * 0.07 : 0,
  )
  b.box(0, h + 0.081, -0.36 * L, 1.46 * w, 0.12, L * 0.18, teak)
  fine.box(0, h + 0.26, -0.423 * L, 1.33 * w, 0.45, 0.32, white)
  fine.box(0, h + 0.485, -0.411 * L, 1.29 * w, 0.094, 0.44, cover)
  for (const side of sides) {
    fine.box(side * w * 0.71, h + 0.32, -0.344 * L, 0.24, 0.5, L * 0.164, white)
    fine.box(side * w * 0.73, h + 0.596, -0.344 * L, 0.239, 0.062, L * 0.164, teak)
    // Swept saloon arch, glazing bars, inset hull lights and grab handles.
    const x = side * w * 0.845
    spar(
      b,
      [x, h + 0.07, (back + 0.072) * L],
      [x * 0.86, top + 0.009, (back + 0.048 + rake) * L],
      0.131,
      white,
      0.079,
      4,
    )
    spar(fine, [x * 0.987, h + 0.56, -0.051 * L], [x * 0.827, top, (-0.051 + rake) * L], 0.04, steel)
    spar(fine, [x * 0.99, h, 0.105 * L], [x * 0.52, h + 0.27, 0.318 * L], 0.092, white)
    const lights = long ? 3 : 1
    for (let i = 0; i < lights; i++) {
      const z = long ? L * (0.063 - 0.087 * i) : -0.064 * L
      const length = L * (long ? 0.061 : 0.179)
      fine.box(side * w * 0.98, h * 0.63, z, 0.043, 0.181, length + 0.04, steel)
      fine.box(side * w * 0.993, h * 0.63, z, 0.044, 0.141, length, glass, finish % 3 === 0 ? 0.54 : 0)
    }
    fine.box(side * 0.535 * w, top + 0.165, -0.074 * L, 0.053, 0.08, 0.173 * L, steel)
    // Cushion pair follows the foredeck rise.
    fine.box(
      side * w * 0.235,
      h + 0.174,
      0.303 * L,
      w * 0.42,
      0.247,
      0.12 * L,
      finish % 2 ? teak : white,
    )
  }
  // Sunshade frame and an orange horseshoe buoy on selected aft rails.
  if (finish % 3 === 0) {
    const rim = (i: number): Vec => [
      0.278 * Math.cos((i * Math.PI) / 6),
      h + 0.43 + 0.278 * Math.sin((i * Math.PI) / 6),
      -0.433 * L - 0.138,
    ]
    for (let i = 0; i < 12; i++)
      spar(fine, rim(i), rim(i + 1), 0.072, i % 3 ? 0xf35623 : white, 0.072, 4)
  }
  if (fly) {
    const upper: Plan = [
      [-0.218 * L, 0.59 * w],
      [-0.102 * L, 0.72 * w],
      [0.076 * L, 0.55 * w],
    ]
    cabin(b, fine, upper, top + 0.12, top + 0.45, top + 1.23, -0.39, white)
    fine.box(0, top + 1.39, -0.07 * L, 0.71 * w, 0.11, L * 0.17, glass)
  } else {
    fine.box(0, top + 0.137, -0.017 * L, w * 0.87, 0.036, L * 0.116, glass)
    if (!long) {
      const awning = top - 0.057
      b.box(0, awning, -0.365 * L, 1.33 * w, 0.118, L * 0.159, cover)
      for (const side of sides)
        spar(
          fine,
          [side * w * 0.66, h + 0.55, -0.39 * L],
          [side * w * 0.66, awning, -0.442 * L],
          0.049,
          steel,
        )
    }
  }
  const base = top + (fly ? 1.35 : 0.12)
  const radar: Vec = [0, base + 0.69, -0.192 * L]
  spar(b, [0, base, -0.16 * L], radar, 0.108, white, 0.069, 5)
  b.beam(radar, [0, base + 0.91, radar[2]], 0.33, white, 7)
  fine.beam([0, base + 0.76, radar[2]], [0, base + 0.8, radar[2]], 0.34, rubber, 7)
  spar(fine, [0.42, base, -0.15 * L], [0.42, base + 1.64, -0.18 * L], 0.032, rubber)
}

function twoMaster(b: Builder, fine: Builder, h: number) {
  // Low black Dutch hull with a long skylit deckhouse and an aft wheelhouse.
  const plan: Plan = [
    [-7.6, 1.88],
    [-6.93, 2.1],
    [6.02, 2.1],
    [6.83, 1.7],
  ]
  cabin(b, fine, plan, h, h + 0.58, h + 1.59, 0, 0xb7b9b3, 0.42)
  for (let i = -6; i <= 5; i++) {
    fine.box(0, h + 1.74, i, 2.22, 0.065, 0.75, glass)
    for (const s of sides) fine.box(s * 2.013, h + 1.05, i, 0.18, 1.13, 0.098, teak)
  }
  cabin(
    b,
    fine,
    [
      [-10.73, 1.53],
      [-9.5, 1.86],
      [-8.26, 1.62],
    ],
    h,
    h + 1,
    h + 2.48,
    0,
    teak,
    0.093,
  )
  rig(b, fine, [0, h, 7.36], 19.6, 2.15, [0, h + 0.56, 12.58], [0, h + 1.78, -2], 0xdec7a0, -1, true)
  rig(b, fine, [0, h, -7.95], 15.7, 2.46, [0, h + 1.77, -2], [0, h + 0.2, -11.8], 0xd4b68a, -1, true)
  spar(b, [0, h + 15.7, -8.29], [0, h + 19.6, 6.93], 0.044, rubber)
}

export function buildBoat(b: Builder, fine: Builder, boat: Boat) {
  const h = boat.kind === 'tjalk' ? 1.54 : 0.5 + boat.length * (boat.kind === 'sloop' ? 0.047 : 0.059)
  const cover = canvas[boat.finish % canvas.length]
  shell(b, fine, boat, h)
  switch (boat.kind) {
    case 'sloop':
      yacht(b, fine, boat, h, cover)
      break
    case 'sport':
      runabout(b, fine, boat, h, cover)
      break
    case 'tjalk':
      twoMaster(b, fine, h)
      break
    default:
      motor(b, fine, boat, h, cover)
  }
}
