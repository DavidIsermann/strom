import * as THREE from 'three'
import { clamp, seeded } from '../world/path'

// A seamless field of fractured blocks. The difference between the two
// nearest distances gives a joint, independent of the direction of light.
// Pack albedo, bump height, turbulence and fine grit into one mip chain.
function chips() {
  const size = 256,
    cells = 16
  const rand = seeded(40783)
  const data = new Uint8Array(size * size * 4)
  // Periodic value noise breaks up both the fracture pattern and the wash.
  const values = Float32Array.from({ length: size * size }, () => rand())
  function noise(x: number, y: number, scale: number) {
    const u = x / scale,
      v = y / scale
    const a = Math.floor(u),
      b = Math.floor(v)
    const s = u - a,
      t = v - b
    const n = size / scale
    const i = a + b * n,
      j = ((a + 1) % n) + b * n
    const off = (((b + 1) % n) - b) * n
    const p = values[i] + (values[j] - values[i]) * s
    const q = values[i + off] + (values[j + off] - values[i + off]) * s
    return p + (q - p) * t
  }
  const centres = Array.from({ length: cells * cells }, () => ({
    u: 0.08 + 0.84 * rand(),
    v: 0.08 + 0.84 * rand(),
    tone: rand(),
    lean: rand() - 0.5,
    warm: rand(),
  }))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x * cells) / size,
        v = (y * cells) / size
      let nearest = 10,
        next = 10,
        tilt = 0
      let hit = centres[0]
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const c = centres[((j + cells) % cells) * cells + ((i + cells) % cells)]
          const dx = u - i - c.u,
            dz = v - j - c.v
          const d = dx * dx + dz * dz
          if (d < nearest) {
            next = nearest
            nearest = d
            hit = c
            tilt = c.lean * dx + (c.warm - 0.5) * dz
          } else if (d < next) next = d
        }
      }
      const joint = clamp((Math.sqrt(next) - Math.sqrt(nearest)) * (2.5 + 3 * hit.warm), 0, 1)
      const fleck = rand()
      const i = (y * size + x) * 4
      data[i] = clamp((52 + 143 * hit.tone + tilt * 45 + 40 * fleck) * (0.32 + 0.68 * joint), 0, 255)
      data[i + 1] = clamp(38 + joint * 128 + tilt * 103 + 39 * hit.tone, 0, 255)
      data[i + 2] =
        255 *
        (0.47 * noise(x, y, 32) +
          0.28 * noise(x, y, 16) +
          0.14 * noise(x, y, 8) +
          0.07 * noise(x, y, 4) +
          0.04 * noise(x, y, 2))
      data[i + 3] = 255 * fleck
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 2
  map.needsUpdate = true
  return map
}

const varyings = /* glsl */ `
  varying vec2 grade;
  varying vec3 bedPoint;
  #ifdef FLAT_SHADED
    varying vec3 local;
    varying float cavity;
  #endif
`
const shape = /* glsl */ `
  #include <begin_vertex>
  #ifdef USE_INSTANCING
    grade = instanceColor.rg;
    vec3 anchor = instanceMatrix[3].xyz;
    float radius=26.+20.*instanceColor.b;
    float lod = 1.-smoothstep(radius*.64,radius,distance(cameraPosition.xz,anchor.xz));
    cavity=position.y;
    transformed.xz += position.y*vec2(.63*(instanceColor.b-.5),.55*(grade.y-.5));
    transformed.xz *= 1.+.37*(fract(instanceColor.b*vec2(23.,17.)+position.zx)-.5);
    transformed *= lod;
    transformed.y *= .84+.36*fract(instanceColor.b*position.x*11.+position.z);
    bedPoint = (instanceMatrix * vec4(transformed,1.)).xyz;
    local = transformed + 5.*instanceColor.b;
  #else
    grade = uv;
    transformed.y -= 5.5*smoothstep(730.,970.,distance(cameraPosition.xz,position.xz));
    bedPoint = transformed;
  #endif
`
const texture = /* glsl */ `
  vec2 p = bedPoint.xz;
  float metres = length(vViewPosition);
  float coarse = smoothstep(.16,.88,grade.x);
  float stain = texture2D(rockMap, p * .022).b;
  float ripple = sin(seconds*3.1 + dot(p,vec2(.7,1.34)) + stain*6.);
  vec3 rock = mix(vec3(.091,.109,.13),vec3(.205,.157,.119),stain);
  vec3 shingle = mix(vec3(.235,.198,.155),vec3(.394,.338,.263),stain);
  #ifdef FLAT_SHADED
    // Project on the face's major plane, including steep split faces.
    vec3 n = abs(cross(dFdx(local),dFdy(local)));
    vec2 q = n.y>max(n.x,n.z) ? local.xz : (n.x>n.z ? local.zy : local.xy);
    vec4 chip = texture2D(rockMap,q*.37);
    vec4 fleck = texture2D(rockMap,mat2(.66,.83,-.83,.66)*q);
    float warm=clamp(grade.y*.52+chip.b-.26,0.,1.);
    vec3 albedo=mix(rock*vec3(.86,.95,1.08),rock*vec3(1.21,1.02,.87),warm);
    albedo=mix(shingle,albedo,coarse);
    albedo*=.38+.36*chip.b+.42*fleck.b+.12*fleck.r+.24*chip.a;
    albedo*=.52+.48*smoothstep(-.23,.56,cavity);
    float lift=chip.b*.035+fleck.g*.004;
    float tint=chip.b;
  #else
    vec2 q = p + bedPoint.y * vec2(.23,-.32);
    vec4 small = texture2D(rockMap, mat2(.43,-.29,.29,.43)*q);
    vec4 fine = texture2D(rockMap, q * 1.07);
    vec2 fracture = vec2(small.b,fine.b)*vec2(.17,.072);
    vec4 rubble = texture2D(rockMap, mat2(.173,.061,-.049,.135)*(q+fracture));
    float warm = rubble.b*.58 + stain*.42;
    rock *= mix(vec3(.78,.93,1.17),vec3(1.24,1.09,.86),warm);
    float blocks = .24 + 1.17*rubble.r + .55*(small.r-.4) + .56*(fine.b-.5);
    float grit = .44 + .87*fine.r + .23*small.b + .21*small.r;
    vec3 albedo=mix(shingle*grit,rock*max(.13,blocks),coarse);
    albedo*=.94 + .34*(small.a+fine.a-1.) + .42*(stain-.5);
    float lift=mix(fine.g*.012,rubble.g*.081+small.g*.023+fine.g*.009,coarse);
    if (grade.x<.01) {
      albedo=vec3(.265,.249,.215)*(.61+.45*small.b+.37*fine.a);
      lift=fine.g*.008;
    }
    float tint=rubble.b;
  #endif
  float tide=.09+.26*stain+.12*tint+.067*ripple;
  float dry=smoothstep(.03,tide+.23,bedPoint.y);
  // Lighter exposed aggregate just above the wet line, weathered above.
  float lime=coarse*dry*(1.-smoothstep(.72,1.55,bedPoint.y+stain*.32));
  albedo *= (1.+lime*vec3(.42,.52,.57));
  diffuseColor.rgb*=albedo*(.48 + .99*grade.y) * mix(vec3(.35,.41,.44),vec3(1.),dry);
`
const relief = /* glsl */ `
  vec3 tx=dFdx(-vViewPosition), tz=dFdy(-vViewPosition);
  vec3 ax=cross(tz,normal), az=cross(normal,tx);
  float det=dot(tx,ax);
  vec3 gradient=dFdx(lift)*ax+dFdy(lift)*az;
  vec3 perturb = sign(det)*gradient/max(abs(det),1.e-7);
  // Limit grazing shadows in narrow joints and suppress sparkle at distance.
  float strength = (1.-smoothstep(23.,76.,metres))*inversesqrt(1.+.71*dot(perturb,perturb));
  normal = normalize(normal - strength*perturb);
`

export function materials() {
  const map = chips()
  const seconds = { value: 0 }
  const uniforms = { rockMap: { value: map }, seconds }
  function stone(flatShading: boolean) {
    const m = new THREE.MeshLambertMaterial({ flatShading })
    m.name = 'Rhein · Grauwacke und Flusskies'
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', shape)
      shader.fragmentShader =
        varyings +
        'uniform sampler2D rockMap; uniform float seconds;\n' +
        shader.fragmentShader
          .replace('#include <color_fragment>', texture)
          .replace('#include <normal_fragment_maps>', relief)
    }
    return m
  }

  const foam = new THREE.ShaderMaterial({
    name: 'Rhein · Wellenschlag',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 point, wash;
      void main(){
        point=position.xz;
        wash=uv;
        wash.y *= 1.-smoothstep(78.,165.,distance(cameraPosition.xz,point));
        // Like the wakes, bias along the ray while keeping the contact at y=0.
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*vec4(mvPosition.xyz*.997,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 point, wash;
      uniform sampler2D rockMap;
      uniform float seconds;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=point+vec2(.21,.63)*seconds;
        float chop=texture2D(rockMap,p*.067).b;
        vec4 eddy=texture2D(rockMap,p*.29+chop*.06);
        vec4 dust=texture2D(rockMap,point*.72+eddy.b*.14+vec2(0.,seconds*.056));
        float crest=sin(seconds*2.85+dot(point,vec2(.7,1.34))+chop*3.);
        float d=wash.x-.21-.82*(eddy.b-.5)-.66*(chop-.5)+.165*crest;
        float surge=1.-smoothstep(.0,.23+.43*chop,abs(d));
        float ebb=1.-smoothstep(.0,.09+.26*chop,abs(d-.79-.16*crest));
        float lace=smoothstep(.36,.79,.43*eddy.b+.29*dust.b+.17*dust.a+.11*eddy.a);
        float white=(surge+.29*ebb)*(.6+.38*crest)*lace;
        float shade=.42*(1.-smoothstep(-.2,1.72,wash.x));
        vec3 col=mix(vec3(.013,.029,.03),vec3(.91,.99,.96),smoothstep(.026,.38,white));
        gl_FragColor=vec4(col,wash.y*min(.76,shade+white*.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  foam.forceSinglePass = true
  return { bed: stone(false), block: stone(true), foam, map, seconds }
}
