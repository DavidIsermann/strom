import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  ShapeUtils,
  Vector2,
} from 'three'
import roofs from './roofs.json'

/** One shared batch of simplified cadastral solids. Keep measured ridge
 * elevations while extending the feet into either version of the relief. */
export function skyline(ground: (x: number, z: number) => number) {
  const xyz: number[] = [],
    surface: number[] = [],
    indices: number[] = []
  for (const [base, height, eave, ...coords] of roofs) {
    const ring: Vector2[] = []
    let bottom = base * 0.1 - 5
    for (let i = 0; i < coords.length; i += 2) {
      const x = coords[i],
        z = coords[i + 1]
      const y = ground(x, z)
      if (!Number.isFinite(y) || y <= 0) {
        ring.length = 0
        break
      }
      bottom = Math.min(bottom, y - 2)
      ring.push(new Vector2(x, z))
    }
    if (!ring.length) continue
    if (ShapeUtils.isClockWise(ring)) ring.reverse()
    const seed = Math.abs((ring[0].x * 0.319 + ring[0].y * 0.527) % 1)
    const top = (base + height) * 0.1
    const hip =
      ring.length === 4 &&
      height - eave > 15 &&
      ring.every((p, i) => {
        const a = ring[(i + 1) % 4],
          b = ring[(i + 2) % 4]
        return (a.x - p.x) * (b.y - p.y) > (a.y - p.y) * (b.x - p.x)
      })
    if (hip && ring[0].distanceTo(ring[1]) < ring[1].distanceTo(ring[2])) ring.push(ring.shift()!)
    const gutter = hip ? top - Math.min(6, (height - eave) * 0.1) : top
    function vertex(p: Vector2, y: number, u = -1) {
      xyz.push(p.x, y, p.y)
      surface.push(u, (gutter - y) / 3.35, seed)
    }
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length],
        n = xyz.length / 3
      const bays = Math.max(1, Math.round(a.distanceTo(b) / 3.4))
      vertex(a, bottom, 0)
      vertex(a, gutter, 0)
      vertex(b, gutter, bays)
      vertex(b, bottom, bays)
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    const r = xyz.length / 3
    for (const p of ring) vertex(p, gutter)
    if (hip) {
      const a = ring[0].clone().lerp(ring[3], 0.5)
      const b = ring[1].clone().lerp(ring[2], 0.5)
      vertex(a.clone().lerp(b, 0.18), top)
      vertex(b.lerp(a, 0.18), top)
      for (const i of [0, 4, 5, 0, 5, 1, 1, 5, 2, 2, 5, 4, 2, 4, 3, 3, 4, 0]) indices.push(r + i)
    } else {
      for (const [a, b, c] of ShapeUtils.triangulateShape(ring, [])) indices.push(r + c, r + b, r + a)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('bays', new Float32BufferAttribute(surface, 3))
  geometry.setIndex(indices)
  const dusk = { value: false }
  const material = new MeshLambertMaterial({ flatShading: true, alphaToCoverage: true })
  material.name = 'Fernhain · Dächer in der Ferne'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.twilight = dusk
    shader.vertexShader =
      'attribute vec3 bays; varying vec3 facade;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfacade=bays;')
    shader.fragmentShader =
      'uniform bool twilight; varying vec3 facade;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
        float seed=facade.z;
        float range=length(vViewPosition);
        diffuseColor.a=1.-smoothstep(2920.,3600.,range);
        if(diffuseColor.a<.01) discard;
        vec2 uv=facade.xy;
        vec2 aa=min(vec2(.49),.5*fwidth(uv));
        if(uv.x<0.) {
          diffuseColor.rgb=mix(vec3(.12,.128,.145),vec3(.27,.145,.096),seed);
        } else {
          vec3 wall=mix(vec3(.30,.345,.39),vec3(.55,.48,.39),seed);
          vec2 opening=1.-smoothstep(vec2(.27)-aa,vec2(.27)+aa,abs(fract(uv)-.5));
          float resolved=1.-smoothstep(.19,.46,max(aa.x,aa.y));
          float glass=mix(.29,opening.x*opening.y,resolved);
          float lit=step(.73,fract(dot(floor(uv),vec2(.313,.777))+seed*41.));
          diffuseColor.rgb=mix(wall,vec3(.088,.125,.165),glass);
          diffuseColor.rgb*=mix(.65,1.,smoothstep(.0,.32,uv.y));
          if(twilight) totalEmissiveRadiance+=vec3(.56,.27,.112)*glass*mix(.24,lit,resolved);
        }
      `,
        )
        .replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);')
  }
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Fernhain · Westend, Messe und Havelhöhen'
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = 989
  mesh.visible = indices.length > 0
  return {
    mesh,
    dusk,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
