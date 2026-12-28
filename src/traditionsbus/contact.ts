import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three'
import { axles, bus, nose, tail } from './dimensions'

/** Unlit contact patches and, in the same buffer, a closed hull for the sun.
 * The hull stays inside the visible sheet, so the paint does not shade itself. */
export function contactShadow() {
  const position: number[] = [],
    colour: number[] = [],
    index: number[] = []
  function patch(x: number, z: number, length: number, width: number, alpha: number) {
    const start = position.length / 3
    for (const scale of [0.7, 1]) {
      const row = position.length / 3
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        const arc = (c: number) => Math.sign(c) * Math.abs(c) ** 0.4
        position.push(x + scale * width * arc(Math.cos(a)), 0.016, z + scale * length * arc(Math.sin(a)))
        colour.push(0.006, 0.008, 0.011, scale === 1 ? 0 : alpha)
        if (row === start) {
          if (i > 1) index.push(start, start + i, start + i - 1)
        } else {
          const u = row + i,
            v = row + ((i + 1) % 16)
          index.push(u - 16, v, u, v, u - 16, v - 16)
        }
      }
    }
  }
  const middle = (nose + tail) / 2
  patch(0, middle, bus.length / 2 + 0.3, 1.5, 0.62)
  axles.forEach((z, i) => {
    for (const s of [-1, 1])
      patch((s * (i ? bus.rearTrack : bus.frontTrack)) / 2, z, 0.36, i ? 0.3 : 0.2, 0.72)
  })
  const visible = index.length

  const start = position.length / 3
  const sections: [z: number, low: number, high: number][] = [
    [nose + 0.2, 0.45, 2.3],
    [nose + 0.62, 0.42, 3.82],
    [tail - 0.42, 0.42, 3.82],
    [tail - 0.2, 0.46, 3.6],
  ]
  for (const [z, low, high] of sections)
    for (const [x, y] of [
      [-1.13, low],
      [1.13, low],
      [1.13, high - 0.75],
      [1.02, high],
      [-1.02, high],
      [-1.13, high - 0.75],
    ]) {
      position.push(x, y, z)
      colour.push(0, 0, 0, 0)
    }
  for (let k = 1; k < sections.length; k++)
    for (let i = 0; i < 6; i++) {
      const a = start + (k - 1) * 6 + i,
        b = start + (k - 1) * 6 + ((i + 1) % 6)
      index.push(a, b, b + 6, a, b + 6, a + 6)
    }
  const end = start + 18
  for (let i = 1; i < 5; i++) {
    index.push(start, start + i + 1, start + i)
    index.push(end, end + i, end + i + 1)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colour, 4))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  geometry.setDrawRange(0, visible)
  geometry.userData.visibleCount = visible
  const material = new MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Traditionsbus · Kontaktschatten'
  mesh.castShadow = true
  mesh.onBeforeShadow = () => geometry.setDrawRange(visible, index.length - visible)
  mesh.onAfterShadow = () => geometry.setDrawRange(0, visible)
  return mesh
}
