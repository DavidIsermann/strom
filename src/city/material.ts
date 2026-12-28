import { MeshLambertMaterial, type DataTexture, type Uniform } from 'three'
import { glass } from './glass'

// Window units are local to the continuous street façade, not to individual triangles.
// A fixed seed per cadastral building keeps colours and blinds stable across all its parts.
const varying = /* glsl */ `
  varying vec2 cityUV;
  varying vec2 cityShadowUV;
  varying float cityAO;
  varying float cityRoof;
  varying vec4 cityFace;
`

const surfaces = /* glsl */ `
  uniform bool uDusk;

  float cityNoise(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float cityBand(float d, float halfWidth, float aa) {
    return 1.0 - smoothstep(halfWidth - aa, halfWidth + aa, abs(d));
  }

  ${glass}

  // Running bond for brick and slate. Fade mortar lines before they become sub-pixel.
  float cityBond(vec2 p, vec2 pixel) {
    p.x += 0.5 * mod(floor(p.y), 2.0);
    vec2 gap = abs(fract(p) - 0.5);
    float grain = cityNoise(floor(p)) - 0.5;
    float seam = smoothstep(0.43, 0.49, max(gap.x, gap.y));
    return (0.25 * grain + 0.24 * seam) * (1.0 - smoothstep(0.22, 0.91, max(pixel.x, pixel.y)));
  }

  void citySurface(inout vec3 base, inout vec3 glow, vec3 normalView) {
    vec2 uv = cityUV;
    vec2 pixel = max(fwidth(uv), vec2(0.0001));
    float aa = max(pixel.x, pixel.y) * 0.48;
    float kind = floor(cityFace.x + 0.5);
    float seed = floor(cityFace.y + 0.5);
    float floors = cityFace.z;
    float columns = cityFace.w;
    if (kind == -3.0) {
      // Woven awning stripes and the shadow from the folded edge.
      float stripe = cityBand(fract(uv.x) - 0.5, 0.18, pixel.x * 0.45);
      base = mix(base, vec3(0.82,0.75,0.64), stripe * (mod(seed, 3.0) == 1.0 ? 0.62 : 0.07));
      base *= 0.87 + 0.13 * uv.y;
      return;
    }
    if (kind < -1.5) return;
    if (kind < -0.5) {
      vec2 pitch = vec2(3.9, 3.1);
      base *= 1.0 - cityBond(uv * pitch, pixel * pitch);
      return;
    }

    bool curtain = kind == 4.0 || kind == 8.0 || kind == 9.0;
    bool modern = kind == 3.0 || kind == 7.0 || curtain;
    bool classic = kind == 5.0 || kind == 0.0 || kind == 6.0;
    if (kind == 8.0) base = vec3(0.255, 0.427, 0.424);
    if (kind == 9.0) base = vec3(0.057, 0.071, 0.079);
    float rnd = fract(seed * 0.618034);
    vec2 cell = floor(uv);
    vec2 p = fract(uv);
    float room = cityNoise(cell + mod(seed, 967.0));
    if (kind == 7.0) base = cityPanel(cell, floors);
    float ground = kind == 6.0 ? 0.0 : 1.0 - step(1.0, uv.y);
    float side = max(0.0, min(uv.x, columns - uv.x));
    float cornice = floors - uv.y;
    float ao = mix(0.44, 1.0, smoothstep(-0.15, 1.8, uv.y));
    if (kind == 6.0) ao = 1.0;
    float fine = 1.0 - smoothstep(0.04, 0.16, aa);
    vec3 stone = vec3(0.79, 0.723, 0.62);
    vec3 metal = vec3(0.087, 0.093, 0.093);
    if (kind == 1.0) base *= 1.0 + cityBond(uv * vec2(11.0, 34.0), pixel * vec2(11.0, 34.0));
    if (uv.y < 0.0) {
      base *= 0.39;
      return;
    }
    // At dusk group the existing second tint sample across adjacent bays.
    // Work in facade cells so a roof seam never changes a room's occupancy.
    vec2 suite = cell + 17.0;
    if (uDusk) {
      float span = modern ? 3.0 + floor(3.0*rnd) : 2.0;
      suite = vec2(floor((cell.x + rnd*span) / span),cell.y) + mod(seed, 967.0);
    }
    float sharedTint = cityNoise(suite);
    float veil = 0.058 * cityNoise(vec2(cell.x, seed)) + 0.03 * sharedTint;
    base *= 1.0 - veil;
    if (classic || kind == 1.0) {
      // Rusticated ground floor, joint shadows, drip line and string courses.
      float rustication = cityBand(fract(p.y * 6.0) - 0.5, 0.065, aa * 6.0);
      base *= 1.0 - 0.21 * rustication * ground * fine;
      base *= 1.0 - 0.17 * cityBand(uv.y - 0.884, 0.075, aa);
      base *= 1.0 - 0.145 * cityBand(p.y - 0.056, 0.032, aa);
      base *= 1.0 + 0.105 * cityBand(p.y - 0.098, 0.018, aa);
    }
    if (kind == 5.0) {
      float edge = 1.0 - smoothstep(0.045, 0.075, abs(side - 0.105));
      base = mix(base, stone, edge * 0.68);
      base *= 1.0 - 0.29 * cityBand(side - 0.181, 0.016, aa);
    }
    // Continuous sill and shadow bands. Cornices follow the eave rather than the ridge.
    float belt = cityBand(uv.y - 1.0, 0.049, aa) + cityBand(cornice - 0.056, 0.045, aa);
    base = mix(base, modern ? metal : stone, min(1.0, belt) * 0.88);
    base *= 1.0 - 0.33 * cityBand(cornice - 0.14, 0.045, aa);
    float slope = length(vec2(dFdx(cityRoof), dFdy(cityRoof))) / max(0.001, length(vec2(dFdx(uv.x), dFdy(uv.x))));
    if (cornice < 0.0 && columns > 0.5) {
      // Single attic openings clear the sloping roof. Track the actual roof profile.
      float clearance = cityRoof - floors;
      float headroom = clearance - (0.25 - abs(p.x - 0.5)) * slope;
      vec2 q = vec2((p.x - 0.5) * 0.85, -cornice - 0.45);
      bool roundVent = rnd < 0.23 && classic && columns < 6.0;
      float d = roundVent ? length(q) : max(abs(q.x), abs(q.y) * 0.765);
      if (modern) base *= vec3(0.7, 0.72, 0.75);
      float trim = cityBand(d, 0.195, aa);
      float open = cityBand(d, 0.148, aa);
      vec3 vent = mix(vec3(0.044,0.062,0.071), stone, cityBand(p.x - 0.5, 0.011, aa));
      vec3 attic = mix(mix(base, stone, trim), vent, open);
      float visibleVent = smoothstep(0.57, 0.76, headroom);
      if (modern || (roundVent && abs(cell.x + 0.5 - 0.5 * columns) > 0.65)) visibleVent = 0.0;
      base = mix(base, attic, visibleVent);
      return;
    }
    if (columns < 0.5) {
      base *= ao;
      return;
    }

    bool arcade = classic && ground > 0.0 && rnd < 0.72;
    bool entry = ground > 0.0 && cell.x == floor(columns * (0.18 + rnd * 0.64));
    float w = curtain ? 0.479 : modern ? 0.414 : arcade ? 0.355 : 0.175 + 0.103 * rnd;
    float bottom = entry ? 0.016 : (modern ? 0.14 : arcade ? 0.095 : 0.232);
    float top = curtain ? 0.966 : modern ? 0.858 : 0.8;
    float sx = abs(p.x - 0.5);
    if (arcade || (kind == 5.0 && rnd < 0.5)) {
      float arch = clamp(sx / w, 0.0, 1.0);
      top += (arcade ? 0.21 : 0.08) * (sqrt(1.0 - arch * arch) - 0.7);
    }

    if (kind == 8.0) bottom = 0.36;
    if (kind == 7.0) {
      w = 0.345;
      bottom = 0.27;
      if (cell.y > floors - 1.1 || room > 0.67) {
        base *= 0.84 + 0.16 * smoothstep(0.0, 0.034, min(p.x, p.y));
        return;
      }
    }
    float border = max(sx - w, max(bottom - p.y, p.y - top));
    float surround = 1.0 - smoothstep(0.039 - aa, 0.039 + aa, border);
    float opening = 1.0 - smoothstep(-aa, aa, border);
    float frame = modern ? 0.016 : 0.026;
    float pane = 1.0 - smoothstep(-frame - aa, -frame + aa, border);
    if (kind == 8.0) {
      base = mix(base, vec3(0.68,0.67,0.61), cityBand(p.x - 0.038, 0.037, aa));
      base *= 1.0 - 0.5 * cityBand(p.y - 0.08, 0.045, aa);
    }
    vec3 casing = modern ? mix(metal, base, 0.28) : mix(stone, base, 0.33);
    vec3 surroundColor = mix(base, casing, classic || kind == 1.0 ? 0.86 : 0.25);
    base = mix(base, surroundColor, surround);
    if (!modern) {
      float sill = cityBand(p.y - bottom + 0.048, 0.024, aa) * cityBand(sx, w + 0.08, aa);
      float shadow = cityBand(p.y - bottom + 0.087, 0.023, aa) * cityBand(sx, w + 0.062, aa);
      base = mix(base * (1.0 - shadow * 0.38), stone, sill);
      if (classic) {
        float lintel = cityBand(p.y - 0.874, 0.022, aa) * cityBand(sx, w + 0.073, aa);
        base += vec3(0.16) * lintel;
        base *= 1.0 - 0.12 * cityBand(p.y - 0.123, 0.013, aa);
      }
    }
    vec3 viewDir = normalize(vViewPosition);
    vec3 worldView = transformDirectionByInverseViewMatrix(viewDir, viewMatrix);
    vec3 outward = transformNormalByInverseViewMatrix(normalView, viewMatrix);
    vec3 tangent = vec3(outward.z, 0.0, -outward.x);
    vec3 reflected = reflect(-worldView, outward);
    float facing = saturate(dot(viewDir, normalView));
    float glancing = pow(1.0 - facing, 3.0);
    vec2 local = vec2((p.x - 0.5) / w, 2.0 * (p.y - bottom) / (top - bottom) - 1.0);
    vec3 incoming = vec3(-dot(tangent, worldView), -worldView.y * 0.74, max(0.01, facing));
    vec3 glazing = vec3(0.034,0.052,0.064);
    if (aa < 0.12 && pane > 0.0) {
      vec3 interior = cityRoom(local, incoming, room, ground > 0.0, fine);
      glazing = mix(glazing, interior, (1.0 - smoothstep(0.065, 0.12, aa)) * (curtain ? 0.46 : 0.85));
    }
    if (curtain) glazing = mix(glazing, base, 0.19);
    float mullion = !curtain ? cityBand(p.x - 0.5, 0.012, pixel.x * 0.5) : 0.0;
    float horizontal = modern ? 0.0 : cityBand(p.y - 0.62, 0.012, pixel.y * 0.5);
    pane *= 1.0 - max(mullion, horizontal) * fine;
    vec3 frameColor = modern || rnd > 0.65 ? metal : stone * 0.68;
    if (kind == 8.0) frameColor = stone * 0.68;
    if (kind == 9.0) frameColor = metal * 0.32;
    if (!modern) {
      // Head and deep reveal on the sunward edge of the opening.
      base *= 1.0 - 0.32 * surround * cityBand(p.y - top - 0.031, 0.022, aa);
    }
    vec3 wall = base;
    base = mix(base, frameColor, opening);
    float shade = 0.44 + 0.56 * smoothstep(0.0, 0.094, min(p.x - 0.5 + w, top - p.y));
    base = mix(base, glazing * shade, pane);
    float lamp = step(0.942, room);
    vec3 lit = cityReflection(reflected, room, glancing, curtain)
             + vec3(0.21, 0.106, 0.044) * lamp;
    if (kind == 9.0) lit *= vec3(0.52,0.59,0.66);
    float fade = smoothstep(0.18, 0.49, aa);
    if (uDusk) {
      // Softer cobalt reflection. Tint behind blinds, with a warmer pool
      // lower down in the arcades. Limit contrast before subpixel sampling.
      lit *= vec3(.26,.34,.54);
      float occupied = smoothstep(modern ? .84 : .76, .93, sharedTint);
      if (arcade) occupied = .48 + .5*sharedTint;
      if (entry) occupied = max(occupied, .58);
      float ceiling = smoothstep(.16,.76,p.y);
      float level = (.13 + .22*room) * (.62 + .61*ceiling);
      vec3 bulb = modern ? vec3(.83,.58,.34) : vec3(1.,.51,.19);
      if (arcade) level *= 1.56;
      lit += bulb * level * occupied * (1. - .62*glancing) * (1. - smoothstep(.14,.43,aa));
    }
    base = mix(base, mix(wall, glazing, modern ? 0.61 : 0.26), fade) * ao;
    base *= 1.0 - 0.33 * (1.0 - smoothstep(0.0, 0.18, cornice));
    glow += lit * mix(pane, modern ? 0.58 : 0.2, fade) * ao;
  }
`

export function createFacadeMaterial(shadows: DataTexture, dusk: Uniform<boolean>) {
  const material = new MeshLambertMaterial({ vertexColors: true })
  material.name = 'Rhein · Fassaden und Dächer'
  // Preserve the host scene's lighting, shadow, fog, output colour space and ACES pipeline.
  material.onBeforeCompile = shader => {
    shader.uniforms.uDusk = dusk
    shader.uniforms.cityShadows = { value: shadows }
    shader.vertexShader = varying + `
      attribute float skyAccess;
      attribute float roofLine;
      attribute vec4 facade;
      attribute vec2 frontUV;
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ncityUV = uv; cityFace = facade; cityAO = skyAccess; cityRoof = roofLine; cityShadowUV = frontUV;',
    )
    shader.fragmentShader = varying + 'uniform sampler2D cityShadows;\n' + shader.fragmentShader
      .replace('void main() {', surfaces + '\nvoid main() {')
      .replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        #if NUM_DIR_LIGHTS > 0
          if (cityShadowUV.x > 0.0) {
            vec3 sun = transformDirectionByInverseViewMatrix(directionalLights[0].direction, viewMatrix);
            float alignment = smoothstep(0.82, 0.98, dot(sun, normalize(vec3(-0.8, 0.6, 0.6))));
            float baked = texture2D(cityShadows, cityShadowUV).r;
            reflectedLight.directDiffuse *= mix(1.0, baked, 0.85 * alignment);
          }
        #endif
      `)
      .replace('#include <opaque_fragment>', `
        outgoingLight *= mix(vec3(0.27,0.31,0.36), vec3(1.0), cityAO);
        #include <opaque_fragment>
      `)
      .replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\ncitySurface(diffuseColor.rgb, totalEmissiveRadiance, normal);')
  }
  return material
}
