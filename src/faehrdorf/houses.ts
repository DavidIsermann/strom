import {
  accent,
  brick,
  dining,
  iron,
  lead,
  lime,
  pane,
  room,
  type Builder,
  type P,
} from '../kaiserswerth/fabric'
import { plank, post } from '../landwege/surfaces'
import type { Ground } from '../deichweg/profile'
import { facing } from './fronts'

const pine = 0x28504a,
  oxblood = 0x79352b,
  sill = 0xb9ae95
const lamp = accent(0xffedc4, 'lantern')

/** Unit UVs on the complete glass keep the curtain continuous behind the bars. */
function window(
  m: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  glass: number,
  shutters?: number,
  trim = lime,
) {
  m.panel(x, y - 0.05, 0.024, w + 0.15, h + 0.14, 0x443832)
  m.panel(x, y, 0.044, w, h, trim)
  m.panel(x, y + 0.075, 0.059, w - 0.15, h - 0.15, glass)
  m.panel(x, y, 0.08, 0.063, h, trim)
  m.panel(x, y + h * 0.68, 0.085, w, 0.059, trim)
  m.detail(1, () => {
    m.box(x, y - 0.105, 0.103, w + 0.28, 0.107, 0.253, sill)
    for (const sign of [-1, 1]) {
      m.box(x + sign * (w / 2 - 0.025), y, 0.057, 0.082, h, 0.132, trim)
      if (!shutters) continue
      const u = x + sign * (0.75 * w + 0.096)
      m.box(u, y, 0.061, w * 0.48, h, 0.14, post(shutters))
      m.detail(2, () => {
        for (const v of [0.15, 0.84]) m.box(u, y + v * h, 0.145, w * 0.47, 0.075, 0.039, plank(shutters))
        for (let i = 1; i < 5; i++)
          m.panel(u + (0.096 * i - 0.24) * w, y + 0.05, 0.134, 0.012, h - 0.1, iron)
      })
    }
    m.detail(2, () => {
      m.box(x, y + h, 0.055, w + 0.235, 0.112, 0.166, 0x89604a)
      if (h > 1.3) m.panel(x, y + 0.34 * h, 0.084, w, 0.033, trim)
    })
  })
}

function eave(m: Builder, w: number, y: number, downpipe: number) {
  m.box(w / 2, y - 0.155, 0.09, w + 0.14, 0.148, 0.34, 0x423930)
  m.detail(1, () => {
    m.box(w / 2, y - 0.14, 0.285, w + 0.2, 0.117, 0.13, lead)
    m.round(downpipe, 0.15, -0.4, y - 0.46, 0.073, 0.067, lead, 7)
    m.beam([downpipe, y - 0.46, 0.15], [downpipe, y - 0.1, 0.28], 0.133, lead)
    for (let v = 0.54; v < y - 0.6; v += 1.87) m.box(downpipe, v, 0.136, 0.185, 0.049, 0.18, iron)
  })
}

function sconce(m: Builder, x: number, y: number) {
  m.at(x, y, 0, 0, () => {
    m.beam([0, 0.42, 0], [0, 0.44, 0.51], 0.058, iron)
    m.round(0, 0.46, 0.18, 0.43, 0.031, 0.034, iron, 6)
    m.round(0, 0.46, 0.08, 0.21, 0.24, 0.064, pine, 9)
    m.round(0, 0.46, -0.106, 0.078, 0.073, 0.108, lamp, 8)
    m.at(0, 0, 0.49, 0, () => m.lamp(0))
  })
}

// Shallow segmental brick arch. Each soldier spans the joint like a wedge.
function lintel(m: Builder, x: number, y: number, w: number, rise: number, depth: number, n: number) {
  const edge = (t: number, outer: number): P => [
    x + ((w + outer * 0.26) * t) / 2,
    y + rise * (1 - t * t) + outer * 0.213,
    depth,
  ]
  for (let i = 0; i < n; i++) {
    const a = (2 * (i + 0.034)) / n - 1,
      b = (2 * (i + 0.966)) / n - 1
    m.face(
      [0x95513e, 0x854537, 0xa2664a, 0x754136][i % 4],
      edge(a, 0),
      edge(b, 0),
      edge(b, 1),
      edge(a, 1),
    )
  }
}

function door(m: Builder, x: number, w: number, h: number, paint: number) {
  const rise = h * 0.115,
    shoulder = h - rise
  m.panel(x, -0.3, 0.031, w + 0.14, shoulder + 0.32, 0x241e1a)
  const n = 2 * Math.ceil(3 * w)
  for (let i = 0; i < n; i++) {
    const a = (2 * i) / n - 1,
      b = (2 * (i + 1)) / n - 1
    const l = x + (a * w) / 2,
      r = x + (b * w) / 2
    m.face(
      post(paint),
      [l, -0.22, 0.056],
      [r - 0.012, -0.22, 0.056],
      [r - 0.012, h - rise * b * b, 0.056],
      [l, h - rise * a * a, 0.056],
    )
  }
  lintel(m, x, shoulder, w, rise, 0.063, n + 1)
  m.panel(x, -0.13, 0.089, 0.04, h + 0.13, iron)
  for (const s of [-1, 1]) {
    const u = x + s * w * 0.25
    m.box(x + s * (w / 2 + 0.065), -0.26, 0.056, 0.139, shoulder + 0.26, 0.164, brick(0x794139))
    m.detail(1, () => {
      for (const v of [0.17, 0.78]) {
        m.box(u, h * v, 0.089, w * 0.47, 0.104, 0.057, plank(paint))
        m.box(u + s * w * 0.153, h * v, 0.136, w * 0.248, 0.063, 0.043, iron)
      }
      m.beam(
        [x + s * 0.456 * w, h * 0.2, 0.091],
        [x + s * 0.044 * w, h * 0.76, 0.091],
        0.061,
        plank(paint),
        0.133,
      )
      m.box(x + s * 0.11, h * 0.46, 0.133, 0.067, 0.206, 0.061, 0xb19869)
    })
  }
}

// The low red-tiled outbuilding faces the first bend broadside. The gate
// and high ventilation lights retain the original farm mask's bay positions.
export function southern(m: Builder, g: Ground) {
  facing(m, g, 'stable', (w) => {
    eave(m, w, 2.46, 0.32)
    for (const x of [w / 6, w / 2]) window(m, x, 1.26, 1.31, 0.72, x < w / 3 ? pane : room)
    door(m, (5 * w) / 6, 3.55, 2.05, pine)
    sconce(m, w - 4.38, 1.83)
    m.detail(1, () => {
      // A low stack under the eaves, split end grain facing the lane.
      const randomLengths = [0.37, 0.43, 0.34, 0.39, 0.42]
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 10 - j; i++) {
          const d = randomLengths[(i + j * 3) % 5]
          m.box(
            3.43 + (i + j * 0.5) * 0.24,
            -0.08 + j * 0.211,
            d / 2 + 0.066,
            0.226,
            0.194,
            d,
            plank([0x98704b, 0xbe9162, 0xa77b55][(i + j) % 3]),
          )
        }
    })
  })
  facing(m, g, 'stableEnd', (w) => {
    window(m, 0.25 * w, 1.29, 1.24, 0.67, pane)
    window(m, 0.75 * w, 1.29, 1.24, 0.67, pane)
    m.beam([0, 2.45, 0.09], [w / 2, 3.96, 0.09], 0.19, 0x593c31, 0.12)
    m.beam([w / 2, 3.96, 0.09], [w, 2.45, 0.09], 0.19, 0x593c31, 0.12)
  })
  facing(m, g, 'south', (w) => {
    window(m, w * 0.625, 3.04, 2.24, 1.38, dining, undefined, iron)
    window(m, w * 0.875, 0.58, 2.24, 1.39, room, undefined, iron)
  })
  facing(m, g, 'gable', (w) => {
    // Vent in the steep garden gable above the dormers of the front house.
    const u = w * 0.505
    const ring = (r: number, i: number, z: number): P => [
      u + r * Math.cos((i * Math.PI) / 12),
      10.32 + r * Math.sin((i * Math.PI) / 12),
      z,
    ]
    for (let i = 0; i < 24; i++) {
      m.face(0x282522, [u, 10.32, 0.052], ring(0.69, i, 0.052), ring(0.69, i + 1, 0.052))
      const face = i % 3 === 0 ? 0x986047 : 0x824934
      m.face(
        face,
        ring(0.69, i, 0.09),
        ring(0.93, i, 0.09),
        ring(0.93, i + 0.95, 0.09),
        ring(0.69, i + 0.95, 0.09),
      )
    }
    m.detail(1, () => {
      for (let j = -3; j <= 3; j++)
        m.box(
          u,
          10.29 + j * 0.18,
          0.069,
          2 * Math.sqrt(0.69 ** 2 - (j * 0.18) ** 2),
          0.073,
          0.052,
          plank(0x62544b),
        )
      for (const x of [u - 3.63, u + 3.63]) {
        m.box(x, 8.52, 0.04, 0.084, 0.65, 0.082, iron)
        m.box(x, 8.79, 0.047, 0.39, 0.066, 0.094, iron)
      }
    })
  })
  facing(m, g, 'orchard', (w) => {
    window(m, w / 12, 0.88, 1.44, 2.14, room)
    window(m, (3 * w) / 12, 0.88, 1.44, 2.14, dining)
    window(m, (9 * w) / 12, 4.64, 1.44, 2.14, room)
  })
}

export function oberbach(m: Builder, g: Ground) {
  facing(m, g, 'garden', (w) => {
    window(m, w * 0.1, 0.88, 1.03, 2.09, room, oxblood)
    window(m, w * 0.7, 0.88, 1.03, 2.09, dining, oxblood)
    window(m, w * 0.9, 0.88, 1.03, 2.09, room, oxblood)
    sconce(m, 0.39 * w, 2.38)
  })
  facing(m, g, 'return', (w) => {
    // A tall unbroken lintel over the kitchen wing, below the dormers.
    eave(m, w, 4.92, w - 0.23)
    window(m, w * 0.3, 0.598, 1.04, 1.445, room, oxblood)
    window(m, w * 0.7, 0.598, 1.04, 1.445, dining, oxblood)
    window(m, w * 0.9, 0.598, 1.04, 1.445, pane, oxblood)
  })
  facing(m, g, 'high', (w) => {
    window(m, w / 2, 4.61, 2.04, 2.12, pane, undefined, iron)
    window(m, w / 6, 4.61, 2.04, 2.12, pane, undefined, iron)
    window(m, (w * 5) / 6, 0.88, 2.04, 2.12, pane, undefined, iron)
    window(m, w / 6, 0.88, 2.04, 2.12, dining, undefined, iron)
    window(m, w / 2, 0.88, 2.04, 2.12, room, undefined, iron)
    window(m, (w * 5) / 6, 4.61, 2.04, 2.12, room, undefined, iron)
  })
  facing(m, g, 'house', (w) => {
    window(m, w * 0.125, 0.78, 1.13, 1.9, room, pine)
    window(m, w * 0.625, 4.11, 1.13, 1.9, dining, pine)
    window(m, w * 0.875, 4.11, 1.13, 1.9, pane, pine)
  })
}

export function bend(m: Builder, g: Ground) {
  facing(m, g, 'terrace', (w) => {
    window(m, w * 0.25, 0.72, 1.94, 1.74, room, undefined, iron)
    window(m, w * 0.75, 3.77, 1.94, 1.74, dining, undefined, iron)
    window(m, (w * 11) / 12, 3.77, 1.94, 1.74, room, undefined, iron)
  })
  facing(m, g, 'paddock', (w) => {
    window(m, w * 0.625, 1.02, 1.27, 2.455, room, oxblood)
    window(m, w * 0.875, 1.02, 1.27, 2.455, dining, oxblood)
  })
  facing(m, g, 'barnEnd', (w) => {
    window(m, w * 0.5, 3.4, 1.54, 1.69, room)
    // Slatted timber and the projecting lintel turn onto the narrow return.
    m.box(w / 2, 5.87, 0.09, w + 0.12, 0.22, 0.21, plank(0x5b4639))
    m.detail(1, () => {
      for (let j = 0; j < 9; j++) m.box(0.3 + j * 0.63, 6.09, 0.06, 0.58, 0.41, 0.13, post(0x835439))
    })
  })
  facing(m, g, 'barn', (w) => {
    eave(m, w, 6.54, 0.21)
    door(m, (5 * w) / 6, 3.29, 5.36, 0x5c392a)
    for (const x of [w / 6, w / 2]) {
      window(m, x, 3.4, 1.15, 1.7, x < w / 3 ? dining : room)
      m.detail(1, () => lintel(m, x, 5.22, 1.35, 0.082, 0.14, 11))
    }
    sconce(m, 8.05, 3.18)
    // A pegged timber rain hood with three triangular brackets.
    m.face(0x525354, [0.12, 3.01, 0.01], [7.52, 3.01, 0.01], [7.52, 2.57, 1.24], [0.12, 2.57, 1.24])
    m.box(3.82, 2.41, 1.19, 7.44, 0.17, 0.13, plank(0x684433))
    for (const x of [0.69, 3.98, 7.02]) {
      m.beam([x, 2.94, 0], [x, 2.47, 1.23], 0.135, plank(0x614639), 0.153)
      m.beam([x, 1.76, 0], [x, 2.53, 1.01], 0.116, plank(0x705038))
    }
  })
}

/** Hilgershof, Rheindamm. The generic LoD2 material depicts a light rendered
 * house here. A thin brick facing returns around the corner, just outside the
 * baked sills. Match the low, irregular farm lights and blind central opening. */
export function hilgershof(m: Builder, g: Ground) {
  const fired = brick(0x805641)
  facing(m, g, 'west', (w) => {
    m.box(w / 2, -0.92, 0.061, w + 0.011, 6.86, 0.25, fired)
    m.at(0, 0, 0.187, 0, () => {
      window(m, w * 0.5, 3.08, 0.7, 1.31, pane)
      lintel(m, w * 0.5, 4.5, 0.87, 0.066, 0.136, 9)
    })
  })
  facing(m, g, 'eaves', (w) => {
    m.box(w / 2, -0.92, 0.061, w + 0.026, 6.87, 0.25, fired)
    m.box(w / 2, -0.65, 0.182, w, 0.69, 0.038, brick(0x594337))
    m.at(0, 0, 0.187, 0, () => {
      eave(m, w, 6.02, w - 0.055)
      window(m, w - 3.1, 1.26, 1.24, 1.13, room)
      for (const x of [1.32, 3.61, 6.59]) {
        const y = x > 5 ? 4.25 : 1.62
        window(m, x, y, 0.55, 0.88, pane)
        lintel(m, x, y + 0.93, 0.69, 0.07, 0.124, 7)
      }
      m.box(5.12, -0.57, 0.168, 0.13, 5.06, 0.14, post(0x594132))
      m.box(4.79, 4.32, 0.206, 0.86, 0.156, 0.23, plank(0x56372a))
    })
  })
  facing(m, g, 'hilgers', (w) => {
    const peak = 10.92
    m.box(w / 2, -0.91, 0.068, w + 0.35, 6.93, 0.26, fired)
    m.face(fired, [-0.17, 6.02, 0.198], [w + 0.17, 6.02, 0.198], [w / 2, peak, 0.198])
    // Triangles of turned brickwork along the two verges. The Builder's
    // two wash codes distinguish the directions within the same draw.
    m.detail(1, () => {
      const restore = m.wash
      for (const sign of [-1, 1]) {
        m.wash = sign < 0 ? 1 : 2
        const x = (i: number) => w / 2 + sign * (w / 2 + 0.17) * (1 - i / 7)
        const y = (i: number) => 6.02 + ((peak - 6.02) * i) / 7
        for (let i = 0; i < 7; i++)
          m.face(
            brick(0x865d48),
            [x(i), y(i), 0.222],
            [x(i + 1), y(i), 0.222],
            [x(i + 1), y(i + 1), 0.222],
          )
      }
      m.wash = restore
    })
    for (const u of [-0.17, w + 0.17])
      m.beam([u, 6.01, 0.11], [w / 2, peak, 0.11], 0.335, 0x554237, 0.152)
    m.at(0, 0, 0.2, 0, () => {
      for (const x of [1.79, w - 1.79]) {
        window(m, x, 1.43, 1.48, 1.16, x < 3 ? dining : room)
        lintel(m, x, 2.69, 1.7, 0.044, 0.127, 15)
        window(m, x, 4.32, 0.66, 0.94, pane)
        lintel(m, x, 5.36, 0.77, 0.08, 0.127, 9)
      }
      for (const y of [1.55, 4.32, 7.25]) {
        m.panel(w / 2, y, 0.036, 0.574, 1.01, 0x392e25)
        if (y < 3) m.panel(w / 2, y + 0.021, 0.055, 0.47, 0.925, brick(0x724636))
        else m.panel(w / 2, y + 0.093, 0.058, 0.42, 0.832, y > 7 ? pane : room)
        lintel(m, w / 2, y + 1.013, 0.61, 0.09, 0.08, 7)
      }
      m.detail(1, () => {
        for (const x of [3.38, 6.34]) {
          m.box(x, 5.84, 0.068, 0.071, 0.42, 0.063, iron)
          m.box(x, 5.993, 0.069, 0.28, 0.052, 0.066, iron)
        }
      })
    })
  })
  facing(m, g, 'bakehouse', (w) => {
    door(m, w / 4, 3.35, 3.45, pine)
    eave(m, w, 4.2, w - 0.14)
    window(m, w * 0.75, 2.18, 1.2, 1.08, room)
    sconce(m, 4.68, 2.29)
  })
  facing(m, g, 'north', (w) => {
    window(m, w * 0.25, 1.07, 1.12, 2.58, dining, pine)
    window(m, w * 0.75, 1.07, 1.12, 2.58, room, pine)
  })
}

export function landing(m: Builder, g: Ground) {
  facing(m, g, 'shed', (w) => {
    eave(m, w, 4.86, w - 0.3)
    door(m, w * 0.25, 4.13, 2.73, 0x526555)
    window(m, w * 0.75, 1.72, 1.43, 0.89, room)
  })
  facing(m, g, 'ferry', (w) => {
    window(m, w * 0.125, 0.78, 1.14, 1.89, dining, pine)
    window(m, w * 0.375, 0.78, 1.14, 1.89, room, pine)
    window(m, w * 0.625, 0.78, 1.14, 1.89, pane, pine)
    window(m, w * 0.875, 0.78, 1.14, 1.89, pane, pine)
    window(m, w * 0.875, 4.1, 1.14, 1.89, room, pine)
  })
  facing(m, g, 'ferrySide', (w) => {
    window(m, (w * 5) / 6, 0.78, 1.39, 1.89, dining)
    window(m, (w * 5) / 6, 4.1, 1.39, 1.89, room)
  })
}
