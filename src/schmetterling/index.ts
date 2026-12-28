import { DoubleSide, Group, Mesh, MeshLambertMaterial } from 'three'
import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { bank, span } from './bank'
import { leafMaterial, leafUV } from './leaves'
import { forecourt, weld } from './forecourt'
import { avenue, park } from './park'
import { site, type Ground } from './site'
import { terrace } from './terrace'

export { treeExclusions } from './site'

function finishes() {
  const dusk = { value: 0 }
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  material.userData.roadLight = 'figure'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.squareDusk = dusk
    shader.vertexShader =
      'attribute vec3 surface; varying vec3 finishUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n finishUV = surface;',
      )
    shader.fragmentShader =
      `varying vec3 finishUV; uniform float squareDusk;
        float grainAt(vec2 p) {
          vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float grain(vec2 p) {
          vec2 cell = floor(p), f = fract(p);
          f = f*f*(3. - 2.*f);
          return mix(mix(grainAt(cell), grainAt(cell + vec2(1,0)), f.x),
            mix(grainAt(cell + vec2(0,1)), grainAt(cell + 1.), f.x), f.y);
        }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 st = finishUV.xy;
        float footprint = max(fwidth(st.x), fwidth(st.y));
        if(finishUV.z > .5 && finishUV.z < 2.5) {
          bool wood = finishUV.z > 1.5;
          float line = wood ? st.y + .008*sin(st.x*14.) : st.x;
          float wear = sin(33.*line + 1.3*sin(174.*line)) + .7*cos(123.*line);
          float detail = 1. - smoothstep(.003,.032,fwidth(line));
          diffuseColor.rgb *= .93 + .098*detail*wear;
          if (!wood) {
            float run = cos(st.x*28.) + .42*sin(st.x*64.);
            diffuseColor.rgb *= .8 + .35*smoothstep(.25,1.38,st.y+run*.27);
          }
        }
        if (finishUV.z > 4.5) {
          float close = 1. - smoothstep(.012,.055,footprint);
          float blade = grain(st*41.)*.62 + grain(st*17.)*.38;
          diffuseColor.rgb *= .84 + .32*grain(st*1.7);
          diffuseColor.rgb *= 1. + close*(blade - .5)*.85;
          float litter = smoothstep(.77,.84,grain(st*12. + 31.)) * grain(st*.9 + 7.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.105,.045), close*litter*.8);
        }
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        if (finishUV.z > 2.5 && finishUV.z < 3.5)
          totalEmissiveRadiance += squareDusk * vec3(3.2,1.55,.47);
        if (finishUV.z > 3.5 && finishUV.z < 4.5)
          totalEmissiveRadiance += squareDusk * vec3(.057,.044,.014);
        if (finishUV.z > .5 && finishUV.z < 1.5)
          totalEmissiveRadiance += squareDusk * diffuseColor.rgb * vec3(.095,.12,.19);
      `,
        )
  }
  return { material, dusk }
}

export function createSchmetterling(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Berlin · Schmetterlingsplatz'
  const { material, dusk } = finishes()
  const pendants: XYZ[] = []
  const foliage = leafMaterial()
  const tiles = [
    [-146, 45],
    [45, 175],
    [175, 308],
  ].flatMap(([start, end]) => {
    const patch = site(course, ground, start)
    bank(patch, start, end)
    if (start < 0) {
      span(patch)
      pendants.push(...terrace(patch))
      park(patch)
    }
    avenue(patch, start, end)
    return [patch.body, patch.leaves].map((batch) => {
      const green = batch === patch.leaves
      const { geometry, counts } = batch.build()
      if (green) leafUV(geometry, counts)
      const mesh = new Mesh(geometry, green ? foliage : material)
      mesh.name = (green ? 'Gehölzsaum · ' : 'Schmetterlingsplatz · ') + start
      mesh.matrixAutoUpdate = false
      root.add(mesh)
      const { center, radius } = geometry.boundingSphere!
      return { mesh, counts, center, radius, green, reach: green ? 190 : 280 }
    })
  })
  // The forecourt has its own short range. Beyond it, the draw count and
  // the shadow pass are the same as without these details.
  const entry = site(course, ground, -36)
  forecourt(entry, course)
  const { geometry, counts } = entry.body.build()
  weld(geometry)
  const place = new Mesh(geometry, material)
  place.name = 'Schmetterlingsplatz · Vorplatz'
  place.matrixAutoUpdate = false
  root.add(place)
  const { center, radius } = geometry.boundingSphere!
  tiles.push({ mesh: place, counts, center, radius, green: false, reach: 82 })
  function update(x: number, z: number) {
    root.visible = false
    for (const { mesh, counts, center, radius, green, reach } of tiles) {
      const d = Math.hypot(center.x - x, center.z - z) - radius
      // The shoots have dissolved before any of these limits, see leaves.ts.
      mesh.visible = d < reach
      if (!mesh.visible) continue
      root.visible = true
      mesh.geometry.setDrawRange(0, counts[d < 43 ? 2 : d < 108 ? 1 : 0])
      mesh.receiveShadow = d < 94
      mesh.castShadow = !green && d < 52
    }
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    pendants,
    update,
    setDusk(enabled) {
      dusk.value = Number(enabled)
    },
    dispose() {
      tiles.length = 0
      disposeGroup(root)
    },
  }
}
