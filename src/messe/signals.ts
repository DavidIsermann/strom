import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Mesh,
} from 'three'
import { threshold } from './approach'

// Separate the sub-pixel light sources from the opaque cladding. One small,
// depth-tested point batch keeps the lenses stable without a bloom pass.
export function signals(arena: Mesh, jet: Mesh, ground: (x: number, z: number) => number) {
  const positions: number[] = []
  const kinds: number[] = []
  const add = (kind: number, x: number, y: number, z: number) => {
    positions.push(x, y, z)
    kinds.push(kind)
  }
  // Red obstruction lights on the sliding roof's outer drive housings.
  for (const x of [-62.2, 62.2]) {
    for (const z of [-62.5, 62.5]) {
      const p = new Vector3(x, 53.91, z).applyMatrix4(arena.matrix)
      add(0, p.x, p.y, p.z)
    }
  }
  const roofCount = kinds.length
  // Only the outer stretch of the approach lights can clear the terrain
  // towards the airport bridge. Leave the threshold behind the ridge.
  for (let d = 600; d <= 900; d += 30) {
    const x = threshold.x + d * threshold.dx
    const z = threshold.z + d * threshold.dz
    add(1, x, ground(x, z) + 1.2, z)
  }
  const fixed = kinds.length
  // Aircraft-local coordinates. Forward is -Z, starboard is +X.
  for (const s of [-1, 1]) {
    add(2, s * 17.68, 0.79, 5.72)
    add(3, s * 3.36, -1.18, -3.32)
  }
  add(4, 0, 1.17, 18.7)
  add(5, 0, -2.04, -2.2)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('kind', new Float32BufferAttribute(kinds, 1))
  const pulse = { value: 0 }
  const material = new ShaderMaterial({
    uniforms: {
      airframe: { value: jet.matrixWorld },
      axis: { value: new Vector2(threshold.dx, threshold.dz) },
      pulse,
    },
    vertexShader: /* glsl */ `
      attribute float kind;
      uniform mat4 airframe;
      uniform vec2 axis;
      uniform float pulse;
      varying vec3 tint;
      void main() {
        vec4 world = vec4(position,1.);
        if (kind >= 2.) world = airframe * world;
        vec3 eye = cameraPosition - world.xyz;
        float d = max(.01,length(eye));
        vec3 local = (eye / d) * mat3(airframe);
        float forward = -local.z;
        if (kind == 0.) {
          tint = vec3(.98,.006,.003) * (1.-smoothstep(450.,1420.,d));
        } else if (kind == 1.) {
          float headOn = smoothstep(.7,.98,dot(eye.xz / d,axis));
          tint = vec3(1.,.86,.69)*headOn*(1.-smoothstep(1900.,3020.,d));
        } else if (kind == 2.) {
          tint = position.x < 0. ? vec3(1.7,.008,.002) : vec3(.006,1.25,.25);
          tint *= smoothstep(-.47,-.22,forward)*smoothstep(-.1,.07,sign(position.x)*local.x);
        } else if (kind == 3.) {
          tint = vec3(3.1,3.,2.8)*smoothstep(.38,.99,forward);
        } else if (kind == 4.) {
          tint = vec3(.97,.98,1.)*(1.-smoothstep(-.6,-.27,forward));
        } else {
          tint = vec3(1.25,.015,.006)*pulse;
        }
        tint *= 1.-smoothstep(1250.,3090.,d);
        gl_PointSize = clamp((kind == 3. ? 3200. : 1950.)/d,5.,14.);
        vec4 v = viewMatrix*world;
        v.xyz *= max(.01,1.-.24/d);
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord-.5)*2.;
        float halo = max(0.,1.-r);
        gl_FragColor = vec4(tint*(1.-smoothstep(.04,.36,r)+.24*halo*halo*halo),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const points = new Points(geometry, material)
  points.name = 'Stockum · Dach- und Anfluglichter'
  // The moving points use a different local frame from the fixed lights.
  // Trim the range from either end. Cull the approach from behind, with
  // headroom for the camera offset and the fade at the edge of the beam.
  points.frustumCulled = false
  points.visible = false
  function update(x: number, z: number, time: number) {
    const roof = (x - arena.position.x) ** 2 + (z - arena.position.z) ** 2 < 1580 ** 2
    const dx = x - threshold.x,
      dz = z - threshold.z
    const along = dx * threshold.dx + dz * threshold.dz
    const runway =
      dx * dx + dz * dz < 3940 ** 2 &&
      along > 580 + 0.9 * Math.abs(dx * threshold.dz - dz * threshold.dx)
    points.visible = roof || runway || jet.visible
    if (!points.visible) return
    const start = roof ? 0 : runway ? roofCount : fixed
    const end = jet.visible ? kinds.length : runway ? fixed : roofCount
    geometry.setDrawRange(start, end - start)
    if (jet.visible) {
      const wave = 0.5 + 0.5 * Math.cos(time * 5.2)
      pulse.value = 0.06 + 0.55 * wave ** 6
    }
  }
  function dispose() {
    geometry.dispose()
    material.dispose()
  }
  return { points, update, dispose }
}
