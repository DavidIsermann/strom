import type { Frame } from '../kaiserufer/batch'
import { tile } from './atlas'
import { Place, steel, zinc } from './place'

const teal = 0x235766,
  white = 0xe4e1cf

// Bicycle parking is part of the static batch, independent of the moving peloton.
function parked(g: Place, f: Frame, colour: number) {
  const rubber = 0x282728
  const p = (u: number, y: number, d = 0) => f.at(u, y, d)
  const axle = (u: number) => g.floor(f, u, 0) + 0.34
  for (const u of [-0.54, 0.54]) {
    const y = axle(u)
    const rim = (i: number, r: number, d = 0) => {
      const a = (i * Math.PI) / 9
      return p(u + r * Math.sin(a), y + r * Math.cos(a), d)
    }
    for (let i = 0; i < 18; i++) {
      for (const d of [-0.021, 0.021])
        g.quad(rim(i, 0.34, d), rim(i + 1, 0.34, d), rim(i + 1, 0.293, d), rim(i, 0.293, d), rubber)
      g.quad(
        rim(i, 0.34, -0.021),
        rim(i + 1, 0.34, -0.021),
        rim(i + 1, 0.34, 0.021),
        rim(i, 0.34, 0.021),
        rubber,
      )
      if (i % 2 === 0)
        g.quad(p(u - 0.004, y), p(u + 0.004, y + 0.006), rim(i + 0.032, 0.3), rim(i, 0.3), zinc)
    }
  }
  const rear = p(-0.54, axle(-0.54)),
    front = p(0.54, axle(0.54)),
    crank = p(-0.1, 0.3)
  const low = colour === 0xcfa456 || colour === 0x365568
  const saddle = p(-0.24, 0.79),
    stem = p(0.33, 0.86)
  for (const [a, b] of [
    [rear, crank],
    [crank, saddle],
    [saddle, rear],
    [crank, stem],
    [low ? p(-0.16, 0.52) : saddle, stem],
    [stem, front],
  ])
    g.beam(a, b, 0.026, colour)
  g.beam(saddle, p(-0.28, 0.96), 0.018, steel)
  g.box(f, -0.29, 0.94, 0, 0.24, 0.055, 0.12, rubber)
  g.beam(stem, p(0.31, 1.05), 0.021, zinc)
  g.beam(p(0.31, 1.05, -0.28), p(0.31, 1.05, 0.28), 0.018, steel)
  g.beam(p(-0.1, 0.3, -0.17), p(-0.1, 0.3, 0.17), 0.019, rubber)
  if (low) {
    // Carrier and canvas pannier on a few of the step-through bikes.
    const top = rear.y - f.origin.y + 0.415
    g.beam(rear, p(-0.68, top), 0.013, steel)
    g.beam(saddle, p(-0.42, top), 0.014, steel)
    g.box(f, -0.55, top - 0.018, 0, 0.42, 0.036, 0.13, steel)
    g.box(f, -0.57, top - 0.33, 0.125, 0.32, 0.32, 0.147, 0x684937)
    g.box(f, -0.57, top - 0.093, 0.125, 0.34, 0.104, 0.163, 0x936b47)
  }
}

export function rack(g: Place, at: number, d: number, turn: number, bikes: number[]) {
  const f = g.frame(at, d, turn)
  const width = 3.36
  // Each pair of wheel guides is joined to a continuous, supported base.
  for (const u of [-3.23, 0, 3.23]) g.post(f, u, 0, 0.17, 0.052, steel)
  g.box(f, 0, 0.115, 0, 2 * width, 0.083, 0.15, steel)
  g.level = 1
  for (let i = -5; i <= 5; i++) {
    const u = i * 0.609
    for (const delta of [-0.069, 0.069]) {
      const x = u + delta
      g.beam(f.at(x, 0.15, 0), f.at(x, 0.52, -0.12), 0.018, zinc)
      g.beam(f.at(x, 0.52, -0.12), f.at(x, 0.15, -0.31), 0.018, zinc)
      g.beam(f.at(x, 0.15, -0.31), f.at(x, 0.15, 0), 0.018, zinc)
    }
  }
  g.level = 2
  for (const i of bikes)
    parked(
      g,
      f.move(i * 0.609, 0, -0.91, Math.PI / 2),
      [0xc35f38, 0x365568, 0x69978f, 0xcfa456][Math.abs(i) % 4],
    )
  g.level = 0
}

function turnstile(g: Place, f: Frame) {
  g.post(f, 0, 0, 2.14, 0.074, steel)
  for (const u of [-0.92, 0.92]) g.post(f, u, 0, 2.19, 0.079, teal)
  g.box(f, 0, 2.13, 0, 2.05, 0.16, 0.34, teal)
  g.level = 1
  for (let j = 0; j < 3; j++) {
    const q = f.move(0, 0, 0, (j * Math.PI * 2) / 3)
    for (let i = 0; i < 10; i++)
      g.beam(q.at(0, 0.27 + i * 0.183, 0), q.at(0.8, 0.27 + i * 0.183, 0), 0.024, zinc)
  }
  g.level = 0
}

export function mainGate(g: Place) {
  const f = g.frame(8451, 17.6, Math.PI - 0.49)
  turnstile(g, f)
  for (const s of [-1, 1]) {
    g.post(f, 2.9 * s, 0, 2.76, 0.11, teal)
    g.fence(f.move(1.02 * s, 0, 0), f.move(2.86 * s, 0, 0), 1.83, teal)
  }
  g.box(f, 0, 2.6, 0, 6.42, 0.19, 1.9, white)
  g.board(f.move(0, 0, 0.971), 3.64, 2.46, 0.86, tile.entry)
}

export function sideGate(g: Place) {
  const f = g.frame(8683.3, -5.24)
  turnstile(g, f)
  g.fence(f.move(-2.2, 0, -2.36), f.move(-2.2, 0, 0), 1.94, teal)
  g.fence(f.move(-2.2, 0, 0), f.move(-1, 0, 0), 1.94, teal)
  g.fence(f.move(1, 0, 0), f.move(3.1, 0, 0), 1.94, teal)
  // Self-service entrance and cash machine, independent of the existing
  // brick swimming-pool building just downstream. No second building shell.
  for (const u of [-1.34, 2.57, 5.42]) g.post(f, u, -0.27, 2.68, 0.112, teal)
  g.box(f, 2, 2.53, -0.42, 7.36, 0.24, 2.56, white)
  g.box(f, 2, 2.77, -0.42, 7.46, 0.085, 2.65, teal)
  g.box(f, 2, 2.52, 0.865, 7.36, 0.27, 0.11, teal)
  g.box(f, 2, 2.61, 0.928, 7.36, 0.067, 0.028, 0x69cdc9)
  g.board(f.move(-1.752, 0, -0.42, Math.PI / 2), 2.6, 2.39, 0.69, tile.entry)
  const machine = f.move(4.5, 0, -0.15)
  g.box(machine, 0, -0.17, 0, 1.25, 2.28, 0.86, 0x447e86)
  g.box(machine, 0, 0.08, 0.42, 1.14, 1.95, 0.064, zinc)
  g.board(machine.move(0, 0, 0.479), 1.01, 1.03, 0.86, tile.tickets)
  g.box(machine, 0, 0.71, 0.466, 0.57, 0.137, 0.051, 0x243841)
  g.box(machine, 0, 0.68, 0.542, 0.64, 0.04, 0.16, steel)
  for (const u of [-0.04, 4.45]) {
    g.box(f, u, 2.44, 0.32, 0.72, 0.093, 0.19, 0xffedc4)
    g.pendants.push(f.at(u, 2.43, 0.32))
  }
}

// The course generator levels the crest well past the surveyed first step.
// Start the descent on the actual grade, omitting it entirely on a flat fallback.
export function stairs(
  g: Place,
  at: number,
  start: number,
  end: number,
  count: number,
  approach: number,
) {
  const sign = Math.sign(start)
  const f = g.frame(at, 0, (sign * Math.PI) / 2)
  const high = Math.abs(start),
    low = Math.abs(end)
  const ground = (u: number, d = 0) => g.floor(f, u, d)
  if (ground(high) - ground(low) < count * 0.08) return
  const point = (u: number, d: number) => f.at(u, ground(u, d) + 0.04, d)
  const n = Math.ceil((high - approach) / 0.65)
  const tread = (low - high) / count
  const edge = 0.93
  for (let i = 0; i < n; i++) {
    const a = approach + ((high - approach) * i) / n,
      b = approach + ((high - approach) * (i + 1)) / n
    g.quad(point(a, -edge), point(a, edge), point(b, edge), point(b, -edge), 0xb6b0a2, tile.gravel)
  }
  for (let j = 0; j < count; j++) {
    const a = high + tread * j
    // A flat tread per riser. Embed below the local crossfall.
    const top = Math.max(ground(a, -0.88), ground(a), ground(a, 0.88)) + 0.055
    g.box(f, a + tread / 2, top - 0.58, 0, tread, 0.58, edge * 2, 0xbab5a8)
  }
  for (const d of [-0.875, 0.875]) {
    const rail = (u: number) => f.at(u, ground(u, d) + 1.02, d)
    const first = high - 1.42
    const runs = Math.ceil((low - first) / 1.62)
    for (let i = 0; i <= runs; i++) {
      const u = first + ((low - first) * i) / runs
      g.post(f, u, d, ground(u, d) + 1.02, 0.04, steel)
      if (i) g.beam(rail(first + ((low - first) * (i - 1)) / runs), rail(u), 0.049, zinc)
    }
  }
}
