import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, type Texture } from 'three'
import { Path, clamp, mix, offset } from '../world/path'
import type { Arm, Bed, Ground, Point } from './types'

const bedId = { soil: 0, sand: 1, grit: 2, tar: 3, slab: 4, sett: 5 }
const ramp = (n: number) => clamp(n, 0, 1)
function smooth(t: number) {
  const x = ramp(t)
  return x * x * (3 - 2 * x)
}

// Rows are parallel to the road at the mouth, normal to the surveyed track
// further in. Oblique crossings need more room to turn the outer vertices.
export function rows(course: Path, ground: Ground, arm: Arm) {
  const [id, s, edge, width, bed, ...axis] = arm
  const side = Math.sign(edge)
  const road = course.at(s)
  const line = new Path(
    axis.map(([x, z]) => ({ x, z, y: 0 })),
    false,
  )
  const head = line.at(0, 1)
  const cross = Math.max(0.52, side * (road.dx * head.dz - road.dz * head.dx))
  const along = road.dx * head.dx + road.dz * head.dz
  const soft = bed === 'sand' || bed === 'soil'
  const turn = Math.max(4, (2.25 * width * Math.abs(along)) / cross)
  const step = 0.65
  const n = Math.ceil((line.length - 1.1 / cross) / step)
  const count = Math.max(2, Math.ceil(width / 0.98))
  const strip = []
  const start = offset(road, edge)
  for (const d of [
    -0.16 / cross,
    0.38 / cross,
    0.7 / cross,
    0.84 / cross,
    1.1 / cross,
    ...Array.from({ length: n }, (_, i) => mix(1.1 / cross, line.length, (i + 1) / n)),
  ]) {
    const center = line.at(Math.max(0, d), Math.min(2.6, width * 0.83))
    const depth = d * cross
    const t = d / line.length
    const fade = ramp((t - 0.63) / 0.37)
    const flare = Math.min(1.28, width * 0.29) * ramp(1 - depth / 2.5) ** 3
    const wander = soft ? 0.064 * Math.sin(0.84 * d + id) * smooth(depth / 3) : 0
    const half = width * (0.5 - (soft ? 0.075 : 0.02) * t) + flare + wander
    const align = 1 - smooth((depth - 1.1) / 2.45)
    const shear = 1 - smooth((d - 1.1 / cross) / turn)
    const run = []
    for (let i = -count - 1; i <= count + 1; i++) {
      const rim = Math.abs(i) > count
      const u = rim ? Math.sign(i) * (half + 0.29) : (half * i) / count
      // Perpendicular of the local tangent, then shear along the path.
      const shift = (u * shear * along) / cross
      let x = center.x + start.x - axis[0][0] + side * center.dz * u + center.dx * shift
      let z = center.z + start.z - axis[0][1] - side * center.dx * u + center.dz * shift
      let y = 0
      if (align) {
        const profile = course.at(s + along * d + u / cross)
        const joint = offset(profile, edge + side * depth)
        x = mix(x, joint.x, align)
        z = mix(z, joint.z, align)
        // Buried below pavement. Surface just above the outer edge of the
        // forest strip (83 cm at -45 mm), then back down into the soil.
        y = joint.y - 0.065 + 0.028 * smooth((depth - 0.18) / 0.64)
      }
      const soil = ground(x, z)
      const crown = 0.047 + 0.013 * (1 - Math.abs(u) / half)
      const lip = rim ? 0.069 : 0
      const rut = soft && width > 2 && Math.abs(Math.abs(u) - 0.74) < 0.24 ? 0.011 : 0
      y = mix(soil + crown - lip - rut - 0.085 * fade ** 3, y, 1 - smooth((depth - 0.84) / 1.52))
      run.push({ x, y, z, u, half, d, fade })
    }
    strip.push(run)
  }
  return strip
}

export class Tracks {
  private xyz: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  pathCount = 0

  append(course: Path, ground: Ground, arm: Arm) {
    const strip = rows(course, ground, arm)
    const step = strip[0].length
    for (const [j, row] of strip.entries()) {
      for (const [i, p] of row.entries()) {
        const k = this.xyz.length / 3
        this.xyz.push(p.x, p.y, p.z)
        this.uv.push(p.u, p.d, p.half, bedId[arm[4]] * 2 + p.fade)
        if (!j || !i) continue
        if (arm[2] > 0) this.indices.push(k - step - 1, k - 1, k, k - step - 1, k, k - step)
        else this.indices.push(k - step - 1, k, k - 1, k - step - 1, k - step, k)
      }
    }
    this.pathCount = this.indices.length
  }

  /** Rows of matching points between two kerbs. The bed runs 20 cm on below
   * the stones. `fade` metres at the end feather into the ground. */
  sheet(rows: { x: number; z: number }[][], level: Ground, bed: Bed, fade: number) {
    const middle = new Path(
      rows.map((row) => ({ ...row[row.length >> 1], y: 0 })),
      false,
    )
    const n = rows[0].length
    for (const [j, row] of rows.entries()) {
      const a = row[0],
        b = row[n - 1]
      const width = Math.hypot(b.x - a.x, b.z - a.z)
      const d = middle.distances[j]
      const tail = fade ? clamp(1 - (middle.length - d) / fade, 0, 0.99) : 0
      for (let i = -1; i <= n; i++) {
        const p = row[clamp(i, 0, n - 1)]
        const out = i < 0 ? -0.1 / width : i === n ? 0.1 / width : 0
        const x = p.x + (b.x - a.x) * out,
          z = p.z + (b.z - a.z) * out
        const k = this.xyz.length / 3
        this.xyz.push(x, level(x, z), z)
        this.uv.push(width * (clamp(i, 0, n - 1) / (n - 1) - 0.5 + out), d, width / 2 + 0.2)
        this.uv.push(bedId[bed] * 2 + tail)
        if (j && i >= 0) this.indices.push(k - n - 3, k, k - 1, k - n - 3, k - n - 2, k)
      }
    }
    this.pathCount = this.indices.length
  }

  /** A level footpath along an open line. Both ends feather into the ground. */
  ribbon(axis: Point[], level: Ground, width: number, bed: Bed) {
    const line = new Path(
      axis.map(([x, z]) => ({ x, z, y: 0 })),
      false,
    )
    const columns = 4,
      half = width / 2 + 0.22
    for (const p of line.sections(0.7, 1.6)) {
      const tail = clamp(1 - Math.min(p.distance, line.length - p.distance) / 1.6, 0, 0.99)
      for (let i = 0; i <= columns; i++) {
        const u = half * ((2 * i) / columns - 1)
        const { x, z } = offset(p, u)
        const k = this.xyz.length / 3
        const rim = i === 0 || i === columns
        this.xyz.push(x, level(x, z) - (rim ? 0.045 : 0), z)
        this.uv.push(u, p.distance, width / 2, bedId[bed] * 2 + tail)
        if (p.distance && i)
          this.indices.push(k - columns - 2, k - columns - 1, k, k - columns - 2, k, k - 1)
      }
    }
    this.pathCount = this.indices.length
  }

  // Compacted earth and soft contact on the terrain, even without shadow maps.
  patch(ground: Ground, x: number, z: number, yaw: number, w: number, h: number, wear = false) {
    const nx = Math.ceil(w / 0.58),
      nz = Math.ceil(h / 0.52)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const dx = w * (i / nx - 0.5),
          dz = h * (j / nz - 0.5)
        const a = x + c * dx - s * dz,
          b = z + s * dx + c * dz
        const k = this.xyz.length / 3
        this.xyz.push(a, ground(a, b) + 0.025, b)
        this.uv.push((2 * dx) / w, (2 * dz) / h, 1, wear ? 12 : 14)
        if (i && j) this.indices.push(k - nz - 2, k - nz - 1, k, k - nz - 2, k, k - 1)
      }
  }

  build() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('trail', new Float32BufferAttribute(this.uv, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

export function pathMaterial(grain: Texture) {
  const mat = new MeshStandardMaterial({ roughness: 0.96, transparent: true, depthWrite: false })
  mat.name = 'Grunewald · Sand, Wagenspuren, Betonplatten und Pflaster'
  mat.onBeforeCompile = (shader) => {
    const varying = 'varying vec4 vTrail;\n'
    shader.uniforms.soil = { value: grain }
    shader.vertexShader =
      varying +
      'attribute vec4 trail;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTrail=trail;')
    shader.fragmentShader =
      varying +
      'uniform sampler2D soil;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
        vec2 st = vTrail.xy;
        float bed=floor(vTrail.w*.5+.01);
        float depth=length(vViewPosition);
        vec4 pebble = texture2D(soil,st*.83);
        vec4 sand = texture2D(soil,mat2(.31,-.104,.104,.31)*st);
        vec4 shade = texture2D(soil,st*.080);
        float grit = (pebble.g-.5)+.57*(sand.g-.5)+.67*(shade.b-.5);
        float ravel = grit*.11+.38*(sand.b-.5);
        float fromEdge = vTrail.z-abs(st.x);
        float wear = 1.-smoothstep(.07,.32,fromEdge+ravel);
        float alpha = smoothstep(-.16,.13,fromEdge+ravel);
        float tail = vTrail.w-2.*bed;
        float height = .003*grit;
        vec3 color=vec3(.225,.156,.096);
        if(bed<2.5) {
          float dry = clamp(.36+shade.b-.64*sand.b+.37*grit,0.,1.);
          float pair = smoothstep(.78,1.19,vTrail.z);
          float drift = (shade.b-.5)*.24;
          float rut = abs(abs(st.x+drift)-pair*.72);
          float worn = 1.-smoothstep(.07,.33,rut+ravel*.59);
          float centre=pair*(1.-smoothstep(.08,.51,abs(st.x+drift)+ravel));
          float moss = smoothstep(.46,.79,.64*shade.b+.37*sand.b+.27*pebble.g-.13);
          if(bed>.5) color = bed<1.5 ? vec3(.34,.26,.16) : vec3(.265,.221,.162);
          color *= .78+.21*dry+.25*worn+.73*grit;
          color = mix(color, vec3(.085,.084,.034)*(.77+.68*grit),
              centre*(.16+.84*moss)*(bed>1.5?.22:1.));
          height += .009*centre-.002*worn;
          tail -= worn*.087;
        } else if (bed<5.5) {
          color=vec3(.112,.108,.103)*(.99+.35*grit);
          if(bed>4.5){
            float cobble=texture2D(soil,st*vec2(.34,.40)).r;
            color=vec3(.212,.182,.145)*(.12+1.68*cobble+.49*grit);
            height+=.015*cobble;
          } else if(bed>3.5) {
            vec2 seam = abs(fract(st/vec2(2.38,3.8)+.5)-.5);
            vec2 aa = max(fwidth(st/vec2(2.38,3.8)),vec2(.007));
            vec2 cuts=(1.-smoothstep(vec2(.003),.003+aa,seam))*min(vec2(1.),.014/aa);
            float joint=max(cuts.x,cuts.y);
            color=vec3(.236,.224,.205)*(.93+.39*grit-.52*joint);
            height-=.013*joint;
          }
        }
        if(bed>5.5){
          float r=length(st);
          color=bed<6.5 ? vec3(.145,.105,.061)*(.84+.74*grit) : vec3(.009,.007,.004);
          alpha=bed<6.5 ? .84*(1.-smoothstep(.32,1.,r+.4*ravel)) : .73*(1.-smoothstep(.0,1.,r));
          alpha*=1.-smoothstep(24.,52.,depth);
        } else {
          color=mix(color,vec3(.115,.083,.045)*(.88+grit),.7*wear);
          alpha*=1.-smoothstep(.09,.93,tail+ravel);
          alpha*=1.-smoothstep(75.,145.,depth);
        }
        diffuseColor.a*=alpha;
        diffuseColor.rgb*=max(color,vec3(.012));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 u=cross(dy,normal),v=cross(normal,dx);
        float det=dot(dx,u);
        float relief=1.-smoothstep(9.,26.,depth);
        normal=normalize(normal-relief*sign(det)*(u*dFdx(height)+v*dFdy(height))/max(abs(det),1.e-6));
      `,
        )
  }
  return mat
}
