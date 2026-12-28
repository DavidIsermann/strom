import { Form, sides, tau, tilt, type Fit, type Point } from './form'

const strap = 0x20232b
export function portrait(g: Form, f: Fit) {
  const skin = f.skin,
    hair = f.hair
  const p = (x: number, y: number, z: number): Point => tilt(f.neck, 0, x, y, z)
  const n = g.count(16, 10, 7)
  const chin = f.commuter ? 0x402922 : skin
  g.loft(
    f.neck,
    [
      [0.009, 0.025, 0.042, -0.059, chin],
      [0.019, 0.044, 0.059, -0.05, chin],
      [0.044, 0.061, 0.071, -0.042, chin],
      [0.071, 0.072, 0.089, -0.025],
      [0.095, 0.079, 0.095, -0.021],
      [0.115, 0.078, 0.099, -0.017],
      [0.141, 0.079, 0.097, -0.015],
      [0.176, 0.076, 0.094, -0.01],
      [0.212, 0.049, 0.061],
      [0.221, 0, 0],
    ],
    skin,
    0,
    n,
  )
  if (!g.far) {
    g.loft(
      p(0, 0.067, -0.112),
      [
        [0, 0.013, 0.009],
        [0.011, 0.013, 0.022],
        [0.024, 0.01, 0.016],
        [0.053, 0.009, 0.003],
      ],
      skin,
      0,
      8,
    )
    g.line(
      [p(-0.024, 0.054, -0.109), p(-0.003, 0.049, -0.115), p(0.021, 0.052, -0.109)],
      0.0026,
      f.market ? 0x9d453c : 0x743c32,
      5,
    )
    for (const s of sides) {
      g.oval(p(0.078 * s, 0.091, -0.008), 0.013, 0.028, 0.017, skin, 0.08, 8)
      if (!f.sport) {
        g.oval(p(0.032 * s, 0.103, -0.108), 0.014, 0.005, 0.005, 0xf6d9bd, 0, 8, 4)
        g.oval(p(0.031 * s, 0.103, -0.112), 0.0058, 0.0059, 0.003, 0x3c2422, 0, 8, 4)
        g.line(
          [p(0.019 * s, 0.105, -0.115), p(0.032 * s, 0.109, -0.112), p(0.048 * s, 0.105, -0.099)],
          0.0019,
          hair,
          5,
        )
        g.line(
          [p(0.016 * s, 0.12, -0.114), p(0.037 * s, 0.125, -0.108), p(0.054 * s, 0.12, -0.092)],
          0.003,
          hair,
        )
        if (g.close) {
          g.oval(p(0.032 * s, 0.104, -0.113), 0.003, 0.002, 0.0015, 0xf5c9a8, 0, 5, 3)
          g.oval(p(0.081 * s, 0.073, -0.015), 0.006, 0.007, 0.006, f.market ? 0xeabc65 : skin, 0, 5, 3)
        }
      }
    }
  }
  g.oval(p(0, 0.14, 0.037), 0.086, 0.084, 0.076, hair, 0.15, n)
  if (f.market) {
    // Parted hair pulled up into a bun, with a matching tortoiseshell tie.
    g.oval(p(0, 0.176, -0.006), 0.09, 0.063, 0.112, hair, 0.17, n)
    g.oval(p(0, 0.213, 0.096), 0.042, 0.035, 0.041, 0xbe753e, 0.22, 8)
    g.oval(p(0.006, 0.245, 0.111), 0.065, 0.058, 0.058, hair, 0.38, n)
    for (const s of sides) {
      g.oval(p(s * 0.072, 0.151, -0.044), 0.022, 0.038, 0.071, hair, 0.48, 10)
      if (g.close)
        g.line(
          [
            p(0.001 * s, 0.158, -0.111),
            p(0.058 * s, 0.171, -0.096),
            p(0.081 * s, 0.147, -0.053),
            p(0.085 * s, 0.105, -0.043),
          ],
          0.005,
          hair,
        )
    }
  } else {
    if (!g.far) {
      for (const s of sides)
        g.line(
          [
            p(0.087 * s, 0.142, 0.042),
            p(0.079 * s, 0.063, 0.003),
            p(0.048 * s, 0.025, -0.054),
            p(0.075 * s, 0.104, -0.052),
            p(0.085 * s, 0.14, -0.066),
          ],
          0.0045,
          strap,
        )
    }
    const shell = p(0, 0.154, -0.002)
    g.loft(
      shell,
      [
        [-0.031, 0.083, 0.115],
        [-0.016, 0.098, 0.132],
        [0.002, 0.102, 0.136],
        [0.006, 0.105, 0.139, 0, f.helmet],
        [0.017, 0.104, 0.138, 0, f.helmet],
      ],
      strap,
      -0.18,
      n,
    )
    // Sweep from visor to nape. Vent channels are part of the shell
    // itself so they never detach from its silhouette in a side view.
    const steps = g.count(56, 24, 10),
      rings = g.count(11, 7, 5)
    g.surface(rings, steps, (i, a) => {
      const t = Math.PI * (i / (rings - 1) - 0.5)
      const k = Math.round((Math.abs(a > Math.PI ? a - tau : a) * steps) / tau)
      const vent = g.close && k % 4 === 2 && k < 12 && Math.abs(t) < 1.17 - k * 0.041
      const r = Math.cos(t) * (vent ? 0.952 : 1)
      const h = Math.max(0, Math.cos(a))
      g.vertex(
        ...tilt(shell, -0.18, 0.104 * r * Math.sin(a), 0.013 + 0.097 * h * r, 0.138 * Math.sin(t)),
        vent ? strap : f.helmet,
      )
    })
    if (f.sport) {
      const visor = f.gravel ? 0x714966 : 0x23667a
      g.loft(
        p(0, 0.104, -0.098),
        [
          [-0.027, 0.049, 0.026],
          [-0.02, 0.067, 0.029],
          [0.012, 0.082, 0.036],
          [0.018, 0.081, 0.036, 0, 0x97becc],
          [0.02, 0.081, 0.036, 0, strap],
          [0.024, 0.069, 0.028, 0, strap],
        ],
        visor,
        0.12,
        n,
      )
      for (const s of sides)
        g.bar(p(s * 0.074, 0.117, -0.098), p(s * 0.085, 0.113, -0.012), 0.006, strap)
      if (f.gravel) {
        g.oval(p(0, 0.092, 0.096), 0.04, 0.038, 0.044, 0x342829, 0, 8)
        g.oval(p(0, 0.031, 0.135), 0.045, 0.094, 0.041, hair, -0.56, 10)
      }
    }
  }
}
