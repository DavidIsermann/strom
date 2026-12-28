import { roadster } from './roadster'
import { iron, zinc } from '../am-strom/street'
import { anchor } from '../quayside/profile'
import { revetment } from './bridge'
import { moorings } from './steigers'
import { basalt, type Site } from './site'

/** Pale surrounds of the service doors between the existing masonry piers. */
function doors(b: Site, m: number) {
  const { wall } = anchor(b.route.at(-m))
  const f = b.pavement(m, wall + 0.076)
  f.box(0, 1.176, 0, 2.32, 2.36, 0.154, iron)
  for (const s of [-1, 1]) {
    f.box(s * 1.17, 1.214, 0.062, 0.19, 2.54, 0.287, 0xbfb5a4)
    f.box(s * 0.532, 1.124, 0.083, 1.041, 2.206, 0.047, 0x445556)
    b.level = 1
    for (const h of [0.31, 1.24, 2.043]) f.box(s * 0.53, h, 0.127, 1.041, 0.056, 0.059, 0x2d3b3e)
    for (let j = 0; j < 7; j++) f.box(s * (0.154 + j * 0.132), 1.136, 0.119, 0.021, 2.14, 0.017, iron)
    f.box(s * 0.099, 1.079, 0.191, 0.047, 0.245, 0.054, zinc)
    b.level = 0
  }
  f.box(0, 2.39, 0.074, 2.67, 0.224, 0.341, 0xd1c9b9)
  f.box(0, 0.069, 0.17, 2.25, 0.148, 0.465, basalt)
  b.contact(f, 3.8, 1.32)
}

export function schlossufer(b: Site) {
  revetment(b)
  moorings(b, 351)
  moorings(b, 201)
  b.walk(330, 260, 5.25)
  b.walk(239, 134, 6.17, true, false)
  b.walk(297, 257, -4.46)
  b.walk(144, 204, -4.69)
  b.seat(b.pavement(309, 9.44), true)
  b.seat(b.pavement(246, -4.88), true)
  b.seat(b.pavement(178, 9.56), true)
  for (const m of [274, 266, 222, 214]) doors(b, m)
  roadster(b, b.pavement(250, -5.24, 0.27), 0x2c7274)
  roadster(b, b.pavement(212, -5.65, 2.98), 0x883b32)
}
