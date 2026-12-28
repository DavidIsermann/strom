import { DoubleSide, MeshStandardMaterial } from 'three'

export const glass = 1,
  silver = 2,
  fabric = 3,
  steel = 4,
  light = 5,
  banner = 6,
  foyer = 7,
  sign = 8,
  paving = 9,
  concrete = 10,
  soffit = 11

// Preserve the scene environment, fog and ACES. The glass is opaque, with the
// lights and escalators displaced behind its plane instead of a second pass.
export function finish() {
  const dusk = { value: false }
  const time = { value: 0 }
  const material = new MeshStandardMaterial({ side: DoubleSide, vertexColors: true, roughness: 0.72 })
  material.name = 'Messe West · Glas, Stahl und Gewebe'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mwDusk = dusk
    shader.uniforms.mwTime = time
    const common = 'varying vec3 mw; varying vec3 mwPoint; uniform float mwTime;\n'
    shader.vertexShader =
      common +
      'attribute vec3 surface;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      mw = surface; mwPoint = position;
      if (surface.z == ${banner}.) {
        float wind = 4.7 * surface.x - mwTime * 2.8 + position.x * .5 + position.y * .57;
        transformed.z += surface.x * (.13 * sin(wind) + .043 * sin(wind * 2.));
        transformed.y += surface.x * (.04 * sin(wind * .87) - .08);
      }`,
      )
    shader.fragmentShader =
      common +
      /* glsl */ `
      uniform bool mwDusk;
      float joint(float x, float period, float width) {
        float px = max(.001, fwidth(x));
        float distanceToJoint = abs(fract(x / period + .5) - .5) * period;
        float coverage = clamp((width * .5 - distanceToJoint) / px + .5, 0., 1.);
        return mix(coverage * min(1.,width / px), width / period, smoothstep(.31, .88, px / period));
      }
      float panel(vec2 p) {
        vec3 h = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
        h += dot(h,h.yzx + 33.33);
        return fract((h.x + h.y) * h.z);
      }
      // Sun entering the colonnade of the stand. Trace the ray to the lintel,
      // to the nearest columns and, beside the tip, through the open gable.
      float arcade(vec3 p, vec3 l, float blur) {
        if (p.z > 4.97) return 1.;
        if (l.x > .01) {
          vec3 e = p + l * max(0., (119.9 - p.x) / l.x);
          if (e.z < 4.38) return smoothstep(-blur, blur, 4.21 + .7 * (e.z - 1.7) - e.y) * step(1.7, e.z);
        }
        if (l.z < .02) return 0.;
        vec3 a = p + l * max(0., (4.38 - p.z) / l.z), b = p + l * ((5. - p.z) / l.z);
        float opening = 1. - smoothstep(6.15 - blur, 6.15 + blur, b.y);
        if (p.z > 4.37) return opening;
        float x = .5 * (a.x + b.x), half_ = .275 + .5 * abs(b.x - a.x);
        float bay = x > -11.6 ? (120. - x) / 3.988 : x > -36.5 ? (-11.6 - x) / 4.15 : (-36.5 - x) / 3.976;
        float d = abs(fract(bay + .5) - .5) * 3.99;
        return opening * smoothstep(half_ - blur, half_ + blur, d);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      if (abs(mw.z - ${glass}.) < .1 || abs(mw.z - ${foyer}.) < .1) roughnessFactor = .27;
      if (abs(mw.z - ${silver}.) < .1) roughnessFactor = .47;`,
        )
        .replace(
          '#include <lights_fragment_end>',
          /* glsl */ `#include <lights_fragment_end>
      if (abs(mw.z - ${soffit}.) < .1) {
        float blur = .05 + .5 * length(fwidth(mwPoint));
        #if NUM_DIR_LIGHTS > 0
          vec3 ray = transformDirectionByInverseViewMatrix(directionalLights[0].direction, viewMatrix);
          // Axes of the stand in the world, from its yaw of -2.229 rad.
          float sun = arcade(mwPoint, vec3(dot(ray.xz,vec2(-.6117,.7911)), ray.y,
            dot(ray.xz,vec2(-.7911,-.6117))), blur);
          reflectedLight.directDiffuse *= sun;
          reflectedLight.directSpecular *= sun;
        #endif
        float recess = clamp((5. - mwPoint.z) / 3.3, 0., 1.);
        float enclosed = recess * (.32 + .42 * smoothstep(.4,5.8,mwPoint.y));
        reflectedLight.indirectDiffuse *= 1. - enclosed;
        reflectedLight.indirectSpecular *= 1. - enclosed;
      }`,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
      vec2 uvM = mw.xy;
      float mode = mw.z;
      if (abs(mode - ${glass}.) < .1 || abs(mode - ${foyer}.) < .1) {
        vec3 v = normalize(vViewPosition);
        vec3 up = mat3(viewMatrix) * vec3(0.,1.,0.);
        float nv = max(.14, abs(dot(v,normal)));
        vec2 inner = uvM - 3.2 * vec2(dot(v,cross(up,normal)), dot(v,up)) / nv;
        vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-v, normal), viewMatrix);
        float sky = smoothstep(-.018,.075,reflected.y + .023 * sin(reflected.z * 68.));
        float room = panel(floor(inner / vec2(6.,3.55)));
        float shade = panel(floor(uvM / vec2(2.,3.55)));
        float post = joint(inner.x,7.5,.43);
        float frame = max(joint(uvM.x,2.,.075),joint(uvM.y,3.55,.099));
        float ceiling = joint(inner.y - 3.12,3.55,.27) * joint(inner.x,3.75,2.1);
        float base = joint(inner.y - .38,3.55,.72);
        float flight = 0.;
        if (mode > 6.) {
          float stair = inner.y - abs(fract(inner.x / 34.) - .5) * 9.3;
          flight = joint(stair, 32., 1.16) + .5 * joint(stair - 1.28, 32., .13);
        }
        vec3 mirror = mix(vec3(.015,.028,.026),vec3(.29,.48,.62),sky);
        outgoingLight = outgoingLight * (.31 + .28 * shade) +
          mirror * (.19 + .56 * pow(1. - nv, 3.)) * (.68 + .46 * shade);
        if (mwDusk) {
          vec3 warmth = mix(vec3(1.,.51,.18),vec3(.94,.84,.59),room);
          outgoingLight = outgoingLight * .34 + warmth * (.105 + .38 * room + .92 * ceiling) *
            (1. - .43 * base) * (.61 + .39 * shade);
        }
        outgoingLight *= (1. - .54 * post) * (1. - .77 * flight) * (1. - .72 * frame);
      } else if (abs(mode - ${silver}.) < .1) {
        // Corrugated aluminium at hub27.
        outgoingLight *= .83 + .055*panel(vec2(floor(uvM.x / 3.39), 0.)) + .18 * joint(uvM.x,.226,.083) - .32 * joint(uvM.x+.061,.226,.041)
          - .17 * joint(uvM.x,2.26,.055);
      } else if (abs(mode - ${fabric}.) < .1) {
        // Vertical seams and the slight sag of the suspended textile membrane.
        float fold = cos(uvM.x * 2.0944);
        outgoingLight *= .82 + .05 * fold + .185 * joint(uvM.x,3.,.073)
          - .18 * joint(uvM.x-.092,3.,.08) + .087 * smoothstep(0.,11.,uvM.y);
        if (mwDusk) outgoingLight += vec3(.026,.05,.106) * (.7 + .13 * fold);
      } else if (abs(mode - ${banner}.) < .1) {
        outgoingLight *= .93 + .25 * sin(uvM.x * 4.7 - mwTime * 2.8 + uvM.y * .57);
      } else if (abs(mode - ${paving}.) < .1) {
        vec2 st = mwPoint.xz;
        float band = max(joint(st.x,6.,.24),joint(st.y,6.,.24));
        float crack = max(joint(st.x,.75,.019),joint(st.y,.50,.017));
        float grain = panel(floor(st / vec2(.75,.5))) - .5;
        outgoingLight *= .98 - .26 * band - .23 * crack + .071 * grain *
          (1. - smoothstep(.16,.66,length(fwidth(st))));
      } else if (abs(mode - ${concrete}.) < .1) {
        float seam = max(joint(uvM.x,2.4,.036),joint(uvM.y,1.2,.032));
        outgoingLight *= (.93 - .19 * seam + .065 * panel(floor(uvM / vec2(2.4,1.2)))) *
          (.68 + .32 * smoothstep(0.,1.5,mwPoint.y));
      } else if (abs(mode - ${soffit}.) < .1) {
        // Slightly uneven render on the stand, with rain marks below the eaves.
        float patchy = panel(floor(uvM / vec2(1.33,.61)));
        outgoingLight *= .972 + .05 * patchy * (1. - smoothstep(.2,1.4,length(fwidth(uvM))))
          - .07 * smoothstep(7.9,8.9,mwPoint.y);
        if (mwDusk) outgoingLight += diffuseColor.rgb * vec3(.115,.072,.034) *
          smoothstep(4.9,3.,mwPoint.z) * (1. - smoothstep(.8,5.4,mwPoint.y));
      } else if (mwDusk) {
        if (abs(mode - ${steel}.) < .1) outgoingLight += vec3(.36,.43,.54);
        if (abs(mode - ${light}.) < .1) outgoingLight += vec3(2.05,1.52,.83);
        if (abs(mode - ${sign}.) < .1) outgoingLight += diffuseColor.rgb * 1.62;
      }
      #include <opaque_fragment>`,
        )
  }
  return { material, dusk, time }
}
