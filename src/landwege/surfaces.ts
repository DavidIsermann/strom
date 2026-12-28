import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  type Texture,
} from 'three'
import { mix, seeded } from '../world/path'

// Linear, periodic channels for shingle/brick relief, grit, low frequency
// wear and streaks in rough-sawn timber. Shared by both draw materials.
export function samples() {
  const n = 256,
    pixels = new Uint8ClampedArray(n * n * 4)
  const random = seeded(19126)
  const noise = Float32Array.from({ length: n * n }, () => random() - 0.5)
  function field(x: number, y: number, step: number) {
    const a = Math.floor(x / step),
      b = Math.floor(y / step),
      mask = n / step - 1
    const v = (i: number, j: number) => noise[(i & mask) + n * (j & mask)]
    const u = x / step - a
    return mix(mix(v(a, b), v(a + 1, b), u), mix(v(a, b + 1), v(a + 1, b + 1), u), y / step - b)
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = x + n * y,
        grain = noise[k]
      const stain = 0.52 * field(x, y, 32) + 0.31 * field(x, y, 8) + 0.17 * field(x, y, 4)
      const row = y >> 3,
        col = (x + (row & 1) * 8) & 255
      const mortar = (y & 7) === 0 || (col & 15) === 0
      const lip = (y & 7) === 1 || (col & 15) === 1
      pixels[4 * k] =
        128 + 26 * grain + 52 * stain + (mortar ? -60 : lip ? 16 : 0) + 51 * noise[(col >> 4) + row * 16]
      pixels[4 * k + 1] = 127 + 128 * grain + 76 * field(x, y, 2)
      pixels[4 * k + 2] = 127 + 222 * stain + 31 * grain
      const w = y + field(x, y, 32) * 7 + field(x, y, 8) * 0.9
      pixels[4 * k + 3] =
        121 + 32 * grain + 42 * stain + 96 * field(x / 16, w, 1) + 35 * Math.sin(w * Math.PI * 0.5)
    }
  const map = new DataTexture(new Uint8Array(pixels.buffer), n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const pathColour = /* glsl */ `
  vec2 st = vTrack.xy;
  float code = floor(vTrack.w*.5 + .01);
  float tail = vTrack.w - 2.*code;
  float edge = vTrack.z - abs(st.x);
  vec4 fines = texture2D(grain, st*.68);
  vec4 stone = texture2D(grain, mat2(.26,.11,-.11,.26)*st);
  vec4 drift = texture2D(grain, mat2(.08,-.04,.04,.08)*st);
  float noise = (stone.g-.5)*.81 + (fines.g-.5)*1.12 + (drift.b-.5)*.7;
  float margin = edge + (stone.b-.5)*.37 + .11*noise;
  float sand = 1.-smoothstep(.0,.32,margin);
  float loose = 1.-smoothstep(.5,1.5,code);
  // Two ruts, silt between them and an eroded outer shoulder.
  float scatter = .93*drift.b+.39*stone.b+.28*fines.g;
  float alpha = smoothstep(-.13,.14,margin) * (1.-smoothstep(.17,.95,tail+.57*(.62-scatter)));
  float worn = abs(abs(st.x+.09*(drift.b-.5))-min(.74,vTrack.z*.54));
  float wheel = 1.-smoothstep(.09,.34,worn+.09*noise);
  vec3 colour = mix(vec3(.21,.149,.087),vec3(.292,.238,.172),min(1.,code));
  float relief = noise*.004;
  if (code < 1.5) {
    float crown = (1.-smoothstep(.12,.49,abs(st.x)+.21*noise)) * smoothstep(.60,1.27,vTrack.z);
    float silt = crown*smoothstep(.35,.91,scatter) * (1.-.72*code);
    colour = mix(colour,vec3(.092,.086,.036),silt);
    colour *= .86+.31*wheel-.16*crown;
    relief += .006*crown-.002*wheel;
  } else if (code < 2.5) {
    float block = texture2D(grain, st*vec2(.31,.41)).r;
    colour = vec3(.246,.108,.072)*(.21+1.5*block);
    relief = .009*block+.0013*noise;
  } else {
    colour = vec3(.123,.117,.11)*(.93 + .04*wheel);
    relief *= .4;
  }
  colour = mix(colour,vec3(.168,.128,.081),.85*sand);
  float metres = length(vViewPosition);
  if(code>3.5) {
    float r=length(vec2(st.x/vTrack.z,st.y));
    if(code>4.5) {
      // A scuffed patch of compacted soil at a rest stop or gate.
      colour=vec3(.144,.106,.064)*(.76+.57*stone.b);
      alpha=.84*(1.-smoothstep(.36,1.,r+.23*noise));
    }else{
      colour=vec3(.012,.009,.006);
      alpha=.68*(1.-smoothstep(.0,1.,r));
    }
    alpha *= 1.-smoothstep(17.,48.,metres);
    relief=0.;
  } else {
    colour *= .76+.24*smoothstep(.0,.14,st.y);
    // Feather the tail into the existing orthophoto. Retain the ruts
    // longer than the eroded centre of a dirt road.
    alpha *= 1.-smoothstep(.14+.24*wheel*loose,.91,tail);
    alpha *= 1.-smoothstep(76.,153.,metres);
  }
  diffuseColor.a*=alpha;
  diffuseColor.rgb *= colour*max(.24,1.+noise*(.60+.35*loose));
`

export function pathMaterial(map: Texture) {
  const material = new MeshStandardMaterial({ roughness: 0.94, transparent: true, depthWrite: false })
  material.name = 'Landwege · Fahrspuren, Klinker und Splitt'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: map }
    const vary = 'varying vec4 vTrack;\n'
    shader.vertexShader =
      vary +
      'attribute vec4 track;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTrack=track;')
    shader.fragmentShader =
      vary +
      'uniform sampler2D grain;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', pathColour).replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
        vec3 u=cross(dy,normal), v=cross(normal,dx);
        float det=dot(dx,u);
        float weight=1.-smoothstep(8.,28.,length(vViewPosition));
        normal=normalize(normal-sign(det)*weight*(u*dFdx(relief)+v*dFdy(relief))/max(abs(det),1e-6));
      `,
      )
  }
  return material
}

const layer = 0x1000000
export const plank = (rgb: number) => rgb + 5 * layer
export const post = (rgb: number) => rgb + 6 * layer
export const label = (index: number) => 0xffffff + (16 + index) * layer

/** Match the local, metre-based UVs in the shared Lower Rhine builder. */
export function fittingsMaterial(map: Texture, labels: Texture) {
  const material = new MeshStandardMaterial({
    roughness: 0.82,
    vertexColors: true,
    side: DoubleSide,
    flatShading: true,
  })
  material.name = 'Landwege · Eiche, Ziegel, Zink und Emaille'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: map }
    shader.uniforms.enamel = { value: labels }
    const vary = 'varying vec3 vSurface;\n'
    shader.vertexShader =
      vary +
      'attribute float finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vSurface=vec3(uv,finish);',
      )
    shader.fragmentShader =
      vary +
      'uniform sampler2D grain, enamel;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 st = vSurface.xy;
        float kind = vSurface.z;
        if (kind > 15.5) {
          diffuseColor.rgb *= texture2D(enamel,st).rgb;
        } else if (kind > 4.5) {
          vec2 uvWood = kind > 5.5 ? st.yx : st;
          vec4 wood=texture2D(grain,uvWood*vec2(2.,6.));
          diffuseColor.rgb *= .32 + 1.14*wood.a + .31*wood.b;
        } else if (kind > .5 && kind < 3.5) {
          vec4 masonry=texture2D(grain,st*vec2(1.1,kind<1.5?1.8:0.62));
          diffuseColor.rgb *= .19+1.26*masonry.r+.42*masonry.b;
        }
      `,
      )
  }
  return material
}
