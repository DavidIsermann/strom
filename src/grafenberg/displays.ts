import { showcase } from '../twin/relief'
import { glazing } from './elevations'

const opal = showcase,
  linen = showcase + 1,
  recess = showcase + 2,
  satin = showcase + 3

// Left endpoint of each Benderstraße facet, in the same order as the ride.
// Finishes are illustrative. Keep the three facets of the corner together.
type Display = { kind: number; trim: number; fascia: number }
const corner = { kind: opal, trim: 0x375955, fascia: 0x52766d }
export const displays = new Map<number, Display>([
  [5473.93, corner],
  [5477.43, corner],
  [5481.39, corner],
  [5479.28, { kind: satin, trim: 0x394550, fascia: 0xc3b9a2 }],
  [5485.1, { kind: linen, trim: 0x75524b, fascia: 0x844c41 }],
  [5493.8, { kind: recess, trim: 0xc9c7bc, fascia: 0x4c6069 }],
  [5505.16, { kind: recess, trim: 0x514b49, fascia: 0xd5c8b3 }],
  [5516.43, { kind: satin, trim: 0x3c5a5c, fascia: 0x4b6269 }],
  [5521.18, { kind: opal, trim: 0x524749, fascia: 0xdad1b9 }],
  [5542.32, { kind: linen, trim: 0x354b53, fascia: 0x486367 }],
  [5538.87, { kind: opal, trim: 0x615347, fascia: 0x805749 }],
  [5550.52, { kind: linen, trim: 0x60645b, fascia: 0xd3cbb6 }],
  [5561.94, { kind: recess, trim: 0x464449, fascia: 0x65474a }],
  [5585.14, { kind: satin, trim: 0x656969, fascia: 0xd9d3c7 }],
  [5610.58, { kind: opal, trim: 0x42605a, fascia: 0x536e61 }],
  [5618.89, { kind: recess, trim: 0x503f3b, fascia: 0xb4946e }],
  [5631.35, { kind: linen, trim: 0x5c6468, fascia: 0x4a5359 }],
  [5719.87, { kind: satin, trim: 0x3f5154, fascia: 0x506061 }],
])

// Relative to one pane height. Fade the interior before the narrow elements
// are subpixel on the oblique approach. Keep the glass and silhouette.
const finePixel = 0.018
const coarsePixel = 0.095
export const displayShader = /* glsl */ `
  ${glazing}
  vec3 displayPane(vec3 normal, vec2 st, vec2 pixel, float kind, vec3 trim, inout vec3 glow) {
    vec3 ray = transformDirectionByInverseViewMatrix(-vViewPosition,viewMatrix);
    vec3 outward = transformNormalByInverseViewMatrix(normal,viewMatrix);
    float facing = clamp(-dot(ray,outward),.025,1.);
    vec2 slope = vec2(dot(ray,vec3(outward.z,0.,-outward.x)),ray.y);
    float room = fract(vSurface.z);
    float aspect = vMapUv.y/(1.-vMapUv.y);
    vec2 size = vec2(aspect,1.);
    vec2 aa = .55*pixel*size;
    float footprint = max(aa.x,aa.y);
    float fine = 1.-smoothstep(${finePixel},${coarsePixel},footprint);
    bool veil = kind==${linen}.;
    bool globe = kind==${opal}.;
    bool frosted = kind==${satin}.;

    // Broad clear lights, narrow verticals or a high fanlight. Size the
    // metalwork in both directions from the same unit, even on the long bays.
    vec2 side = min(st,1.-st)*size;
    float count = ceil(aspect/(veil ? 1.55 : frosted ? .68 : 1.05));
    float bar = (.5-abs(fract(st.x*count)-.5))*aspect/count;
    float frame = max(band(side.x,.021,aa.x),band(side.y,.025,aa.y));
    frame = max(frame,band(bar,.012,aa.x));
    if (globe || frosted) frame = max(frame,band(st.y-(globe ? .82 : .69),.014,aa.y));
    frame = mix(.09,frame,fine);
    float shade = .47+.53*smoothstep(.0,.11,min(1.-st.y,side.x));
    vec3 interior = mix(vec3(.048,.069,.081),trim,.14);
    float light = 0.;
    if (fine>0.) {
      vec2 scale = vec2(3.06,2.4);
      vec3 box = cityRoom((st-.5)*scale,vec3(slope*scale/size,facing),.14,false,fine);
      vec2 p = (st-.5)*size + slope*(.135/max(.19,facing));
      float inBay = band(p.x,.5*aspect,aa.x);
      vec3 colour = mix(vec3(.074,.159,.165),vec3(.39,.25,.165),room);
      if (globe) {
        // Opal glass on a thin flex. The stone plinth sits nearer the pane.
        vec2 q = p-vec2((room-.5)*.51*aspect,.12+.12*room);
        float lamp = band(length(q),.073,footprint);
        box *= 1.-.7*band(q.x,.005,aa.x)*smoothstep(.0,.06,q.y);
        box += vec3(.54,.46,.32)*lamp;
        light = 2.4*lamp + .38*max(0.,1.-length(q)*3.);
        vec2 plinth = (st-.5)*size+slope*(.062/max(.19,facing));
        float block = band(plinth.x+.24-.49*room,.23,aa.x)*band(plinth.y+.41,.18,aa.y);
        box = mix(box,vec3(.26,.235,.19)*(.65+.35*smoothstep(-.28,-.23,plinth.y)),block);
      } else if (veil) {
        // Two fabric drops with a variable opening. Filter the fine folds.
        float gap = abs(p.x-(room-.5)*.46*aspect)-(.13+.24*room);
        float cloth = smoothstep(-aa.x,aa.x,gap)*inBay;
        float folds = 1.+.18*cos(p.x*54.)*(1.-smoothstep(.012,.04,aa.x));
        box = mix(box,mix(colour,vec3(.405,.394,.337),.58)*folds,cloth);
        light = .12*(1.-cloth);
      } else if (frosted) {
        // Satin glass stays fixed to the frame. Only the light moves behind it.
        float film = 1.-smoothstep(.41-aa.y,.41+aa.y,st.y);
        film = max(film,band(st.y-.46,.012,aa.y));
        box = mix(box,vec3(.146,.213,.228)+.18*trim,film*.88);
        light = .12*film;
      } else {
        // Deep, offset colour fields with a wash of light from above.
        float x = p.x-(room-.5)*.58*aspect;
        float field = band(x,aspect*.21,aa.x)*band(p.y,.37,aa.y)*inBay;
        float wash = max(0.,1.-length(vec2(x,.39-p.y))*1.6);
        box = mix(box,colour*(.48+wash),field);
        light = wash*wash*.82;
      }
      interior = mix(interior,box,fine);
    }
    float evening = uDusk ? 1. : 0.;
    #if NUM_DIR_LIGHTS > 0
      vec3 sun = transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
      evening = max(evening,.28*(1.-smoothstep(.16,.29,sun.y)));
    #endif
    vec3 mirrored = cityReflection(reflect(ray,outward),room,pow(1.-facing,3.),false);
    vec3 bulb = frosted ? vec3(.84,.80,.69) : mix(vec3(1.,.51,.25),vec3(1.,.77,.51),room);
    float lit = vMapUv.x*(.055+.945*evening)*(.42+.58*facing);
    glow += (1.-frame)*shade*(mirrored*mix(.81,.15,evening)
      + bulb*lit*(.11+1.85*interior+light*fine));
    return shade*mix(interior,trim,frame);
  }
`
