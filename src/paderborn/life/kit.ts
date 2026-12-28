import { Group, Mesh, MeshStandardMaterial, type Material } from 'three'
import { azimuth, Batch, type P } from '../../messe/geometry'

/** Finish ids of the shared material. */
export const kind = {
  matt: 0,
  lens: 1,
  go: 2,
  stop: 3,
  stone: 4,
  brick: 5,
  slabs: 6,
  lawn: 7,
  leaf: 8,
} as const

/** One object with its own axes: `u` to the right, `v` to the rear, heights above its foot.
 * A yaw turns the front (-v) as for the people of the promenade. */
export class Part {
  private readonly place: (u: number, y: number, v: number) => P
  constructor(
    readonly batch: Batch,
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly yaw: number,
  ) {
    this.place = azimuth(yaw, x, z)
  }
  point(u: number, h: number, v: number): P {
    return this.place(u, this.y + h, v)
  }
  /** Bottom centre, width, height and depth. */
  box(
    u: number,
    h: number,
    v: number,
    w: number,
    high: number,
    d: number,
    color: number,
    id = 0,
    turn = 0,
  ) {
    const [x, y, z] = this.point(u, h, v)
    this.batch.box(x, z, w, d, y, y + high, color, id, this.yaw + turn)
  }
  beam(a: P, b: P, width: number, color: number, id = 0) {
    this.batch.beam(this.point(...a), this.point(...b), width, color, id)
  }
  face(a: P, b: P, c: P, d: P | null, color: number, id = 0) {
    this.batch.face(
      this.point(...a),
      this.point(...b),
      this.point(...c),
      d && this.point(...d),
      color,
      id,
    )
  }
  /** Turned part around a vertical axis. Radii from bottom to top, closed above. */
  round(u: number, v: number, rings: [h: number, r: number][], color: number, n = 8, id = 0) {
    const rim = ([h, r]: [number, number], i: number): P => {
      const a = (i * 2 * Math.PI) / n
      return [u + r * Math.cos(a), h, v + r * Math.sin(a)]
    }
    for (let k = 1; k < rings.length; k++)
      for (let i = 0; i < n; i++) {
        const a = rim(rings[k - 1], i),
          b = rim(rings[k - 1], i + 1),
          c = rim(rings[k], i + 1),
          d = rim(rings[k], i)
        if (rings[k][1] < 0.002) this.face(b, a, d, null, color, id)
        else if (rings[k - 1][1] < 0.002) this.face(a, d, c, null, color, id)
        else this.face(b, a, d, c, color, id)
      }
    const top = rings.at(-1)!
    if (top[1] < 0.002) return
    for (let i = 1; i < n - 1; i++) this.face(rim(top, i + 1), rim(top, i), rim(top, 0), null, color, id)
  }
  detail<T>(level: 0 | 1 | 2, build: () => T) {
    const old = this.batch.level
    this.batch.level = Math.max(old, level) as 0 | 1 | 2
    const result = build()
    this.batch.level = old
    return result
  }
}

/** Courses of limestone or brick with recessed joints, slabs, lawn and clipped hedges.
 * Everything fine fades out before it shimmers. */
const masonry = /* glsl */ `
  if (fitting > 6.5) {
    // Leaves or blades in three sizes, light and dark tufts between them.
    bool leaf = fitting > 7.5;
    float blur = max(fwidth(spot.x) + fwidth(spot.z), fwidth(spot.y));
    vec3 at = leaf ? spot * vec3(1., 1.3, 1.) : spot * vec3(1., 0., 1.);
    float tuft = growth(at * 1.7) - .5, sprig = growth(at * 14.) - .5, blade = growth(at * 43.) - .5;
    float mid = 1. - smoothstep(.03, .12, blur), fine = 1. - smoothstep(.008, .035, blur);
    float light = (leaf ? .22 : .5) * tuft + mid * (leaf ? 1.15 : .5) * sprig + fine * (leaf ? 1.5 : .8) * blade;
    diffuseColor.rgb *= max(.25, 1. + light);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.1, .8), clamp(tuft + sprig * mid, 0., .35));
  } else if (fitting > 5.5) {
    vec2 at = bond / .3;
    at.x += .5 * mod(floor(at.y), 2.);
    vec2 edge = min(fract(at), 1. - fract(at)) * .3;
    float blur = fwidth(bond.x) + fwidth(bond.y);
    float detail = 1. - smoothstep(.03, .22, blur);
    float tone = fract(sin(dot(floor(at), vec2(12.98, 78.23))) * 437.58);
    float joint = 1. - smoothstep(.003, .009 + blur, min(edge.x, edge.y));
    diffuseColor.rgb *= 1. + detail * (.16 * (tone - .5) - .3 * joint) + .22 * (growth(vec3(bond * .45, 1.)) - .5);
  } else if (fitting > 3.5) {
    vec2 size = fitting < 4.5 ? vec2(.46, .21) : vec2(.25, .083);
    vec2 at = bond / size;
    float course = floor(at.y);
    at.x += .5 * mod(course, 2.) + .23 * sin(course * 2.7);
    vec2 block = vec2(floor(at.x), course);
    vec2 edge = min(fract(at), 1. - fract(at)) * size;
    float blur = fwidth(bond.x) + fwidth(bond.y);
    float detail = 1. - smoothstep(.02, .16, blur);
    float tone = fract(sin(dot(block, vec2(12.98, 78.23))) * 437.58);
    float joint = 1. - smoothstep(.006, .016 + blur, min(edge.x, edge.y));
    diffuseColor.rgb *= 1. + detail * (.34 * (tone - .5) - .36 * joint);
  }
`

const noise = /* glsl */ `
float seedling(vec3 p) { p = mod(p, 289.); return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 4375.85); }
float growth(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  vec2 o = vec2(0., 1.);
  return mix(
    mix(mix(seedling(i), seedling(i + o.yxx), f.x), mix(seedling(i + o.xyx), seedling(i + o.yyx), f.x), f.y),
    mix(mix(seedling(i + o.xxy), seedling(i + o.yxy), f.x), mix(seedling(i + o.xyy), seedling(i + o.yyy), f.x), f.y),
    f.z);
}
`

/** Matt paint, wood and stone. Lenses and signals shine by themselves. */
export function streetMaterial() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 })
  material.name = 'Paderborn · Straßenmöbel'
  material.userData.roadLight = true
  const dusk = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paderLamps = dusk
    shader.vertexShader =
      'attribute vec3 surface;varying float fitting;varying vec2 bond;varying vec3 spot;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n fitting=surface.z; bond=surface.xy; spot=position;',
      )
    shader.fragmentShader =
      'varying float fitting;varying vec2 bond;varying vec3 spot;uniform float paderLamps;\n' +
      noise +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>' + masonry)
        // Leaves, lawn and slabs have no sheen, or a low sun would bleach them.
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nif(fitting>5.5){material.specularColor=vec3(0.);material.specularF90=0.;}',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `if(fitting>.5&&fitting<3.5)totalEmissiveRadiance+=fitting<1.5
          ?vec3(3.1,2.05,.95)*paderLamps
          :diffuseColor.rgb*(1.1+1.6*paderLamps);`,
        )
  }
  material.customProgramCacheKey = () => 'paderborn-life'
  return {
    material,
    setDusk(active: boolean) {
      dusk.value = Number(active)
    },
  }
}

/** Merged sections with three draw ranges that share their indices. */
export class Sections {
  private readonly batches = new Map<number, Batch>()
  constructor(private readonly length: number) {}

  at(station: number) {
    const i = Math.floor(station / this.length)
    let batch = this.batches.get(i)
    if (!batch) this.batches.set(i, (batch = new Batch()))
    return batch
  }

  build(root: Group, material: Material, name: string, range: readonly number[], shadow: number) {
    const cells = Array.from(this.batches, ([i, batch]) => {
      const { geometry, counts } = batch.build()
      const { center, radius } = geometry.boundingSphere!
      const mesh = new Mesh(geometry, material)
      mesh.name = name + ' · ' + i
      root.add(mesh)
      return { mesh, center, radius, counts }
    })
    this.batches.clear()
    return {
      update(x: number, z: number) {
        for (const { mesh, center, radius, counts } of cells) {
          const d = Math.max(0, Math.hypot(center.x - x, center.z - z) - radius)
          mesh.visible = d < range[2]
          mesh.castShadow = d < shadow
          mesh.receiveShadow = d < range[1]
          mesh.geometry.setDrawRange(0, counts[d < range[0] ? 2 : d < range[1] ? 1 : 0])
        }
      },
      dispose() {
        for (const { mesh } of cells) mesh.geometry.dispose()
      },
    }
  }
}
