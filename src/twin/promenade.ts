import { courses } from './burgplatz'
import { attic, brick, render, sash, shop, slate, transom, type Edge, type Wall } from './relief'

type Add = (edge: Edge, decorate: (wall: Wall) => void) => void
const zinc = 0x595b5d
const chalk = 0xcdc6b6
const shell = 0xa59c8a

function eave(w: Wall, height: number, color = chalk) {
  w.ledge(-0.085, w.width + 0.085, height - 0.39, height - 0.08, 0, 0.49, color)
  w.ledge(-0.13, w.width + 0.13, height - 0.09, height + 0.085, -0.04, 0.59, zinc)
  w.face(0, w.width, height - 0.82, height - 0.39, 0.275, color, 0, 0.36)
}

function shops(w: Wall, count: number, height: number) {
  const pitch = w.width / count
  const sill = 8.04
  w.ledge(0, w.width, 7.59, sill - 0.13, 0, 0.34, 0x72685d)
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * pitch
    w.window(x, sill, pitch - 0.45, height - sill - 0.3, zinc, shop)
    w.ledge(x - 0.5 * pitch, x - 0.5 * pitch + 0.23, 7.63, height, 0, 0.42, shell)
  }
  w.ledge(0, w.width, height - 0.25, height + 0.03, 0.03, 0.52, shell)
  if (count < 2) return
  const cloth = count === 3 ? 0x576253 : 0x833e34
  for (let i = 0; i < count; i++) {
    const l = i * pitch + 0.12,
      r = (i + 1) * pitch - 0.12
    w.quad(
      [l, height - 1, 1.63],
      [r, height - 1, 1.63],
      [r, height - 0.3, 0.29],
      [l, height - 0.3, 0.29],
      cloth,
    )
    w.face(l, r, height - 1.22, height - 1, 1.63, cloth)
    w.face(l, r, height - 1.24, height - 1.18, 1.64, 0xd1c4a4)
  }
}

/** Fold the coping around the slanted gable edge at its measured pitch. */
function verge(w: Wall, x: number, y: number, end: number, top: number) {
  w.quad(
    [x, y - 0.21, 0.36],
    [end, top - 0.21, 0.36],
    [end, top + 0.04, 0.36],
    [x, y + 0.04, 0.36],
    shell,
  )
  w.quad(
    [x, y + 0.04, 0.36],
    [end, top + 0.04, 0.36],
    [end, top + 0.04, -0.14],
    [x, y + 0.04, -0.14],
    zinc,
  )
  w.quad(
    [x, y - 0.21, -0.03],
    [end, top - 0.21, -0.03],
    [end, top - 0.21, 0.36],
    [x, y - 0.21, 0.36],
    0x635749,
  )
}

function blocks(
  w: Wall,
  axes: number[],
  rows: number[],
  top: number,
  color: number,
  width: number,
  height: number,
  finish = render,
) {
  for (const [i, y] of rows.entries()) {
    const next = rows[i + 1]
    courses(
      w,
      axes,
      y - 0.64,
      next ? next - 0.64 : top,
      y,
      height,
      width,
      color,
      finish,
      finish === brick ? shell : chalk,
    )
  }
  eave(w, top)
}

function market(add: Add) {
  // Gallery wing across the return. Three arched entries below paired lights.
  add([127.9, 357.8, 112.8, 365], (w) => {
    blocks(w, [1.12, 3.54, 6.38, 8.85, 11.44, 14.12], [15.1, 18.48, 21.86], 24.82, 0xbeb9b0, 1.67, 2.1)
    w.face(0, w.width, 7.63, 14.46, 0.06, 0xbdb7aa, render)
    for (const x of [3.02, 8.32, 13.55]) w.window(x, 7.81, 2.17, 5.25, shell, shop, 0, 1)
    for (const y of [14.43, 17.8, 21.2]) w.ledge(0, w.width, y - 0.12, y + 0.17, 0.03, 0.45, 0x776b5e)
  })
  // Only the first 1.35 m at the intersection are exposed above the quay.
  add([79.74, 412.41, 67.93, 409.28], (w) => {
    w.face(w.width - 1.42, w.width, 7.25, 26.28, 0.05, 0x76544a, brick)
    w.ledge(w.width - 1.42, w.width + 0.08, 26.06, 26.31, 0, 0.4, zinc)
  })
  add([48.04, 478.09, 47.65, 490.08], (w) => {
    verge(w, 0, 16.71, 6, 22.97)
    verge(w, 6, 22.97, 12, 16.71)
    w.window(6, 18.42, 1.2, 1.55, shell)
    for (const y of [12.13, 15.28]) for (const x of [4.25, 7.65]) w.window(x, y, 1.01, 1.58, shell)
  })
  // The short return is heavily foreshortened in the original oblique image.
  add([54.61, 511.97, 42.07, 507.08], (w) => {
    w.face(0, w.width, 11.38, 21.77, 0.04, 0x855e4f, brick)
    for (const x of [2.4, 11.25]) for (const y of [15.2, 18.94]) w.window(x, y, 1, 1.85, shell)
    shops(w, 3, 11.38)
    eave(w, 21.77)
  })
  add([42.07, 507.08, 34.18, 527.38], (w) => {
    blocks(
      w,
      [2, 5.63, 9.12, 12.67, 16.56, 20.05],
      [12.68, 15.93, 19.01],
      21.77,
      0x79594b,
      2.01,
      2.1,
      brick,
    )
    shops(w, 6, 12.04)
    dormers(w, 21.77, [2, 5.63, 9.12, 12.67, 16.56, 20.05])
    // The white balconies form the projecting vertical accent next to the crossing.
    for (const y of [12.48, 15.73, 18.81]) {
      w.ledge(15.27, 17.86, y - 0.19, y + 0.08, 0.06, 1.32, chalk)
      w.ledge(15.27, 17.86, y + 0.08, y + 0.79, 1.21, 1.32, chalk)
      for (const x of [15.27, 17.76]) w.ledge(x, x + 0.1, y + 0.08, y + 0.79, 0.22, 1.3, shell)
    }
  })
  add([34.18, 527.38, 29.52, 539.36], (w) => {
    blocks(w, [1.91, 4.96, 7.43, 10.99], [12.48, 15.82, 19.16], 21.77, 0x896a59, 1.64, 1.98, brick)
    shops(w, 3, 11.84)
    dormers(w, 21.77, [1.91, 4.96, 7.43, 10.99])
  })

  add([30.68, 540.15, 29.06, 542.52], (w) => {
    blocks(w, [1.42], [12.48, 15.82, 19.16], 22.76, 0x896a59, 1.65, 1.98, brick)
    shops(w, 1, 11.84)
  })
  add([30.74, 543.66, 28.15, 541.91], (w) => {
    w.face(0, w.width, 22.7, 32.84, 0.045, 0x825c50, brick)
    eave(w, 32.84, shell)
  })
  add([28.15, 541.91, 26.57, 544.26], (w) => {
    blocks(w, [1.54], [11.3, 14.58, 17.86, 21.14, 24.42], 27.48, 0x7d574d, 1.16, 1.94, brick)
    shops(w, 1, 10.66)
    w.face(0, w.width, 27.56, 31.25, 0.04, 0x795649, brick)
    w.window(1.43, 31.28, 2.14, 1.06, chalk)
    eave(w, 32.84)
  })
  add([26.57, 544.26, 24.29, 547.65], (w) => {
    const floors = [12.48, 15.72, 18.96, 22.2, 25.44, 28.68, 31.92]
    blocks(w, [1.07, 2.99], floors, 34.35, 0x756052, 1.48, 2.14, brick)
    shops(w, 1, 11.84)
    for (const y of floors) w.ledge(-0.08, w.width + 0.08, y - 0.41, y - 0.17, 0.13, 0.61, chalk)
    w.quad([0, 34.35, 0.17], [w.width, 34.35, 0.17], [w.width, 36.3, 0.17], [0, 34.4, 0.17], zinc)
    verge(w, 0, 34.35, w.width, 36.3)
  })
  const rotunda: Edge[] = [
    [23.85, 547.35, 22.56, 549.28],
    [22.56, 549.28, 22.27, 550.72],
    [22.27, 550.72, 22.37, 552.18],
    [22.37, 552.18, 22.83, 553.57],
    [22.83, 553.57, 23.64, 554.8],
    [23.64, 554.8, 24.73, 555.78],
  ]
  for (const edge of rotunda)
    add(edge, (w) => {
      blocks(
        w,
        [w.width / 2],
        [12.39, 15.63, 18.87, 22.11, 25.35, 28.59],
        31.46,
        0x966d56,
        w.width - 0.4,
        2.17,
        brick,
      )
      shops(w, 1, 11.75)
      for (const y of [12.16, 18.64, 25.12])
        w.ledge(-0.115, w.width + 0.115, y - 0.24, y, 0.12, 0.55, chalk)
    })
}

// The convex corner is split across eight municipal photo islands. Each keeps
// its exact angle. Continuous balcony slabs step around those same chords.
function corner(add: Add) {
  const curve: Edge[] = [
    [6.74, 611.3, 4.67, 610.44],
    [4.67, 610.44, 2.46, 610.13],
    [2.46, 610.13, 0.23, 610.4],
    [0.23, 610.4, -1.74, 611.18],
    [-1.93, 611.28, -3.67, 612.54],
    [-3.67, 612.54, -5.09, 614.28],
    [-5.09, 614.28, -6.02, 616.32],
    [-6.02, 616.32, -6.42, 618.52],
  ]
  for (const edge of curve)
    add(edge, (w) => {
      const floors = [10.26, 13.43, 16.6, 19.77, 22.94, 26.11, 29.28]
      blocks(w, [w.width / 2], floors, 33.02, 0xb6b8b2, w.width - 0.35, 2.53)
      w.window(w.width / 2, 7.62, w.width - 0.31, 1.9, zinc, shop)
      for (const y of floors) {
        w.ledge(-0.2, w.width + 0.2, y - 0.43, y - 0.16, 0.06, 0.94, chalk)
        w.ledge(-0.2, w.width + 0.2, y - 0.16, y - 0.075, 0.78, 0.96, 0x525a5a)
        w.ledge(-0.24, w.width + 0.24, y + 0.62, y + 0.685, 0.82, 0.92, zinc)
        for (let k = 0; k < 4; k++) {
          const s = ((w.width + 0.3) * k) / 4 - 0.15
          w.face(s, s + 0.047, y - 0.08, y + 0.62, 0.88, zinc)
        }
      }
      w.ledge(-0.22, 0.12, 9.4, 32.68, 0, 0.31, shell)
      w.ledge(-0.12, w.width + 0.12, 32.13, 32.65, 0.21, 0.6, zinc)
    })
  add([-3.53, 619.25, -4.46, 623.02], (w) => {
    blocks(w, [1.96], [12.33, 15.5, 18.67, 21.84, 25.01, 28.18], 32.4, 0xb3b6b9, 2.08, 2)
  })
  for (const edge of [
    [-8.65, 632.96, -9.9, 635.55],
    [-9.9, 635.55, -7.5, 637.15],
  ] as Edge[]) {
    add(edge, (w) => {
      blocks(w, [1.45], [12.15, 15.17, 18.19], 22.04, 0xb0a594, 1.82, 2.07)
      shops(w, 1, 11.51)
    })
  }
  add([-4.32, 623.1, -9, 632.79], (w) => {
    blocks(w, [1.47, 4.93, 8.48], [12.05, 15.07, 18.09], 20.95, 0xbebebb, 1.67, 2.17)
    shops(w, 3, 11.41)
    dormers(w, 20.95, [1.47, 4.93, 8.48])
  })
}

export function promenade(add: Add) {
  market(add)
  corner(add)
  townhouses(add)
  bayReturns(add)
  south(add)
}

// On the pitched roofs the front is set back from the cornice. The cheeks
// continue into the existing LoD2 roof, whose ridge and slope stay untouched.
function dormers(w: Wall, height: number, axes: number[]) {
  for (const x of axes) {
    w.ledge(x - 0.94, x + 0.94, height + 0.5, height + 2.55, -2.62, -0.69, zinc)
    w.window(x, height + 0.94, 1.26, 1.34, 0x999389, attic, -0.66)
    w.ledge(x - 1.05, x + 1.05, height + 2.53, height + 2.69, -2.62, -0.3, 0x45464b)
  }
}

// The bays already project in the source geometry. Each front and return
// gets its own windows, avoiding a continuous grid across stepped façades.
function openings(w: Wall, axes: number[], sills: number[], width: number, height: number) {
  for (const x of axes)
    for (const y of sills) w.window(x, y, width, height, shell, width > 1.85 ? transom : sash)
}

function plaster(w: Wall, height: number, color: number) {
  w.face(0, w.width, 7.67, 11.18, 0.06, 0x847b6f, render)
  w.face(0, w.width, 11.18, height, 0.06, color, render, 0.81)
  w.ledge(0, w.width, 11.11, 11.34, 0, 0.38, shell)
  if (w.width > 5) {
    for (const x of [w.width * 0.18, w.width * 0.82]) w.window(x, 8.6, 1.35, 1.69, shell)
    w.window(w.width * 0.5, 7.8, 1.34, 2.88, zinc, shop)
  }
}

function bayReturns(add: Add) {
  // Narrow facets of the existing oriels. Their original photos often show
  // a stretched view of the street or the upper windows of the next house.
  const sides: [Edge, number][] = [
    [[-28.43, 678.4, -29.83, 678.7], 23],
    [[-30.48, 680.39, -29.65, 681.55], 23],
    [[-31.19, 685.54, -32.59, 685.84], 23],
    [[-33.25, 687.52, -32.41, 688.69], 23],
    [[-34.36, 692.35, -35.47, 692.72], 29.57],
    [[-36.5, 695.37, -35.95, 696.48], 29.57],
    [[-39.22, 704.4, -40.24, 704.78], 27.34],
    [[-41.26, 707.4, -40.76, 708.38], 27.34],
    [[-43.61, 715.52, -44.99, 716.06], 22.42],
    [[-45.9, 718.2, -45.2, 719.6], 22.42],
    [[-48.86, 728.32, -50.08, 728.72], 23.69],
    [[-51.38, 731.88, -50.8, 733.0], 23.69],
    [[-64.81, 766.81, -65.68, 766.47], 22.17],
    [[-67.44, 770.91, -66.6, 771.25], 22.17],
  ]
  for (const [edge, cap] of sides)
    add(edge, (w) => {
      plaster(w, cap, 0xa69d8d)
      eave(w, cap)
      w.ledge(0, 0.1, 11.38, cap - 0.42, 0.06, 0.22, shell)
    })
  const narrow: [Edge, number][] = [
    [[-37.03, 700.59, -37.85, 702.71], 27.6],
    [[-52.45, 737.06, -53.53, 739.68], 29.34],
    [[-56.71, 747.42, -57.74, 749.92], 29.34],
    [[-58.34, 749.69, -59.63, 752.81], 25.65],
    [[-62.81, 760.55, -63.69, 762.68], 25.76],
    [[-87.92, 824.65, -89.47, 828.52], 26.95],
  ]
  for (const [edge, cap] of narrow)
    add(edge, (w) => {
      plaster(w, cap, 0xb7ada0)
      openings(
        w,
        [w.width / 2],
        [12.15, 15.87, 19.59, 23.31, 26.99].filter((y) => y + 2.32 < cap),
        1.42,
        1.9,
      )
      eave(w, cap)
    })
}

function townhouses(add: Add) {
  add([-3.11, 654.53, -11.37, 649.12], (w) => {
    blocks(w, [1.8, 5.01, 8.13], [12.52, 15.78, 19.1, 22.64], 26.1, 0xb5b3aa, 1.83, 1.95)
  })
  const corner: Edge[] = [
    [-11.37, 649.12, -12.38, 649.53],
    [-12.38, 649.53, -13.31, 648.91],
    [-13.31, 648.91, -14.65, 648.61],
    [-14.65, 648.61, -15.98, 648.8],
    [-15.98, 648.8, -16.94, 649.48],
    [-16.94, 649.48, -17.42, 650.37],
  ]
  for (const edge of corner)
    add(edge, (w) => {
      plaster(w, 26.1, 0xb0aba2)
      eave(w, 26.1)
      w.ledge(-0.2, w.width + 0.2, 20.86, 21.13, 0.02, 0.4, shell)
      w.ledge(-0.15, w.width + 0.15, 11.44, 11.8, 0.02, 0.46, shell)
      openings(w, [w.width / 2], [12.52, 15.78, 19.1, 22.64], w.width - 0.33, 1.89)
    })
  add([-17.42, 650.37, -21.07, 659.79], (w) => {
    blocks(w, [1.34, 4.52, 8.05], [12.44, 15.99, 19.54, 23.09], 26.1, 0xc0bcb1, 1.9, 1.93)
    dormers(w, 26.1, [4.52, 8.05])
  })
  for (const edge of [
    [-21.77, 659.52, -23.17, 663.14],
    [-27.47, 674.24, -28.81, 677.7],
  ] as Edge[]) {
    add(edge, (w) => blocks(w, [w.width / 2], [12.36, 15.94, 19.48, 23.04], 26.02, 0xc7c3bb, 1.79, 1.94))
  }
  add([-23.95, 662.84, -28.25, 673.93], (w) => {
    w.face(0, w.width, 7.78, 26, 0.06, 0xbcb9b1, render)
    openings(w, [2.52, 5.96, 9.36], [15.65, 19.31, 22.97], 1.95, 2.1)
    w.window(5.96, 7.99, 2.47, 5.69, 0xb3a38c, shop, 0, 0.98)
    eave(w, 26.02)
    dormers(w, 26.02, [2.66, 6.02, 9.36])
  })
  for (const edge of [
    [-29.83, 678.7, -30.48, 680.39],
    [-32.59, 685.84, -33.25, 687.52],
  ] as Edge[]) {
    add(edge, (w) => {
      plaster(w, 23, 0xbcb7a9)
      openings(w, [w.width / 2], [12.35, 15.91, 19.4], 1.29, 1.96)
      eave(w, 23)
    })
  }
  add([-28.24, 677.92, -32.69, 689.4], (w) => {
    plaster(w, 26.57, 0xac9f87)
    openings(w, [5.96], [12.35, 15.91, 19.4, 23.15], 2.08, 2.18)
    openings(w, [2.16, 9.9], [23.15], 2.04, 2.18)
    eave(w, 26.57)
    dormers(w, 26.57, [2.16, 5.96, 9.9])
  })
  add([-33.14, 689.2, -37.48, 700.41], (w) => {
    plaster(w, 27.61, 0xb9afa1)
    w.quad(
      [0, 27.61, 0.06],
      [w.width, 27.61, 0.06],
      [6.02, 38.3, 0.06],
      [6, 38.3, 0.06],
      0xcfcac0,
      render,
    )
    openings(w, [1.65, 10.06], [12.12, 16.05, 19.92, 23.78], 1.97, 2.19)
    openings(w, [2.97, 8.83], [28.05], 1.38, 1.6)
    w.window(5.96, 33.28, 1.01, 1.32, shell, attic)
    verge(w, 0, 27.61, 6.01, 38.34)
    verge(w, 6.01, 38.34, w.width, 27.61)
  })
  add([-38.47, 702.47, -42.03, 711.67], (w) => {
    plaster(w, 27.61, 0xb2a693)
    w.quad(
      [0, 27.61, 0.06],
      [w.width, 27.61, 0.06],
      [6.75, 34.45, 0.06],
      [3.71, 34.47, 0.06],
      0xc3bbaa,
      render,
    )
    openings(w, [1.01, 8.19], [12.43, 16.06, 19.7, 23.38], 1.43, 2.08)
    openings(w, [4.65, 5.98], [31.25], 0.89, 1.35)
    verge(w, 0, 27.61, 3.71, 34.47)
    verge(w, 3.71, 34.47, 6.75, 34.45)
    verge(w, 6.75, 34.45, w.width, 27.6)
  })
  const bays: Edge[] = [
    [-35.47, 692.72, -36.5, 695.37],
    [-40.24, 704.78, -41.26, 707.4],
    [-45, 716.1, -45.9, 718.2],
    [-50.1, 728.7, -51.4, 731.9],
  ]
  bays.forEach((edge, i) =>
    add(edge, (w) => {
      const cap = [29.57, 27.34, 22.42, 23.69][i]
      plaster(w, cap, 0xb7af9e)
      openings(
        w,
        [w.width / 2],
        [12.24, 15.96, 19.72, 23.56].filter((y) => y + 2.16 < cap),
        w.width * 0.68,
        2.09,
      )
      eave(w, cap)
    }),
  )
  add([-42.02, 711.75, -46.92, 723.61], (w) => {
    plaster(w, 26.05, 0xac9a84)
    openings(w, [2.14, 10.63], [12.44, 15.88, 19.5, 23.06], 1.63, 1.97)
    eave(w, 26.05)
    w.quad([0, 26.05, 0.06], [w.width, 26.05, 0.06], [10.72, 30.75, 0.06], [1.85, 30.75, 0.06], 0xb8ac94)
    w.quad([1.85, 30.75, 0.06], [10.72, 30.75, 0.06], [6.3, 33.82, 0.06], [6.26, 33.82, 0.06], 0xb8ac94)
    verge(w, 0, 26.05, 1.85, 30.75)
    verge(w, 1.85, 30.75, 6.28, 33.84)
    verge(w, 6.28, 33.84, 10.72, 30.75)
    verge(w, 10.72, 30.75, w.width, 26.05)
    openings(w, [2.91, 6.24, 9.43], [27.01], 1.64, 1.5)
    openings(w, [5.58, 6.93], [30.27], 0.78, 1.04)
  })
  add([-46.92, 723.62, -52.45, 737.06], (w) => {
    plaster(w, 28.47, 0xadada7)
    openings(w, [2.69, 12.12], [12.04, 15.99, 19.94, 23.89], 2.29, 2.25)
    eave(w, 28.47)
  })
  add([-54.28, 739.37, -57.46, 747.11], (w) => {
    w.face(0, w.width, 7.85, 29.3, 0.06, 0x525354, render)
    for (const x of [1.32, 4.16, 7.02]) w.ledge(x - 0.064, x + 0.064, 8, 29.09, 0, 0.31, 0x72685d)
    for (const y of [10.22, 13.18, 16.14, 19.1, 22.06, 25.02, 27.98]) {
      w.ledge(0, w.width, y - 0.23, y, 0.03, 0.69, chalk)
      w.face(0, w.width, y, y + 0.07, 0.72, zinc)
    }
    eave(w, 29.34)
  })
  add([-60.18, 752.58, -63.4, 760.3], (w) => {
    plaster(w, 25.76, 0xb79574)
    openings(w, [2.36, 6.39], [12.44, 16.03, 19.28, 22.78], 1.69, 1.95)
    eave(w, 25.76)
    dormers(w, 25.76, [1.65, 6.65])
  })
  add([-63.22, 762.87, -67.98, 774.66], (w) => {
    plaster(w, 26.16, 0xcac1b2)
    w.quad([0, 26.1, 0.06], [w.width, 26.1, 0.06], [6.68, 33.76, 0.06], [6.66, 33.76, 0.06], 0xcac1b2)
    openings(w, [2.18, 10.92], [12.55, 16.04, 19.54, 23.03], 1.96, 2)
    eave(w, 26.1)
    verge(w, 0, 26.1, 6.67, 33.79)
    verge(w, 6.67, 33.79, w.width, 26.19)
    openings(w, [5.25, 6.67, 8.09], [29.75], 0.91, 1.17)
    openings(w, [3.07, 6.58, 9.69], [26.92], 1.31, 1.43)
  })
  add([-65.68, 766.47, -67.44, 770.91], (w) => {
    plaster(w, 22.17, 0xb9aca0)
    openings(w, [2.36], [12.45, 15.84, 19.15], 2.83, 1.93)
    eave(w, 22.17)
  })
}

function south(add: Add) {
  add([-67.98, 774.66, -74.48, 790.74], (w) => {
    plaster(w, 11.51, 0xb9b5b1)
    const axes = [1.93, 6.22, 9.15, 12.68, 15.52]
    blocks(w, axes, [12.14, 15.86, 19.58, 23.3], 26.58, 0xbab9b5, 1.47, 2.09)
    // Projected oriel between the paired windows.
    w.ledge(4.62, 7.73, 15.22, 26.13, 0.1, 1.19, 0xa9a9a5)
    for (const y of [15.86, 19.58, 23.3]) {
      w.window(6.18, y, 2.21, 2.09, chalk, transom, 1.16)
      w.ledge(4.56, 7.79, y - 0.39, y - 0.23, 0.24, 1.54, chalk)
    }
    courses(
      w,
      Array.from({ length: 10 }, (_, i) => ((i + 0.5) * w.width) / 10),
      26.67,
      29.19,
      27.02,
      1.65,
      1.29,
      0xb9b8b2,
      render,
      zinc,
      attic,
    )
    courses(
      w,
      [1.54, 4.36, 7.18, 10, 12.82, 15.64],
      29.19,
      32.2,
      29.58,
      2,
      2.21,
      0x555551,
      slate,
      zinc,
      attic,
    )
    eave(w, 32.2, zinc)
  })
  add([-63.3, 816.15, -79.35, 807.7], (w) => {
    plaster(w, 12.22, 0xc4c3bb)
    blocks(
      w,
      [1.26, 5.39, 10.76, 14.67],
      [12.86, 16.59, 20.32, 24.05, 27.78],
      31.52,
      0xc4c3bb,
      1.88,
      2.07,
    )
  })
  // Curved southwest return of the white house at the cross street.
  for (const edge of [
    [-74.48, 790.74, -74.74, 791.55],
    [-74.74, 791.55, -74.78, 792.39],
    [-74.78, 792.39, -74.58, 793.21],
    [-74.58, 793.21, -74.18, 793.95],
    [-74.18, 793.95, -73.59, 794.55],
    [-73.59, 794.55, -72.85, 794.97],
  ] as Edge[])
    add(edge, (w) => {
      plaster(w, 29.19, 0xbab9b5)
      w.ledge(-0.085, w.width + 0.085, 26.31, 26.56, 0.04, 0.45, chalk)
      w.face(0, w.width, 29.19, 32.2, 0.06, zinc)
      eave(w, 32.2, zinc)
    })
  add([-79.4, 807.7, -82.01, 808.76], (w) => {
    plaster(w, 11.9, 0xa9a499)
    blocks(w, [1.45], [12.54, 16.22, 19.9, 23.58, 27.26], 31.52, 0xa9a499, 1.42, 1.99)
  })
  add([-82.01, 808.76, -88.3, 824.5], (w) => {
    plaster(w, 12.22, 0xc4c3bb)
    blocks(
      w,
      [2.05, 6.33, 10.42, 14.61],
      [12.86, 16.59, 20.32, 24.05, 27.78],
      31.52,
      0xc4c3bb,
      2.05,
      2.07,
    )
    w.ledge(-0.12, w.width + 0.12, 11.83, 12.22, 0.04, 0.57, shell)
  })
  add([-89.47, 828.52, -93.69, 839.09], (w) => {
    plaster(w, 27.05, 0xa9907b)
    openings(w, [1.28, 9.35], [12.18, 16.08, 19.99, 23.91], 1.65, 2.02)
    eave(w, 27.05)
  })
}
