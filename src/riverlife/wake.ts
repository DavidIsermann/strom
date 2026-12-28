import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
} from 'three'
import type { Plan } from './geometry'

/** Tileable, filtered grain shared by all wakes. The mip chain eliminates
 * the glitter of sub-pixel foam at grazing angles. */
export function grain() {
  const size = 128
  const pixels = new Uint8Array(size * size)
  let seed = 891
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const map = new DataTexture(pixels, size, size, RedFormat)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** A water-level sheet. Each frame carries its half-breadth so the bow
 * foam curls around the actual stem rather than cutting across it. */
export function wakeSurface(plan: Plan) {
  const geo = new BufferGeometry()
  const vertices: number[] = [],
    coords: number[] = [],
    indices: number[] = []
  const head = plan.at(-1)![0] - 0.78
  const stations: Plan = [[plan[0][0] - 62, plan[0][1]], ...plan]
  for (let i = 0; i < stations.length; i++) {
    const [z, w] = stations[i]
    const extent = Math.max(0, head - z) * 0.23 + w + 2.8
    for (const sign of [-1, 1]) {
      vertices.push(sign * extent, 0, z - 0.78)
      coords.push(head - z + 0.78, w * 0.93)
    }
    const n = 2 * i
    if (i) indices.push(n - 2, n, n + 1, n - 2, n + 1, n - 1)
  }
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(coords, 2))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

export function wakePaint(
  map: DataTexture,
  length: number,
  clock: { value: number },
  power?: { value: number },
) {
  return new ShaderMaterial({
    defines: power ? { TWIN_JETS: 1 } : {},
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms: {
      grainMap: { value: map },
      hullLength: { value: length },
      seconds: clock,
      power: power ?? { value: 1 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWake;
      varying float vFade;

      void main() {
        vec4 world = modelMatrix * vec4(position,1.0);
        vWake = vec3(position.x,uv);
        vFade = 1.0 - smoothstep(150.0,590.0,distance(cameraPosition,world.xyz));
        // Bias depth along the view ray so the waterline stays at y = 0
        // even at grazing angles on large, nearly coplanar water triangles.
        vec4 mvPosition = viewMatrix * world;
        mvPosition.xyz *= 0.997;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D grainMap;
      uniform float hullLength;
      uniform float seconds;
      uniform float power;
      varying vec3 vWake;
      varying float vFade;

      float stripe(float d, float width) {
        return 1.0 - smoothstep(0.0, width + fwidth(d)*0.45, abs(d));
      }

      void main() {
        #include <logdepthbuf_fragment>
        float s = vWake.y;
        float stern = s - hullLength;
        float x = abs(vWake.x);
        float edge = x - vWake.z;
        vec2 p = vec2(vWake.x, s - seconds*4.8);
        float chop = texture2D(grainMap, p*vec2(0.014,0.008)).r - 0.5;
        float flecks = texture2D(grainMap, (p+chop)*vec2(0.062,0.034)).r;
        float noise = chop*0.65 + flecks;
        float d = edge + chop*0.86;
        float bow = 1.0 - smoothstep(3.0,23.0,s);
        float side = stripe(d-0.32,0.86+bow*0.75) * (0.19+0.63*bow)
                   * (1.0-smoothstep(-1.0,15.0,stern));
        // Two diverging, broken crests, followed by thinner trailing ripples.
        float wave = d - s*0.183 + 0.19*sin(s*0.67-seconds*2.7+x*0.44);
        float crests = stripe(wave,0.63+s*0.013) + 0.46*stripe(wave+1.93,0.44+s*0.008);
        crests *= 0.47 * (1.0-smoothstep(5.0,86.0,s));
        float aft = max(0.0,stern);
        #ifdef TWIN_JETS
          float jets = 2.92;
        #else
          float jets = 1.22;
        #endif
        float wash = stripe(x-jets+chop*1.35,2.38+aft*0.118);
        wash *= (0.72+0.17*sin(aft*1.6-seconds*5.2+chop*3.0));
        wash += 0.41*stripe(d-aft*0.24,1.0+aft*0.05);
        wash *= smoothstep(-1.4,1.6,stern) * (1.0-smoothstep(0.0,59.0,aft));
        float foam = (side+crests+wash) * smoothstep(0.02,0.9,noise);
        float contact = stripe(edge,1.67) * (1.0-smoothstep(0.0,4.0,stern));
        float alpha = (foam+0.36*contact) * smoothstep(0.0,1.1,s) * vFade;
        // Let the wash grow behind a departing ferry, clear of the slip.
        #ifdef TWIN_JETS
          alpha *= power * (1.0-smoothstep(0.0, 5.0+25.0*power*power, aft));
        #endif
        vec3 col = mix(vec3(0.008,0.031,0.043),vec3(1.0,1.16,1.14),smoothstep(0.045,0.32,foam));
        gl_FragColor = vec4(col, min(alpha,0.81));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
