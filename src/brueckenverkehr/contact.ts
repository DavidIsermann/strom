import {
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
} from 'three'

// One unlit, depth-tested contact draw for both fleets. Vertex alpha retains the
// markings and warm pools of light underneath, with no second texture.
export function contactShadow(capacity: number) {
  const vertices: number[] = [],
    colours: number[] = [],
    indices: number[] = []
  function patch(x: number, z: number, length: number, width: number, alpha: number) {
    const start = vertices.length / 3
    for (const scale of [0.58, 1]) {
      const ring = vertices.length / 3
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        const arc = (v: number) => Math.sign(v) * Math.sqrt(Math.abs(v))
        vertices.push(x + scale * length * arc(Math.cos(a)), 0.016, z + scale * width * arc(Math.sin(a)))
        colours.push(0.006, 0.008, 0.011, scale === 1 ? 0 : alpha)
        if (ring === start) {
          if (i > 1) indices.push(start, start + i, start + i - 1)
        } else {
          const u = ring + i,
            v = ring + ((i + 1) % 12)
          indices.push(u - 12, v, u, v, u - 12, v - 12)
        }
      }
    }
  }
  patch(0, 0, 2.24, 1.128, 0.67)
  for (const x of [-1.36, 1.36]) for (const z of [-0.84, 0.84]) patch(x, z, 0.379, 0.251, 0.75)
  // The same wheelbase transforms also place a small closed hull for the
  // existing sun pass. It stays inside the visible body. Only its 36 faces
  // enter the shadow map, without another fleet or custom depth material.
  const contactCount = indices.length
  const start = vertices.length / 3
  for (const [x, h, w] of [
    [-1.96, 0.79, 0.72],
    [-1.16, 1.386, 0.636],
    [0.346, 1.386, 0.636],
    [1.16, 0.815, 0.737],
    [1.955, 0.618, 0.692],
  ]) {
    const base = vertices.length / 3
    vertices.push(x, h, -w, x, h, w, x, 0.197, 0.78, x, 0.197, -0.78)
    for (let i = 0; i < 4; i++) {
      colours.push(0, 0, 0, 0)
      if (base === start) continue
      const a = base + i,
        b = base + ((i + 1) % 4)
      indices.push(a - 4, b - 4, b, a - 4, b, a)
    }
  }
  const end = vertices.length / 3 - 4
  indices.push(
    start,
    start + 2,
    start + 1,
    start,
    start + 3,
    start + 2,
    end,
    end + 1,
    end + 2,
    end,
    end + 2,
    end + 3,
  )
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4))
  geometry.setIndex(indices)
  const material = new MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const mesh = new InstancedMesh(geometry, material, capacity)
  mesh.name = 'Verkehr · Kontaktschatten'
  geometry.setDrawRange(0, contactCount)
  mesh.onBeforeShadow = () => geometry.setDrawRange(contactCount, indices.length - contactCount)
  mesh.onAfterShadow = () => geometry.setDrawRange(0, contactCount)
  mesh.castShadow = true
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.count = 0
  mesh.visible = false
  // Both bridge stages dispose instanced meshes. The deck material is
  // stage-owned, but only this mesh owns the contact material.
  mesh.addEventListener('dispose', () => material.dispose())
  return mesh
}
