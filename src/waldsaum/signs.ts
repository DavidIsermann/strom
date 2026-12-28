import { type Builder } from '../kaiserswerth/fabric'
import { plank, post } from '../landwege/surfaces'
import { ink, roundFace } from './atlas'
import type { Feature } from './types'

const zinc = 0x9ba5a2,
  iron = 0x555d59,
  cream = 0xf5f2e4
const timber = post(0x76604a)
const arms = {
  cross: ['Hüttenweg', 'Königsweg'],
  fischer: ['Fischerhüttenweg', 'Kronprinzessinnenweg'],
  krone: ['Havelchaussee', 'Kronprinzessinnenweg'],
  schwarz: ['Schwarzer Weg', 'Havelchaussee'],
  schildhorn: ['Straße am Schildhorn', 'Havelchaussee'],
  postfenn: ['Am Postfenn', 'Havelchaussee'],
}
function pole(b: Builder, top: number, paint = zinc) {
  b.round(0, 0, -0.48, top, 0.041, 0.039, paint, 8)
  b.detail(1, () => {
    b.round(0, 0, -0.12, 0.08, 0.096, 0.073, 0x777366, 8)
    b.round(0, 0, top, top + 0.018, 0.046, 0.039, iron, 8)
  })
}

function blade(b: Builder, name: string, y: number, side: number, cycle = false) {
  const w = cycle ? 1.14 : Math.max(0.92, Math.min(1.63, 0.081 * name.length + 0.18))
  const h = cycle ? 0.227 : 0.21,
    x = side * (w * 0.5 + 0.066)
  b.box(x, y, 0, w, h, 0.043, cycle ? 0x255e49 : 0x858982)
  for (const a of [0, Math.PI])
    b.at(x, y, 0, a, () => {
      b.panel(0, 0.01, 0.023, w - 0.025, h - 0.02, ink(name))
      if (cycle) {
        const f = side * Math.cos(a)
        b.face(
          0x236e4c,
          [(f * w) / 2, 0, 0.012],
          [f * (w / 2 + 0.134), h / 2, 0.012],
          [(f * w) / 2, h, 0.012],
        )
        b.face(
          cream,
          [(f * w) / 2, 0.018, 0.014],
          [f * (w / 2 + 0.109), h / 2, 0.014],
          [(f * w) / 2, h - 0.018, 0.014],
        )
      }
    })
  b.detail(1, () => {
    for (const dy of [0.033, h - 0.033]) {
      b.round(0, 0, y + dy - 0.012, y + dy + 0.012, 0.045, 0.045, 0xc0c8c3, 7)
      b.box(side * 0.063, y + dy - 0.013, 0, 0.057, 0.026, 0.046, iron)
    }
  })
}

function shared(b: Builder) {
  pole(b, 2.38)
  const y = 2.24
  const r = 0.325
  const n = 24
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n,
      d = (2 * Math.PI * (i + 1)) / n
    const x = r * Math.cos(a),
      u = r * Math.cos(d),
      h = y + r * Math.sin(a),
      v = y + r * Math.sin(d)
    b.face(iron, [x, h, 0.057], [u, v, 0.057], [u, v, 0.084], [x, h, 0.084])
    b.face(zinc, [0, y, 0.057], [x, h, 0.057], [u, v, 0.057])
  }
  roundFace(b, 0, y, 0.085, r, true)
  b.detail(1, () => {
    for (const k of [-1, 1]) {
      b.box(0, y + k * 0.115, 0.045, 0.43, 0.031, 0.023, iron)
      b.round(0, 0, y + k * 0.115 - 0.014, y + k * 0.115 + 0.014, 0.049, 0.049, zinc, 8)
    }
  })
}

function board(b: Builder, havel: boolean) {
  for (const x of [-0.79, 0.79]) {
    b.box(x, -0.62, 0, 0.144, 2.88, 0.153, timber)
    b.detail(1, () => {
      b.box(x, -0.34, 0, 0.155, 0.48, 0.166, 0x554f40)
      b.beam([x, 1.9, 0], [x, 2.19, 0.25], 0.062, timber)
      for (const y of [0.89, 1.93]) b.box(x, y, 0.084, 0.026, 0.026, 0.018, zinc)
    })
  }
  b.box(0, 0.81, 0.016, 1.46, 1.22, 0.11, plank(0x523e2f))
  b.panel(0, 0.874, 0.074, 1.34, 1.078, ink(havel ? 'Havelhöhenweg' : 'Grunewald'))
  for (const h of [0.781, 1.952]) b.box(0, h, 0.067, 1.79, 0.092, 0.127, plank(0x887051))
  b.roof(0, 0, 1.99, 0.64, 2.22, 0.123, 0x45473c, 0, plank(0x584638))
  b.detail(1, () => {
    for (const s of [-1, 1]) {
      b.box(s * 0.694, 0.857, 0.071, 0.053, 1.1, 0.07, timber)
      b.box(0, 2.17, s * 0.296, 2, 0.055, 0.061, plank(0x6a543b))
    }
    b.box(0, 2.335, 0, 2, 0.027, 0.063, 0x585a50)
  })
}

// The weathered wooden finger and green mast appear twice by the cemetery.
function finger(b: Builder, wood: boolean) {
  pole(b, 2.4, wood ? 0x315849 : zinc)
  const edge = wood ? 1 : -1
  const color = wood ? plank(0x77633d) : 0x274454
  b.box(0, 2.15, 0.064, 1.21, 0.231, 0.054, color)
  b.face(color, [edge * 0.605, 2.15, 0.091], [edge * 0.811, 2.266, 0.091], [edge * 0.605, 2.381, 0.091])
  b.panel(0, 2.169, 0.093, 1.173, 0.19, ink(wood ? 'Zum Friedhof' : 'Fähre Lindwerder'))
  b.detail(1, () => {
    b.box(0, 2.379, 0.065, 1.23, 0.019, 0.087, wood ? iron : zinc)
    for (const y of [2.166, 2.327]) b.round(0, 0, y, y + 0.02, 0.048, 0.048, zinc, 7)
  })
  if (wood) b.at(0, 0, 0, -1.22, () => blade(b, 'Havelchaussee', 1.866, -1))
}

function waystone(b: Builder, kind: Feature) {
  const tall = kind === 'mile',
    h = tall ? 1.18 : 0.93
  const stone = 0x1000000 * 3 + 0x9d9582
  if (kind === 'trail') {
    b.box(0, -0.24, 0, 0.155, 1.51, 0.155, timber)
    b.box(0, 1.27, 0, 0.16, 0.018, 0.16, iron)
    b.panel(0, 1.05, 0.081, 0.138, 0.138, ink('Wegmarke'))
    b.detail(1, () => {
      b.box(0, 0.94, 0, 0.161, 0.043, 0.161, 0xc3ac59)
      b.box(0, 0.893, 0, 0.161, 0.041, 0.161, 0x436575)
    })
  } else {
    b.box(0, -0.32, 0, 0.37, h + 0.32, 0.37, stone)
    b.box(0, h, 0, 0.344, 0.043, 0.344, stone)
    b.panel(0, h - 0.226, 0.187, 0.33, 0.173, ink('Waldweg'))
    b.detail(1, () => {
      b.panel(0, h - 0.407, 0.187, 0.122, 0.122, ink('Wegmarke'))
      b.box(0, h + 0.043, 0, 0.319, 0.02, 0.319, 0x88816c)
      b.box(0, -0.22, 0, 0.425, 0.29, 0.425, 0x686758)
    })
  }
}

export function sign(b: Builder, kind: Feature, s: number) {
  if (kind === 'shared') shared(b)
  else if (kind === 'map' || kind === 'havelMap') board(b, kind === 'havelMap')
  else if (kind === 'wood' || kind === 'ferry') finger(b, kind === 'wood')
  else if (kind === 'cycle') {
    const north = s < 9000 ? 'Grunewaldturm' : s < 13600 ? 'Schildhorn' : 'Spandau'
    pole(b, 2.62)
    const direction = s > 14400 && s < 14500 ? -1 : 1
    blade(b, north, 2.337, direction, true)
    blade(b, s < 8000 ? 'Potsdam' : 'Wannsee', 2.073, -direction, true)
  } else if (kind in arms) {
    const [main, cross] = arms[kind as keyof typeof arms]
    pole(b, 2.61)
    const side = kind === 'schildhorn' ? -1 : 1
    blade(b, main, 2.32, side)
    b.at(0, 0, 0, Math.PI / 2, () => blade(b, cross, 2.07, -1))
  } else waystone(b, kind)
}
