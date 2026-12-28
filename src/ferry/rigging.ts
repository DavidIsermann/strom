import { DynamicDrawUsage, type BufferAttribute } from 'three'
import { Builder, type Vec } from '../riverlife/geometry'
import { ivory, rubber } from '../riverlife/fittings'
import { ferryCycle } from '../riverlife/navigation'
import { navy, scarlet, yellow } from './ship'

/** One small dynamic batch separate from the static ship. The scanner
 * and the pennants move even when the ferry is moored. */
export function rigging() {
  const b = new Builder(1)
  const x = 3.64,
    z = 5.56
  b.box(x, 10.26, z, 2.4, 0.15, 0.24, ivory)
  function cloth(side: number, top: number, colors: number[], length: number) {
    const pole = side === 1 ? -8.7 : -2.7
    const at = (t: number, d: number): Vec => [side * 4.27, top - d * 0.31 - t * 0.19, pole - t * length]
    for (const [i, color] of colors.entries()) {
      for (let j = 0; j < 6; j++) {
        const a = j / 6,
          c = (j + 1) / 6
        b.quad(at(a, i), at(c, i), at(c, i + 1), at(a, i + 1), color)
        b.quad(at(a, i + 1), at(c, i + 1), at(c, i), at(a, i), color)
      }
    }
  }
  cloth(1, 9.06, [rubber, scarlet, yellow], 1.62)
  cloth(1, 7.88, [ivory, navy, ivory], 1.38)
  cloth(-1, 9.06, [navy, ivory, navy], 1.58)
  cloth(-1, 7.87, [ivory, scarlet, ivory], 1.35)
  const geometry = b.finish()
  const position = geometry.getAttribute('position') as BufferAttribute
  position.setUsage(DynamicDrawUsage)
  geometry.boundingSphere!.radius += 1.3
  const rest = position.array.slice()
  function update(seconds: number, power: number) {
    const turn = (seconds * 2 * Math.PI * 134) / ferryCycle
    const c = Math.cos(turn),
      s = Math.sin(turn)
    for (let i = 0; i < position.count; i++) {
      const u = rest[i * 3],
        v = rest[i * 3 + 1],
        w = rest[i * 3 + 2]
      if (w > 0) {
        position.setXYZ(i, x + (u - x) * c + (w - z) * s, v, z - (u - x) * s + (w - z) * c)
      } else {
        const d = (u > 0 ? -8.7 : -2.7) - w
        const wind = seconds * 5.7 - d * 5.2 + u + v * 0.63
        const flap = 0.16 * Math.sin(wind) + 0.055 * Math.cos(1.7 * wind)
        position.setXYZ(
          i,
          u + d * (0.16 + flap),
          v + d * (0.054 * Math.sin(wind * 0.82) + 0.07 * power),
          w + 0.08 * d,
        )
      }
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { geometry, update }
}
