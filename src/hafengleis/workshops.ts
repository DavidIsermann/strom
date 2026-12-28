import { type Frame, type Harbour, white } from './geometry'
import { Skin } from './surfaces'

const rubber = 0x232829,
  iron = 0x41494b,
  zinc = 0x909a9a,
  stone = 0x979184,
  cream = 0xdedacc,
  yellow = 0xedb449

function protector(f: Frame, x: number, z: number) {
  const y = f.floor(x, z)
  f.post(x, z, y - 0.14, y + 1.07, 0.103, yellow)
  f.post(x, z, y + 0.55, y + 0.73, 0.106, rubber)
  f.post(x, z, y + 0.91, y + 1.08, 0.106, rubber)
  f.box(x, y + 1.09, z, 0.17, 0.029, 0.17, 0xe9b341)
}

function workLight(site: Harbour, f: Frame, x: number, y: number, z: number) {
  f.box(x, y + 0.12, z, 0.77, 0.17, 0.43, iron)
  f.box(x, y, z, 0.67, 0.085, 0.33, 0xf0ebd9)
  const [u, h, v] = f.point(x, y - 0.075, z)
  site.lamps.push({ x: u, y: h, z: v })
}

// At right angles to the through road. A self-contained, clad extension so
// that the back and the sides remain closed without the optional LoD2 sheds.
function dock(site: Harbour, s: number, r: number, length: number, colour: number) {
  const f = site.at(s, r, Math.PI / 2)
  const z = length - 0.85
  f.box(0, 0.27, z * 0.5, 11.23, 1.88, z, stone, Skin.Concrete)
  f.box(0, 3.39, z * 0.5, 11.16, 4.42, z, colour, Skin.Ribbed)
  f.box(0, 5.67, z * 0.5 + 0.73, 11.75, 0.215, z + 1.38, iron)
  f.box(0, 5.68, z + 1.44, 11.8, 0.29, 0.12, 0x855140)
  f.box(0, 1.21, z + 0.12, 11.3, 0.14, 0.4, iron)
  for (const x of [-2.27, 2.27]) {
    f.box(x, 2.94, z + 0.216, 3.73, 3.69, 0.55, rubber)
    f.wall(x - 1.42, z + 0.506, x + 1.42, z + 0.506, 1.26, 4.36, 0xe2e1da, Skin.Roller, 0.51)
    f.box(x, 4.45, z + 0.68, 3.64, 0.52, 0.33, rubber)
    f.box(x, 1.18, z + 0.39, 2.28, 0.19, 0.57, 0x556161)
    f.b.level = 1
    workLight(site, f, x, 5.22, z + 0.28)
    for (const k of [-1, 1]) {
      const u = x + k * 1.595
      f.box(u, 2.79, z + 0.67, 0.405, 3.23, 0.31, 0x292f33)
      f.box(u, 2.54, z + 0.84, 0.076, 1.87, 0.014, 0xdedbc8)
      f.box(x + k * 1.38, 0.99, z + 0.62, 0.31, 0.51, 0.34, rubber)
      f.box(x + k * 1.28, 0.64, z + 0.1, 0.44, 0.71, 0.22, iron)
    }
    f.b.level = 2
    f.box(x, 0.83, z + 0.17, 1.92, 0.17, 0.22, rubber)
    f.box(x, 0.69, z + 0.18, 1.02, 0.08, 0.23, zinc)
    f.box(x + 0.96, 4.56, z + 0.86, 0.81, 0.21, 0.03, 0xe9e5d7, Skin.Warning)
    f.box(x - 1.72, 4.99, z + 0.13, 0.23, 0.49, 0.21, iron)
    f.box(x - 1.72, 5.08, z + 0.26, 0.138, 0.138, 0.052, 0xb53322)
    f.box(x - 1.72, 4.88, z + 0.26, 0.138, 0.138, 0.052, 0x264031)
    f.b.level = 0
  }
  f.b.level = 1
  for (const x of [-5.26, 5.26]) {
    f.post(x, z + 0.2, -0.18, 5.62, 0.103, zinc)
    f.box(x, 0.46, z + 0.21, 0.34, 1.6, 0.38, iron)
    f.box(x, 1.41, z + 0.2, 0.44, 0.59, 0.22, yellow, Skin.Warning)
    protector(f, x, z + 1.19)
  }
  // Galvanised service steps and the return of the handrail.
  f.b.level = 2
  for (let i = 0; i < 7; i++)
    f.box(5.96, 0.14 + 0.175 * i, z + 0.66 - 0.29 * i, 1.18, 0.087, 0.295, zinc)
  f.box(6.11, 1.24, z - 1.42, 1.08, 0.1, 0.84, zinc)
  f.box(6.51, 2.24, z - 1.42, 0.07, 0.076, 0.9, yellow)
  f.post(6.51, z - 1.8, -0.23, 2.25, 0.038, yellow)
  for (const x of [5.43, 6.51]) {
    for (let i = 0; i < 3; i++) f.post(x, z + 0.62 - i * 0.87, -0.25, 1.14 + i * 0.52, 0.034, yellow)
    for (const h of [0.02, 0.62, 1.12]) {
      const a = z + 0.67,
        b = z - 1.21
      const c = h === 0.02 ? iron : yellow
      f.face([x, h, a], [x, h + 1.11, b], [x, h + 1.18, b], [x, h + 0.07, a], c)
      f.face([x, h + 0.07, a], [x, h + 1.18, b], [x, h + 1.11, b], [x, h, a], c)
    }
  }
  f.wall(5.595, z - 0.59, 5.595, z - 1.61, 1.28, 3.5, 0x39464d)
  f.box(5.65, 2.35, z - 1.37, 0.077, 0.077, 0.29, zinc)
}

// A narrow workshop with a roller shutter and a separate pedestrian door.
// +Z faces the forecourt. The datum is the back edge at the surveyed wall.
function service(site: Harbour, s: number, r: number, angle: number, paint: number) {
  const f = site.at(s, r, angle)
  f.box(0, 0.15, 1.38, 8.48, 1.43, 2.81, stone, Skin.Concrete)
  f.box(0, 2.81, 1.38, 8.41, 4.22, 2.76, paint, Skin.Ribbed)
  f.box(0, 5, 1.79, 8.98, 0.22, 4, iron)
  f.box(0, 4.95, 3.79, 9, 0.27, 0.12, 0x915038)
  f.box(-0.98, 1.95, 2.85, 4.47, 4.65, 0.21, iron)
  f.wall(-2.95, 2.97, 0.99, 2.97, -0.21, 4.03, white, Skin.Roller, 0.48)
  f.box(2.74, 1.08, 2.84, 1.32, 2.74, 0.22, iron)
  f.box(2.74, 1.08, 2.968, 1.09, 2.52, 0.052, 0x536973)
  f.b.level = 1
  f.box(2.74, 1.77, 3, 0.77, 0.63, 0.03, 0x283b47)
  f.box(2.46, 1.24, 3.03, 0.22, 0.07, 0.058, 0xd5d3c7)
  f.box(1.63, 1.48, 2.92, 0.36, 0.55, 0.31, 0xd1cdc1)
  workLight(site, f, -1, 4.52, 3.12)
  for (const x of [-3.32, 1.32]) {
    protector(f, x, 3.49)
    f.box(x, 1.31, 2.972, 0.22, 1.22, 0.065, white, Skin.Warning)
  }
  f.b.level = 2
  f.post(3.92, 2.88, -0.25, 4.96, 0.083, zinc)
  f.box(1.63, 1.55, 3.09, 0.21, 0.11, 0.07, rubber)
  f.box(1.63, 1.38, 3.09, 0.11, 0.11, 0.099, 0xb22f25)
  f.box(-0.98, 4.13, 3, 4.44, 0.28, 0.31, 0x849191)
}

// Open roll-off skip, with inner liner, lifting eye, hinge ribs and rollers.
function skip(f: Frame, paint: number) {
  f.box(0, 0.295, 0, 6.25, 0.25, 2.31, iron)
  for (const s of [-1, 1]) {
    f.box(0, 1.01, s * 1.13, 6.19, 1.39, 0.14, paint)
    f.wall(s * 3, 1.047 * s, -s * 3, 1.047 * s, 0.42, 1.71, 0x694839, Skin.Solid, 0.29)
    f.box(3.027 * s, 1.02, 0, 0.146, 1.38, 2.24, paint)
    f.box(0, 1.74, s * 1.147, 6.31, 0.119, 0.182, paint)
    f.box(3.09 * s, 1.74, 0, 0.15, 0.13, 2.42, paint)
    f.b.level = 1
    f.box(-2.83, f.floor(-2.83, s * 0.89) + 0.14, s * 0.89, 0.41, 0.38, 0.32, rubber)
    const foot = f.floor(2.42, s * 0.89)
    f.box(2.42, foot / 2 + 0.18, s * 0.89, 0.45, 0.43 - foot, 0.15, iron)
    for (let i = -3; i <= 3; i++) f.box(i, 1, s * 1.224, 0.1, 1.48, 0.133, paint)
    f.box(2.73, 1.37, s * 1.212, 0.38, 0.41, 0.043, white, Skin.Warning)
    f.box(3.17, 0.92, s * 0.34, 0.16, 1.38, 0.122, iron)
    f.b.level = 0
  }
  f.box(3.24, 1.48, 0, 0.12, 0.12, 0.81, iron)
}

// Outdoor switchgear sits on a cast plinth. Short crash posts at the
// exposed corners are independent of the building and the perimeter fence.
function cabinet(f: Frame) {
  f.b.level = 1
  f.box(0, 0.01, 0, 2.38, 0.54, 1.05, stone, Skin.Concrete)
  f.box(0, 1.05, 0, 1.89, 1.61, 0.78, 0x737e79)
  f.box(0, 1.89, 0, 2, 0.09, 0.9, iron)
  for (const s of [-1, 1]) {
    protector(f, 1.18 * s, 0.65)
    f.box(0.46 * s, 1.08, 0.41, 0.87, 1.46, 0.045, 0x949e96)
    f.b.level = 2
    f.wall(0.46 * s - 0.35, 0.441, 0.46 * s + 0.35, 0.441, 0.47, 0.74, 0x9ca5a0, Skin.Grille)
    f.box(s * 0.11, 1.03, 0.453, 0.06, 0.23, 0.05, rubber)
    f.box(s * 0.48, 1.58, 0.453, 0.176, 0.09, 0.04, cream)
    f.b.level = 1
  }
}

function reporting(site: Harbour, s: number, r: number) {
  const f = site.at(s, r, Math.PI / 2)
  for (const k of [-0.65, 0.65]) f.post(k, 0, -0.25, 2.93, 0.047, zinc)
  f.box(0, 2.21, 0, 1.84, 1.52, 0.13, iron)
  f.wall(-0.89, 0.072, 0.89, 0.072, 1.49, 2.93, white, Skin.Freight)
  f.b.level = 1
  for (const k of [-0.75, 0.75]) protector(f, k, 0.36)
}

export function workshops(site: Harbour) {
  dock(site, 15027.84, -19.05, 4.02, 0x68787e)
  dock(site, 15117.1, -17.18, 3.78, 0x777e81)
  service(site, 15141.23, 16.9, Math.PI / 2, 0xa9aea8)
  service(site, 15297.04, 15.77, Math.PI / 2, 0x877668)
  service(site, 15856.82, -25.72, Math.PI / 2, 0x808a8b)
  service(site, 17245.32, -32.4, Math.PI / 2 + 0.059, 0x6a7c7b)
  service(site, 17374, -17.4, 0.06, 0x855643)
  service(site, 17411, -15.08, 0.065, 0x718082)
  for (const [s, r, a, c] of [
    [14399, -11, 0.14, 0x405e60],
    [14406, -10.3, 0.07, 0x916141],
    [15514, -13, 1.29, 0x356456],
    [15518, -13, 1.29, 0x87523b],
    [15564, -13, 0.06, 0x3e6172],
    [15571, -12.4, 0.11, 0x985938],
    [15879, -12, 0.01, 0x3b645a],
    [16044, -11.6, 0.22, 0x3a5870],
    [17036, 11, 0, 0x616d66],
    [17291, -17.9, 0.08, 0x38596e],
  ])
    skip(site.at(s, r, a), c)
  cabinet(site.at(15033.5, -8.56))
  cabinet(site.at(15191, -9.6))
  cabinet(site.at(15719, -3.99))
  cabinet(site.at(17305, -20.3, 0.06))
  reporting(site, 13810, -5.27)
  reporting(site, 15294, -5.07)
  reporting(site, 16312, -5.27)
  reporting(site, 17241, -11.86)
}
