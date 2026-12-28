import {
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
} from 'three'
import { canopyAtlas } from '../fernhain/atlas'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import survey from './banks.csv?raw'
import { foliage, horizon, near, overlap, range } from './material'

type Ground = (x: number, z: number) => number
const stride = 6
const step = 48
const reserve = step + 20 // one update plus the camera offset

/** DOM1/DGM1, DOP and LoD2, Land NRW. © OpenStreetMap contributors,
 * ODbL. See tools/uferferne for the measured and modelled heights. */
function banks(ground: Ground) {
  const packed = new Int16Array(Math.ceil(survey.length / 10) * stride)
  let i = 0
  for (const line of survey.trim().split('\n')) {
    const [east, south, row] = line.split(',')
    for (const code of row.split(' ')) {
      // Four bytes of local metres and a profile digit per group.
      const metres = parseInt(code.slice(0, 8), 16)
      const x = Number(east) + (metres >>> 24)
      const z = Number(south) + ((metres >>> 16) & 255)
      const y = ground(x, z)
      if (!Number.isFinite(y) || y < 0.5) continue
      packed[i++] = x
      packed[i++] = Math.round(10 * y)
      packed[i++] = z
      packed[i++] = (metres >>> 8) & 255
      packed[i++] = metres & 255
      packed[i++] = parseInt(code[8], 16)
    }
  }
  return packed.subarray(0, i)
}

export function createUferferne(course: Circuit, ground: Ground): Stage {
  const sites = banks(ground)
  const buffer = new InstancedInterleavedBuffer(new Int16Array(sites.length), stride)
  buffer.setUsage(DynamicDrawUsage)
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('site', new InterleavedBufferAttribute(buffer, 3, 0))
  geometry.setAttribute('shape', new InterleavedBufferAttribute(buffer, 3, 3))
  const atlas = canopyAtlas()
  const material = foliage(atlas)
  const root = new Mesh(geometry, material)
  root.name = 'Uferferne · Rheinauen und Pappelreihen'
  root.matrixAutoUpdate = false
  root.frustumCulled = false
  root.renderOrder = 990
  let lastX = Infinity,
    lastZ = Infinity
  let disposed = false

  function update(x: number, z: number) {
    if (disposed || (x - lastX) ** 2 + (z - lastZ) ** 2 < step ** 2) return
    lastX = x
    lastZ = z
    // Only submit the annulus. Stable order, no per-frame sort or allocation.
    let count = 0
    for (let i = 0; i < sites.length; i += stride) {
      const d2 = (sites[i] - x) ** 2 + (sites[i + 2] - z) ** 2
      const profile = sites[i + 5]
      const start = profile & 4 ? overlap : near
      const end = profile & 8 ? horizon : range
      if (d2 < (start - reserve) ** 2 || d2 > (end + reserve) ** 2) continue
      for (let j = 0; j < stride; j++) buffer.array[count++] = sites[i + j]
    }
    geometry.instanceCount = count / stride
    root.visible = count > 0
    buffer.clearUpdateRanges()
    if (count) buffer.addUpdateRange(0, count)
    buffer.needsUpdate = true
  }

  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      geometry.dispose()
      material.dispose()
      atlas.dispose()
    },
  }
}
