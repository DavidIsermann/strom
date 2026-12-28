import { Matrix4, type MeshStandardMaterial, Vector2 } from 'three'
import { evening } from './fabric'

type Landmark = 'remigius' | 'basilica' | 'palace' | 'mill'

// All distances below are in the modeller's frame. Keeping it relative to
// each actual foundation also works with the fallback terrain.
const varying = 'varying vec3 vTown;\n'
const effects = /* glsl */ `
  uniform bool townDusk;
  uniform vec2 cyclist;

  // Narrow at the foot of the wall, softer towards the coping.
  float graze(float lateral, float y, float width, float height) {
    float r = lateral / (width + max(y,0.) * .21);
    float falloff = max(0.,1. - r*r);
    return falloff*falloff * smoothstep(-.4,1.8,y) * (1.-smoothstep(2.,height,y));
  }

  float masonryLight(int site, vec3 p) {
    if (site == ${evening.remigius}) {
      // Only the west tower clears the dike on the Schwarzbach approach.
      float tower = 1.-smoothstep(3.,4.,max(abs(p.x-2.78),abs(p.z)));
      return tower * (.1 + .69*smoothstep(5.,14.,p.y)) * (1.-smoothstep(17.,19.,p.y));
    }
    if (site == ${evening.basilica}) {
      // Paired west portal jambs, the high nave and the north cloister.
      float west = graze(abs(p.z)-2.65,p.y,2.4,21.) * (1.-smoothstep(0.,3.,abs(p.x)));
      float arcade = graze(mod(p.x-1.74,4.36)-2.18,p.y,1.3,7.)
        * smoothstep(13.,15.,-p.z);
      float nave = graze(mod(p.x,10.)-5.,p.y-6.,2.8,17.) * (1.-smoothstep(25.,28.,p.x));
      return .55*west + .48*arcade + .34*nave;
    }
    if (site == ${evening.palace}) {
      // North pier and gate first. On turning the corner the light rakes
      // the basalt between the slits, never filling the open archways.
      float north = (graze(p.z+9.2,p.y,2.9,17.) + graze(p.z+2.6,p.y,3.8,15.))
        * (1.-smoothstep(.7,3.,abs(p.x)));
      float bank = (graze(p.x-5.,p.y,3.5,15.) + graze(p.x-18.5,p.y,3.1,14.) +
                    graze(p.x-30.,p.y,2.9,13.) + graze(p.x-43.,p.y,4.,16.))
        * (1.-smoothstep(.1,2.6,abs(p.z)));
      return 1.06*north + .77*bank;
    }
    // The mill has a brick base and a dark shingled cap.
    return .41 * graze(p.x+2.4,p.y,3.,14.) * (1.-smoothstep(5.3,6.,abs(p.z)));
  }
`

const tint = /* glsl */ `
  if (townDusk) {
    int style = int(vMasonry.w+.5);
    vec3 warm = vec3(1.,.55,.235);
    if (style >= ${evening.remigius} && style <= ${evening.mill}) {
      outgoingLight += diffuseColor.rgb * vec3(1.,.64,.35) * masonryLight(style,vTown);
    } else if (style == ${evening.room} || style == ${evening.inn}) {
      vec2 pane = vMasonry.xy;
      float edge = min(pane.x,1.-pane.x);
      float light = (.44+.56*smoothstep(.04,.25,edge)) * (.5+.5*pane.y);
      float curtains = 1.-smoothstep(.12,.22,edge);
      light *= 1. - curtains*(.19+.13*cos(pane.x*107.));
      vec3 colour = style == ${evening.room} ? vec3(.51,.32,.16) : vec3(1.16,.52,.163);
      outgoingLight = outgoingLight*.61 + colour*light;
    } else if (style == ${evening.archGlass}) {
      outgoingLight = outgoingLight*.38 + warm*.24;
    } else if (style == ${evening.clerestory}) {
      // St. Suitbertus: cobalt middle, pale arched border. Dimensions and
      // spacing follow the seven high windows in aisle() on either side.
      vec2 glass = vec2(mod(vTown.x-12.3+1.675,3.35)-1.675,vTown.y-10.29);
      float r = length(vec2(glass.x,max(0.,glass.y-2.68)));
      float band = smoothstep(.34,.48,r) * (1.-smoothstep(.59,.68,r));
      vec3 blue = vec3(.03,.049,.138);
      outgoingLight = outgoingLight*.25 + mix(blue,warm*.46,band);
    } else if (style == ${evening.quatrefoil}) {
      // Short fragments of ruby and blue between the dark leading.
      vec2 glass = cos(vMasonry.xy * vec2(89.,71.));
      vec3 colour = mix(vec3(.016,.038,.105),vec3(.143,.025,.02),smoothstep(-1.,.6,glass.x));
      outgoingLight = outgoingLight*.45 + colour*(.65+.35*glass.y);
    } else if (style == ${evening.lantern}) {
      outgoingLight += warm*1.03;
    } else if (style == ${evening.reflector}) {
      vec2 toBike = cyclist - (cameraPosition - vViewPosition*mat3(viewMatrix)).xz;
      float d = length(toBike);
      vec2 face = (normal*mat3(viewMatrix)).xz;
      float incidence = dot(face,toBike) / max(d,.01);
      float beam = smoothstep(.83,.98,incidence) * (1.-smoothstep(10.,23.,d));
      outgoingLight += diffuseColor.rgb * beam * 1.7;
    } else if (style == ${evening.canopy}) {
      outgoingLight += diffuseColor.rgb * warm * .17;
    } else if (style == ${evening.table}) {
      outgoingLight += diffuseColor.rgb * vec3(.29,.21,.15);
    } else if (vMasonry.z > 3.5) {
      outgoingLight *= .58;
    }
  }
`

/** Extend only the old-town instance of the shared masonry shader. */
export function townLighting(material: MeshStandardMaterial) {
  const townDusk = { value: false }
  const cyclist = { value: new Vector2() }
  const frames = Array.from({ length: 4 }, () => new Matrix4())
  const masonry = material.onBeforeCompile
  material.userData.roadLight = true
  material.onBeforeCompile = function (shader, renderer) {
    masonry.call(this, shader, renderer)
    Object.assign(shader.uniforms, { townDusk, cyclist, townFrames: { value: frames } })
    shader.vertexShader =
      varying +
      'uniform mat4 townFrames[4];\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        int site = int(floor(finish/8.));
        if (site == ${evening.clerestory}) site = ${evening.basilica};
        vTown = vec3(0.);
        if (site >= 1 && site <= 4) vTown = (townFrames[site-1] * vec4(position,1.)).xyz;`,
      )
    shader.fragmentShader =
      varying +
      effects +
      shader.fragmentShader.replace('#include <opaque_fragment>', tint + '\n#include <opaque_fragment>')
  }
  return {
    foundation(style: Landmark, x: number, y: number, z: number, angle: number) {
      const site = evening[style]
      frames[site - 1].makeRotationY(-angle).setPosition(x, y, z).invert()
      return site
    },
    setDusk(enabled: boolean) {
      townDusk.value = enabled
    },
    update(x: number, z: number) {
      cyclist.value.set(x, z)
    },
  }
}
