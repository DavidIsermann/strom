import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  Points,
  ShaderMaterial,
  type Vector3,
  Vector4,
} from 'three'

export type Glint =
  { p: Vector3; kind: 'lamp' | 'tip' | 'twin' } | { p: Vector3; kind: 'pin'; nx: number; nz: number }
export type Strand = [a: Vector3, b: Vector3, cable?: boolean]

// A small projected footprint keeps the lamps legible after the street furniture
// leaves its LOD. Attenuate the source, never add the colour of the fog itself.
export function glints(points: Glint[]) {
  const code = { lamp: 0, pin: 1, tip: 2, twin: 3 }
  const geo = new BufferGeometry()
  geo.setAttribute(
    'position',
    new Float32BufferAttribute(
      points.flatMap(({ p }) => p.toArray()),
      3,
    ),
  )
  geo.setAttribute(
    'kind',
    new Float32BufferAttribute(
      points.map(({ kind }) => code[kind]),
      1,
    ),
  )
  geo.setAttribute(
    'face',
    new Float32BufferAttribute(
      points.flatMap((p) => (p.kind === 'pin' ? [p.nx, p.nz] : [0, 0])),
      2,
    ),
  )
  const height = { value: 500 }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { height },
    vertexShader: /* glsl */ `
      attribute float kind;
      attribute vec2 face;
      uniform float height;
      varying vec3 light;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        float d = max(length(mv.xyz), 1.);
        float px = .5 * height * projectionMatrix[1][1] / max(1.,-mv.z);
        bool lamp = kind < .5;
        bool tip = kind > 1.5;
        // Move the optical centre to the near skin of the lens.
        mv.xyz *= 1. - (lamp ? .45 : .16) / d;
        gl_Position = projectionMatrix * mv;
        float radius = lamp ? 1.02 : (tip ? .72 : .38);
        float floorPx = max(6., height * .008);
        gl_PointSize = min(54., floorPx + px * radius);
        vec3 rgb = lamp ? vec3(1.24,.588,.155) : (tip ? vec3(2.35,.052,.016) : vec3(2.8,.898,.109));
        // Two separate red lenses share the intensity of one beacon.
        if (kind > 2.5) rgb *= .5;
        // A far pin must not peek around the edge of a subpixel shaft.
        float facing = dot(face, (cameraPosition.xz - position.xz) / d);
        if (!lamp && !tip) rgb *= smoothstep(-.07, .25, facing);
        float close = lamp ? mix(.13,1.,smoothstep(8.,145.,d)) : 1.;
        light = rgb * close * exp(-.00000065 * d * d) / (1. + d * .00125);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 light;
      void main() {
        vec2 uv = gl_PointCoord * 2. - 1.;
        float r2 = dot(uv, uv);
        gl_FragColor = vec4(light * (exp2(-26. * r2) + .092 * exp2(-5.6 * r2)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const batch = new Points(geo, material)
  batch.renderOrder = 1
  batch.name = 'Brückenlichter'
  const viewport = new Vector4()
  batch.onBeforeRender = (renderer) => {
    height.value = renderer.getCurrentViewport(viewport).w
  }
  return batch
}

// At a distance the full street-furniture mesh is culled. Keep fine, faint
// supports under the lamps with a single pass for all three urban bridges.
export function suspensionLines(strands: Strand[]) {
  const geo = new BufferGeometry()
  geo.setAttribute(
    'position',
    new Float32BufferAttribute(
      strands.flatMap(([a, b]) => [...a.toArray(), ...b.toArray()]),
      3,
    ),
  )
  geo.setAttribute(
    'strength',
    new Float32BufferAttribute(
      strands.flatMap(([, , cable]) => (cable ? [0.12, 0.12] : [0.34, 0.27])),
      1,
    ),
  )
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float strength;
      varying float opacity;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv;
        float d = length(mv.xyz);
        opacity = strength * smoothstep(135.,245.,d) * exp(-.000001 * d * d);
      }`,
    fragmentShader: /* glsl */ `
      varying float opacity;
      void main() {
        gl_FragColor = vec4(.024,.022,.028,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const batch = new LineSegments(geo, material)
  batch.name = 'Lichtmasten und Tragseile'
  return batch
}
