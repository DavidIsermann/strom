import { DoubleSide, MeshStandardMaterial, type Texture } from 'three'
import { dining, room, evening } from '../kaiserswerth/fabric'

// Keep the existing Builder finishes (including unit coordinates on room and
// dining glass). Landwege's tile holds the running bond and sawn oak together.
export function farmhouse(map: Texture) {
  const dusk = { value: false }
  const material = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    roughness: 0.81,
  })
  material.name = 'Langst · Feldbrand, Eiche und Sprossenfenster'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.courtyard = { value: map }
    shader.uniforms.evening = dusk
    const varying = 'varying vec3 vHouse;\n'
    shader.vertexShader =
      varying +
      'attribute float finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vHouse=vec3(uv,finish);',
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D courtyard; uniform bool evening;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
        #include <color_fragment>
        vec2 st = vHouse.xy;
        int kind = int(vHouse.z+.5);
        if (kind == 1 || kind == 9 || kind == 17) {
          if (kind != 1) {
            float s = kind == 9 ? .7071 : -.7071;
            st = mat2(.7071,s,-s,.7071)*st;
          }
          vec4 brick = texture2D(courtyard, st*vec2(1.11,1.66));
          // Light joints, darker fired ends and rain streaks.
          float joint = 1.-smoothstep(.26,.435,brick.r);
          diffuseColor.rgb *= max(.28, .99 + 1.87*(brick.r-.5) + .59*(brick.b-.5));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.31,.245,.186),.75*joint);
        } else if (kind == 5 || kind == 6) {
          vec4 grain = texture2D(courtyard, (kind==6 ? st.yx:st)*vec2(1.9,5.));
          diffuseColor.rgb *= .32 + 1.17*grain.a + .28*grain.b;
        }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
        if (kind==4 || kind==${Math.floor(room / 0x1000000)} || kind==${Math.floor(dining / 0x1000000)}) {
          vec3 ray = reflect(-normalize(vViewPosition),normal);
          vec3 sky = transformDirectionByInverseViewMatrix(ray,viewMatrix);
          float horizon = smoothstep(-.08,.14,sky.y+.026*sin(sky.x*38.));
          outgoingLight = .45*outgoingLight + mix(vec3(.016,.03,.021),vec3(.135,.205,.28),horizon)
            * (evening ? .17 : .81);
          if (kind!=4) {
            // Light falls off into the deep reveals. The fabric is behind the
            // crossbars, visible in daylight too. Only selected rooms are lit.
            float edge = min(st.x,1.-st.x);
            float cloth = (1.-smoothstep(.09,.24,edge+.04*st.y))*(.8+.2*cos(st.x*89.));
            if (evening) {
              float shade = (.42+.58*smoothstep(0.,.26,edge))*(.63+.37*st.y);
              float bulb = 1.-smoothstep(.04,.44,length(st-vec2(.33,.63)));
              vec3 warmth = kind==${Math.floor(room / 0x1000000)} ? vec3(.79,.40,.142) : vec3(1.56,.73,.24);
              outgoingLight += warmth * (.86+.62*bulb-.38*cloth)*shade;
            } else outgoingLight += cloth*vec3(.21,.174,.123);
          }
        } else if (evening && kind==${evening.lantern * 8}) {
          outgoingLight += vec3(2.1,1.05,.34);
        }
        #include <opaque_fragment>
      `,
        )
  }
  return { material, dusk }
}
