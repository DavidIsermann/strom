import { type Block, type Frame, type Point, tau, white } from './mesh'
import { sit, stand } from './visitors'
import { print } from './print'
import { bed, iron, wood, zinc } from './street'

const cloth = 0x323d49,
  gold = 0xc39c65,
  teak = 0xad683b

/** Square parasol with eight low panels, separate vent, scalloped valance and visible runner. */
function shade(f: Frame) {
  const b = f.block
  f.box(0, 0.039, 0, 0.61, 0.077, 0.61, iron)
  f.drum(0, 0, 0, 0.052, 3.04, 0xcac1ae, 8)
  const rim = (i: number, scale: number, y: number): Point => {
    const a = (i * tau) / 16
    const r = scale / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))
    return f.p(r * Math.cos(a), y, r * Math.sin(a))
  }
  for (let i = 0; i < 16; i++) {
    const panel = i % 2 ? cloth : 0x384551
    const edge = (j: number) => rim(j, 1.98, 2.447 - (j % 2) * 0.048)
    const hem = (j: number) => rim(j, 1.98, 2.292 - (j % 2) * 0.059)
    b.quad(edge(i), edge(i + 1), rim(i + 1, 0.32, 2.939), rim(i, 0.32, 2.939), panel)
    b.quad(hem(i), hem(i + 1), edge(i + 1), edge(i), 0x202c38)
    b.tri(rim(i, 0.4, 2.952), rim(i + 1, 0.4, 2.952), f.p(0, 3.063, 0), cloth)
    b.level = 1
    b.quad(
      rim(i, 0.32, 2.939),
      rim(i + 1, 0.32, 2.939),
      rim(i + 1, 0.32, 2.986),
      rim(i, 0.32, 2.986),
      iron,
    )
    if (i % 2 === 0) {
      b.rod(f.p(0, 2.979, 0), rim(i, 1.963, 2.421), 0.021, 0xc9beab)
      b.rod(f.p(0, 2.073, 0), rim(i, 0.81, 2.748), 0.022, 0xd3c9b8)
    }
    b.level = 2
    b.rod(hem(i), hem(i + 1), 0.012, gold)
    b.level = 0
  }
  f.drum(0, 2.033, 0, 0.079, 0.12, zinc)
  f.drum(0, 3.036, 0, 0.063, 0.078, gold)
}

function folded(f: Frame) {
  const b = f.block
  f.box(0, 0.031, 0, 0.48, 0.062, 0.48, iron)
  f.drum(0, 0, 0, 0.046, 3.51, zinc, 8)
  for (let j = 0; j < 20; j++) {
    const tip = (i: number, h: number, r: number) => {
      const a = (i * tau) / 20 + h * 0.184
      return f.p(r * Math.cos(a), h, r * Math.sin(a))
    }
    const edge = (i: number) => [
      tip(i, 1.04 + (i % 2) * 0.27 + 0.102 * Math.sin(5 * i), i % 2 ? 0.164 : 0.329),
      tip(i, 1.45, i % 2 ? 0.149 : 0.212),
      tip(i, 1.82, i % 2 ? 0.15 : 0.239),
      tip(i, 3.48, i % 2 ? 0.068 : 0.092),
    ]
    const a = edge(j),
      c = edge(j + 1)
    for (let i = 0; i < 3; i++) b.quad(a[i], c[i], c[i + 1], a[i + 1], j % 2 ? 0x202b36 : cloth)
  }
  f.drum(0, 1.41, 0, 0.213, 0.071, gold, 12)
  f.drum(0, 3.472, 0, 0.094, 0.049, 0xb7b9b1, 10)
}

function chair(f: Frame, occupied = false) {
  if (occupied) sit(f, 0.465)
  const b = f.block
  b.level = 1
  for (const x of [-0.202, 0.202]) {
    f.rod([x, 0.002, -0.214], [x, 0.44, 0.173], 0.021, iron)
    f.rod([x, 0.002, 0.209], [x, 0.44, -0.17], 0.021, iron)
    f.rod([x, 0.43, -0.17], [x, 0.876, -0.267], 0.018, iron)
  }
  for (let i = 0; i < 3; i++) {
    f.box(0, 0.45, 0.137 - i * 0.137, 0.454, 0.03, 0.127, teak)
    f.box(0, 0.658 + i * 0.087, -0.216 - i * 0.019, 0.444, 0.073, 0.026, i === 1 ? wood : teak)
  }
  b.level = 0
}

function table(f: Frame, index: number, guests: number, rear: boolean) {
  const b = f.block
  f.box(0, 0.025, 0, 0.404, 0.05, 0.404, iron)
  f.drum(0, 0.026, 0, 0.045, 0.696, iron, 6)
  f.box(0, 0.713, 0, 0.775, 0.046, 0.73, iron)
  for (let i = 0; i < 7; i++)
    f.box(0, 0.75, 0.32 - i * 0.107, 0.798, 0.035, 0.1, i % 3 === 0 ? 0xc28554 : teak)
  // Pull the occupied chairs out. Leave 58 cm from hip to table edge
  // and a clear space for shoes either side of the central pedestal.
  chair(f.shift(guests > 1 ? -0.98 : -0.685, 0, 0.058, Math.PI * 1.52), guests > 1)
  chair(f.shift(guests ? 0.98 : 0.702, 0, -0.071, Math.PI * 0.52), guests > 0)
  if (rear && index % 3 === 1) chair(f.shift(0.074, 0, 0.706, Math.PI + 0.19))
  b.level = 2
  for (const x of [-0.217, 0.224]) {
    const z = x > 0 ? 0.116 : -0.122
    f.drum(x, 0.768, z, 0.083, 0.012, 0xe8dfce, 8)
    f.drum(x, 0.78, z, 0.031, 0.067, white, 8, 0.048)
    f.drum(x, 0.847, z, 0.038, 0.002, 0x513121, 8)
    f.box(x + 0.047, 0.823, z, 0.029, 0.026, 0.014, white)
  }
  if (index % 2 === 0) {
    f.drum(0, 0.768, -0.166, 0.042, 0.154, 0x186354, 7)
    f.drum(0, 0.922, -0.166, 0.042, 0.048, 0x296f61, 7, 0.019)
    f.drum(0, 0.97, -0.166, 0.017, 0.081, 0x216558, 7)
  } else {
    f.drum(0.031, 0.768, -0.203, 0.049, 0.097, 0xc45c33, 7, 0.061)
    for (let i = -1; i <= 1; i++)
      f.rod([0.031, 0.853, -0.203], [0.031 + i * 0.055, 0.945, -0.2], 0.03, 0x768842, 4)
  }
  b.level = 0
}

function chalkboard(f: Frame) {
  for (const s of [-1, 1])
    for (const x of [-0.35, 0.35]) {
      f.rod([x, 0, s * 0.276], [x, 1.211, 0], 0.039, wood)
    }
  f.box(0, 1.171, 0, 0.807, 0.067, 0.067, teak)
  f.box(0, 0.168, 0.234, 0.727, 0.07, 0.07, teak)
  f.block.quad(
    f.p(-0.343, 0.189, 0.241),
    f.p(0.343, 0.189, 0.241),
    f.p(0.343, 1.161, 0.023),
    f.p(-0.343, 1.161, 0.023),
    white,
    print.menu,
  )
}

export function terrace(b: Block) {
  // Square with the white house rather than faceting the furniture along the curve.
  const base = b.at(1631.7, 8.05)
  const deck = base.plinth(22.8, 6.81, 0x6a6157, 0.11)
  for (let i = 0; i < 40; i++) {
    deck.box(
      0,
      0.012,
      (i - 19.5) * 0.17,
      22.79,
      0.024,
      0.164,
      [0x967154, 0x8c6b51, 0xa37e60, 0x976e4d][i % 4],
    )
  }
  const f = deck.shift(0, 0.024, 0)
  for (const [x, front, rear] of [
    [-8.61, 2, 0],
    [-2.62, 1, 2],
    [3.51, 0, 1],
    [8.35, 2, 0],
  ]) {
    if (x === 3.51) folded(f.shift(x, 0, 0))
    else shade(f.shift(x, 0, 0))
    table(f.shift(x, 0, -1.17), Math.round(11 + x - 1.17), front, false)
    table(f.shift(x, 0, 1.21), Math.round(11 + x + 1.21), rear, true)
    bed(f.shift(x, 0, -2.991), 3.37, 0.64, 0.41)
    bed(f.shift(x, 0, 2.991), 3.76, 0.67, 0.49)
  }
  for (const x of [-11.01, 11.01]) {
    bed(f.shift(x, 0, 1.52, Math.PI / 2), 2.63, 0.628, 0.44)
    bed(f.shift(x, 0, -1.62, Math.PI / 2), 2.61, 0.628, 0.44)
  }
  folded(f.shift(-5.65, 0, 1.35))
  folded(f.shift(0.32, 0, -1.65))
  chalkboard(f.shift(-5.61, 0, -2.85, 2.43))
  // Service bar in a gap between the tables. The low roof leaves Gehry in view.
  const kiosk = f.shift(0.428, 0, 1.67, Math.PI)
  stand(kiosk.shift(0.26, 0, -0.88, 0.11))
  stand(kiosk.shift(-0.24, 0, 0.99, Math.PI + 0.28))
  kiosk.box(0, 0.525, 0, 2.08, 1.05, 0.68, iron)
  for (let j = -8; j <= 8; j++) kiosk.box(j * 0.119, 0.553, 0.353, 0.1, 0.92, 0.035, wood)
  kiosk.box(0, 1.084, 0, 2.21, 0.074, 0.85, 0xd3c7b1)
  for (const x of [-0.97, 0.97]) kiosk.box(x, 1.797, -0.29, 0.061, 1.55, 0.061, iron)
  kiosk.box(0, 2.62, -0.13, 2.36, 0.129, 1.2, iron)
  kiosk.box(0, 2.421, -0.237, 2.1, 0.318, 0.074, iron)
  kiosk.panel(0, 2.421, -0.195, 2.05, 0.306, white, print.cafe)
  kiosk.box(-0.38, 1.34, 0.04, 0.65, 0.439, 0.41, zinc)
  for (const x of [0.29, 0.5, 0.72]) kiosk.drum(x, 1.12, -0.11, 0.064, 0.24, 0xe8dfd1, 8, 0.085)
  for (const x of [-5.59, 0.41, 5.96]) {
    const y = f.floor(x, -3.84)
    const gap = Math.max(0.08, -y)
    for (let i = 0; i < 3; i++)
      f.box(
        x,
        -gap * 0.5 - 0.148 - (gap * i) / 6,
        -3.55 - i * 0.28,
        1.33,
        gap + 0.296 - (gap * (i + 2)) / 3,
        0.286,
        0x90725d,
      )
  }
}
