import { DoubleSide, MeshStandardMaterial, type Texture } from 'three'

// Treetops and sky above the forest road, read in world space. The scene
// environment still contributes; this adds the crisp edge polished sheet needs.
const grove = /*glsl*/ `
  uniform float busDusk;
  varying float vFinish;
  vec3 grove(vec3 r) {
    float crown = .34+.10*sin(9.*r.z+5.*r.x)+.045*sin(27.*r.z-19.*r.x);
    float sky = smoothstep(crown-.09,crown+.09,r.y);
    float trunks = .75+.25*sin(41.*atan(r.x,r.z));
    vec3 wood = mix(vec3(.021,.024,.018),vec3(.055,.071,.038),smoothstep(-.05,.3,r.y))*trunks;
    vec3 road = vec3(.052,.052,.05);
    vec3 low = mix(road,wood,smoothstep(-.12,.03,r.y));
    return mix(low,mix(vec3(.46,.56,.64),vec3(.23,.36,.52),max(0.,r.y)),sky)*(1.-.9*busDusk);
  }
  vec3 mirrorRay(vec3 n) {
    return reflect(-normalize(vViewPosition),n)*mat3(viewMatrix);
  }
  float grazing(vec3 n) {
    float a = 1.-clamp(dot(normalize(vViewPosition),n),0.,1.);
    float b = a*a;
    return b*b*a;
  }
`

type Program = Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
function vertex(shader: Program) {
  shader.vertexShader =
    'attribute float finish; varying float vFinish;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vFinish = finish;',
    )
}

export type Dusk = { value: number }

/** Paint, rubber, metal, lamps, cabin and signs share one opaque program. */
export function coachMaterial(dusk: Dusk, map: Texture | null) {
  const material = new MeshStandardMaterial({ vertexColors: true, map, side: DoubleSide })
  material.name = 'Traditionsbus · Lack und Innenraum'
  // Street lamps and the rider's front light reach the bus as a figure.
  material.userData.roadLight = 'figure'
  material.customProgramCacheKey = () => 'traditionsbus-coach-1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.busDusk = dusk
    vertex(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + grove)
      .replace(
        '#include <roughnessmap_fragment>',
        `
          int coat = int(vFinish+.5);
          bool inside = coat==3 || (!gl_FrontFacing && coat<=1);
          float roughnessFactor = inside ? .82 : coat==1 ? .34 : coat==2 ? .22 : coat>=4 && coat<=6 ? .2 : .78;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = coat==2 ? .88 : coat==1 && !inside ? .04 : 0.;',
      )
      .replace(
        '#include <opaque_fragment>',
        `
          float edge = grazing(normal);
          if (coat==1 && !inside) outgoingLight += grove(mirrorRay(normal))*(.05+.55*edge);
          else if (coat==2) outgoingLight += diffuseColor.rgb*grove(mirrorRay(normal))*(.5+.5*edge);
          else if (coat>=4 && coat<=6) outgoingLight += grove(mirrorRay(normal))*(.09+.6*edge);
          // Warm fluorescent light stays inside. Exterior sheet remains dark.
          if (inside) outgoingLight += busDusk*diffuseColor.rgb*vec3(.60,.50,.34);
          if (coat==4) outgoingLight += busDusk*vec3(3.6,3.05,2.05);
          if (coat==5) outgoingLight += busDusk*vec3(1.5,.045,.014);
          if (coat==7) outgoingLight += (.05+.82*busDusk)*diffuseColor.rgb*vec3(1.,.9,.68);
          if (coat==8) outgoingLight += diffuseColor.rgb*(.12+1.7*busDusk);
          #include <opaque_fragment>`,
      )
  }
  return material
}

/** One transparent draw holds all panes and the two additive lamp halos. */
export function glassMaterial(dusk: Dusk) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    roughness: 0.08,
    metalness: 0,
  })
  material.name = 'Traditionsbus · Glas'
  material.customProgramCacheKey = () => 'traditionsbus-glass-1'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.busDusk = dusk
    vertex(shader)
    shader.vertexShader =
      'varying vec2 vDisc;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vDisc = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDisc;\n' + grove)
      .replace(
        '#include <opaque_fragment>',
        `
          float glow = 0.;
          if (vFinish>8.5) {
            float r = length(vDisc-.5)*2.;
            float facing = clamp(dot(normalize(vViewPosition),normal),0.,1.);
            glow = max(0.,1.-r);
            glow *= glow*glow*busDusk*smoothstep(.12,.75,facing);
            outgoingLight = vec3(1.55,1.22,.78);
            diffuseColor.a = 1.;
          } else {
            // The body colour of a pane is a dim green tint. Clear at normal
            // incidence, it mirrors sky and trees towards grazing angles.
            float edge = grazing(normal);
            float mirror = .075+.86*edge;
            vec3 seen = grove(mirrorRay(normal));
            outgoingLight = vec3(.012,.017,.016)*(1.-busDusk) + totalSpecular*.6;
            diffuseColor.a = mix(.2,.93,edge);
            outgoingLight += seen*mirror/diffuseColor.a;
          }
          #include <opaque_fragment>`,
      )
      .replace(
        '#include <premultiplied_alpha_fragment>',
        `
          if (vFinish>8.5) gl_FragColor = vec4(gl_FragColor.rgb*glow,0.);
          else gl_FragColor.rgb *= gl_FragColor.a;`,
      )
  }
  return material
}
