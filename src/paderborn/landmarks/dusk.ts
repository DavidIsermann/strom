import type { MeshStandardMaterial } from 'three'
import { evening } from '../../kaiserswerth/fabric'

/** Wash of the stone under floodlights. Free ids beside the shared glass styles. */
export const flood = { dom: 20, gaukirche: 21 } as const

const varying = 'varying float vHeight;\n'

/** Church windows stay dark, parlours are lit. Only the head of the cathedral tower and the
 * octagon of the Gaukirche are floodlit, as on free night photos. No coloured show lights. */
const tint = /* glsl */ `
  if (paderDusk) {
    int style = int(vMasonry.w+.5);
    if (vMasonry.z > 3.5) {
      if (style == ${evening.room}) {
        vec2 pane = vMasonry.xy;
        float edge = min(pane.x,1.-pane.x);
        float light = (.44+.56*smoothstep(.04,.25,edge)) * (.5+.5*pane.y);
        outgoingLight = outgoingLight*.3 + vec3(.72,.38,.13)*light;
      } else outgoingLight *= style == ${evening.archGlass} ? .36 : .4;
    } else if (style == ${flood.dom}) {
      outgoingLight += diffuseColor.rgb * vec3(1.,.66,.36) *
        (.62*smoothstep(46.,58.,vHeight) * (1.-.55*smoothstep(62.,75.,vHeight)));
    } else if (style == ${flood.gaukirche}) {
      outgoingLight += diffuseColor.rgb * vec3(1.,.66,.36) *
        (.42*smoothstep(33.,42.,vHeight) * (1.-.5*smoothstep(46.,52.,vHeight)));
    }
  }
`

export function paderDusk(material: MeshStandardMaterial) {
  const paderDusk = { value: false }
  const masonry = material.onBeforeCompile
  material.userData.roadLight = true
  material.onBeforeCompile = function (shader, renderer) {
    masonry.call(this, shader, renderer)
    shader.uniforms.paderDusk = paderDusk
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vHeight = position.y;',
      )
    shader.fragmentShader =
      varying +
      'uniform bool paderDusk;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', tint + '\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey = () => 'paderborn-landmarks'
  return (enabled: boolean) => {
    paderDusk.value = enabled
  }
}
