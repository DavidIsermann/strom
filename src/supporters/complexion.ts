import { Vector3, type BufferGeometry, type Material } from 'three'
import { bone, jointCount } from '../promenade-people/rig'
import { fabric } from '../promenade-people/wardrobe'

// The shirt and the cropped RHP1 neck overlap. Give both surfaces a common
// radial normal and albedo in that band, including when the head is tilted.
export function blendCollar(model: BufferGeometry) {
  const { position, normal, color, figureJoints } = model.attributes
  const radial = new Vector3()
  for (let i = 0; i < position.count; i++) {
    if (figureJoints.getX(i) !== bone.spine || figureJoints.getY(i) !== bone.head) continue
    radial.set(position.getX(i), -0.003, position.getZ(i) + 0.022).normalize()
    normal.setXYZ(i, radial.x, radial.y, radial.z)
    const light = figureJoints.getZ(i) === 0 ? 0.61 : 0.84
    color.setXYZ(i, light, light, light)
  }
}

// The common portrait uses vSkin.a for the collar gradient. Only the kit
// number is flat across a triangle. Its RGB skin comes from the portrait.
const attributes = /* glsl */ `
  varying vec3 vBind;
  flat varying float vFanKit;
  flat varying vec3 vHair;
`
const neck = /* glsl */ `
  vBind = vec3(position.xy, -position.z);
  vFanKit = texelFetch(crowd, ivec2(${jointCount * 3 + fabric.skin},int(actor.x)),0).a;
  vHair = locks;
  if (region.x < .5 && position.y < .56) {
    vec3 radial = normalize(vec3(position.x,-.003,position.z+.022));
    float seam = (1.-smoothstep(.525,.56,position.y)) * smoothstep(-.11,-.085,position.z);
    objectNormal = mix(objectNormal, vec4(radial,0.)*pose, seam);
  }
  #include <defaultnormal_vertex>
`
// Bind-space pigment moves with the expression, stays flush from the side
// and adds no transparent geometry. The fourth skin channel selects the kit.
const paint = /* glsl */ `
  #include <color_fragment>
  vec2 pixel=fwidth(vBind.xy);
  if (vFeature.x < .5) {
    float x=abs(vBind.x);
    float y=vBind.y;
    float d=vBind.z;
    float seam=(1.-smoothstep(.525,.56,y))*(1.-smoothstep(.085,.11,d));
    diffuseColor.rgb=mix(diffuseColor.rgb, vSkin.rgb*.84, seam);
    if (vFanKit > 1.5 && y<.64 && d>.024) {
      // A short beard around the jaw, clear of the lips and ears.
      float edge=.563+.047*smoothstep(.018,.074,x);
      float beard=(1.-smoothstep(edge-.005,edge+.004,y))*
        smoothstep(.028,.062,d)*smoothstep(.52,.546,y);
      float grain=fract(52.982*fract(dot(floor(vBind*1320.),vec3(.067,.0058,.033))));
      beard*=.65+.25*(grain-.5)*(1.-smoothstep(.0008,.002,length(pixel)));
      diffuseColor.rgb=mix(diffuseColor.rgb, vHair*.55, beard);
    }
    if (mod(vFanKit,2.)>.5 && d>.079) {
      float u=x-.047;
      float v=y-.619-.23*u;
      float aa=max(.0006, .6*(pixel.y+.23*pixel.x));
      float coverage=(1.-smoothstep(.012,.015+aa,abs(u)))*
        (1.-smoothstep(.006,.007+aa,abs(v)));
      vec3 stripe=mix(vec3(.94,.89,.76),vec3(.69,.005,.019),smoothstep(-aa,aa,v));
      diffuseColor.rgb=mix(diffuseColor.rgb, stripe, coverage*.91);
    }
  }
`

// Fit two fringes above the eyes and tuck the lower edge of the cropped
// curls into the nape. Apply the same adjustment to the shadow caster.
const hair = /* glsl */ `
  if (region.x>2.5) {
    vec3 shift=vec3(0.);
    if (haircut==5 || haircut==7) {
      float front=smoothstep(.083,.121,-position.z)*(1.-smoothstep(.046,.079,abs(position.x)));
      shift.y=.94*front*max(0.,.705-.51*abs(position.x)-position.y);
    } else if (haircut==4) {
      float edge=(1.-smoothstep(.624,.663,position.y))*smoothstep(.016,.061,position.z);
      shift.yz=vec2(-.017,-.032)*edge;
    }
    transformed+=vec4(shift,0.)*pose;
  }
  #include <project_vertex>
`

export function matchDay(material: Material, depth: Material, id: number) {
  for (const pass of [material, depth]) {
    const compile = pass.onBeforeCompile
    pass.onBeforeCompile = (shader, renderer) => {
      compile.call(pass, shader, renderer)
      shader.uniforms.haircut = { value: id }
      shader.vertexShader =
        'uniform int haircut;\n' + shader.vertexShader.replace('#include <project_vertex>', hair)
      if (pass === depth) return
      shader.vertexShader =
        attributes + shader.vertexShader.replace('#include <defaultnormal_vertex>', neck)
      shader.fragmentShader =
        attributes + shader.fragmentShader.replace('#include <color_fragment>', paint)
    }
    pass.customProgramCacheKey = () => 'fan-portraits-v2'
  }
}
