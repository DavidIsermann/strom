import { DoubleSide, MeshStandardMaterial } from 'three'
import { concourse, foyer, glass, lettering, lightStrip, membrane, roofSteel } from './geometry'

// A single opaque material avoids sorting transparent walls against trees and water.
// Preserve the renderer's sun, environment, fog and tone mapping.
export function cladding() {
  const phase = { value: 0 }
  const dusk = { value: false }
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.76, side: DoubleSide })
  material.name = 'Stockum · Aluminium, Glas, Gewebe'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fanWind = phase
    shader.uniforms.stockumDusk = dusk
    const varying = 'varying vec4 vFinish; varying float vHeight;\n'
    shader.vertexShader =
      varying +
      'attribute vec3 surface; uniform float fanWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Signed distance to the facade plane distinguishes adjacent wings
        // of the CCD, even when they have identical window coordinates.
        vFinish = vec4(surface,dot(position,normal));
        vHeight = position.y;
        if (surface.z == 3.) {
          float flutter = sin(surface.x*5.7 - fanWind + position.x*.45 + position.y*.4);
          transformed.z += surface.x * (.14*flutter + .056*sin(surface.x*8. - 2.*fanWind));
          transformed.y += surface.x * (.033*flutter - .11);
        }`,
      )
    shader.fragmentShader =
      varying +
      `
      uniform bool stockumDusk;
      uniform float fanWind;
      // A filtered periodic joint. Blend to its mean coverage below one pixel.
      float rib(float coord, float spacing, float width) {
        float line = abs(fract(coord / spacing + .5) - .5) * spacing;
        float px = max(.001, fwidth(coord));
        float cover = clamp((width*.5 - line) / px + .5, 0., 1.) * min(1.,width/px);
        return mix(cover, width/spacing, smoothstep(.3, .92, px/spacing));
      }
      float variation(vec2 cell) {
        vec3 p = fract(vec3(cell.xyx) * vec3(.1031,.1030,.0973));
        p += dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      // The aluminium screen sits outboard of the walkways. Resolve the
      // lights behind the stairs and keep the front ribs dark in silhouette.
      vec3 matchLight(vec2 st, vec2 inner, float frame, float nv) {
        float bay = floor(inner.x / 7.2);
        float blind = variation(vec2(bay, 17.));
        float opening = 1. - .86*max(rib(st.x,7.2,.51),rib(st.x,1.8,.14));
        opening *= 1. - .76*frame;
        // The narrow gallery under the roof is still visible over the trees
        // on the return leg. Keep its continuous rhythm at the middle LOD.
        float gallery = rib(inner.y-23.9,40.,2.85);
        float pane = 1. - .83*rib(inner.x,2.4,.24);
        vec3 light = vec3(.54,.77,1.)*gallery*pane*(.21 + .86*blind);
        // Warm kiosks at the foot of the stairs, isolated ceiling lights,
        // red fascia and a softer wash across the backs of the stands.
        float door = rib(inner.y-2.65,40.,4.95);
        float kiosk = variation(vec2(floor(inner.x/3.6), 8.));
        light += vec3(1.,.61,.29)*door*pane*(.06+1.15*kiosk*kiosk);
        float lamp = rib(inner.x-3.6,7.2,1.32)*rib(inner.y-6.1,7.45,.58);
        light += vec3(1.7,1.46,1.25)*lamp*(1.-smoothstep(20.,22.,inner.y))*(.2+.8*kiosk);
        float red = rib(inner.y-10.2,40.,1.34) + .17*rib(inner.y-10.5,40.,5.6);
        float bounce = 1.-smoothstep(0.,13.,abs(inner.y-13.));
        float entrance = smoothstep(.08,.38,variation(vec2(floor(bay*.5), 6.)));
        light += vec3(.91,.018,.009)*red*(.23+.61*entrance);
        light += vec3(.25,.025,.014)*bounce*(.24+.76*blind);
        return light * opening * smoothstep(.1,.68,nv);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        if (abs(vFinish.z-2.) < .1 || abs(vFinish.z-6.) < .1 || abs(vFinish.z-${foyer}.) < .1) roughnessFactor = .34;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec2 st = vFinish.xy;
        float mode = vFinish.z;
        if (mode > .5 && mode < 1.5) {
          // The screen reads as silver at grazing angles. Recessed floor edges,
          // steps and posts shift with the view behind the aluminium tubes.
          vec3 view = normalize(vViewPosition);
          vec3 up = mat3(viewMatrix) * vec3(0.,1.,0.);
          float nv = max(.16,abs(dot(normal,view)));
          vec2 inner = st - 4.8*vec2(dot(view,cross(up,normal)),dot(view,up))/nv;
          if (stockumDusk) inner.y += vHeight-9.-st.y;
          float unit = inner.x / 7.2;
          float deck = rib(inner.y,7.45,.82);
          float post = rib(inner.x,7.2,.64);
          float stair = rib(inner.y + abs(fract(unit*.25)-.5)*14.9,7.45,.83);
          float frame = max(deck,max(post,stair*.62));
          float skin = .59 + .23*frame + .15*rib(st.x,7.2,.8) - .16*rib(st.x,3.6,.17);
          skin += .13*rib(st.y,1.42,.16) - .13*rib(st.x,1.8,.14);
          skin -= .12 * smoothstep(21.,23.,st.y) * (1.-smoothstep(27.,29.,st.y));
          skin += .13*(variation(vec2(floor(st.x/3.6),0.))-.5);
          skin -= .11*rib(st.y,.155,.05) + .09*rib(st.y,7.45,.16);
          skin += .12*smoothstep(23.,31.,st.y) - .20*(1.-smoothstep(0.,4.,st.y));
          outgoingLight = outgoingLight * mix(.94,skin,nv) * vec3(.91,.97,1.09) + vec3(.036,.054,.084)*(1.-nv);
          if (stockumDusk) {
            outgoingLight = outgoingLight*.55 + matchLight(st,inner,frame,nv);
          }
        } else if (abs(mode-${glass}.) < .1 || abs(mode-${foyer}.) < .1) {
          vec3 ray = transformDirectionByInverseViewMatrix(-normalize(vViewPosition),viewMatrix);
          vec3 n = transformDirectionByInverseViewMatrix(normal,viewMatrix);
          vec3 r = reflect(ray,n);
          vec2 cell = floor(st / vec2(2.5,3.25));
          float blind = variation(cell);
          float horizon = .022 + .026*sin(r.z*67.+r.x*29.) + .018*sin(r.x*135.) + .028*blind;
          float sky = smoothstep(horizon-.025,horizon+.04,r.y);
          float shine = .17 + .53*pow(1.-abs(dot(n,ray)),3.);
          outgoingLight = outgoingLight * (.38 + .29*blind) +
             mix(vec3(.028,.039,.037),vec3(.39,.55,.69),sky) * shine;
          float mullion = max(rib(st.x,2.5,.105),rib(st.y,3.25,.13));
          outgoingLight = mix(outgoingLight,vec3(.22,.24,.25),mullion*.78);
          if (stockumDusk) {
            vec2 wing = floor(vec2(vFinish.w,vHeight-st.y)*.41+.23);
            float room = variation(floor(st / vec2(7.5,3.25))+wing);
            float brightness = mode > 3. ? .38+.4*room : .24*smoothstep(.36,.88,room);
            float ceiling = rib(st.y-2.72,3.25,.33);
            float sill = rib(st.y-.36,3.25,.67);
            float interior = (.28+.66*blind+1.05*ceiling)*(1.-.77*sill)*(1.-mullion);
            vec3 tint = mix(vec3(1.,.49,.18),vec3(1.,.79,.55),room);
            outgoingLight = outgoingLight*.59 + tint*brightness*interior;
          }
        } else if (mode > 2.5 && mode < 3.5) {
          outgoingLight *= .91 + .19*sin(st.x*5.7-fanWind+st.y*.4);
        } else if (mode > 3.5 && mode < 4.5) {
          vec2 chair = floor(st*vec2(1.95,1.15));
          float choice = variation(chair);
          vec3 seat = choice < .16 ? vec3(.7,.06,.035) : choice < .24 ? vec3(.84,.5,.04)
            : choice < .39 ? vec3(.055,.12,.32) : choice < .57 ? vec3(.075) : vec3(.6);
          seat = mix(seat,vec3(.34,.31,.30),smoothstep(.45,1.85,fwidth(st.x)));
          seat = mix(seat,vec3(.48,.46,.42),rib(st.x,10.,1.24));
          outgoingLight *= seat * (.44+.32*rib(st.y,.87,.23));
        } else if (mode > 4.5 && mode < 5.5) {
          float blind = variation(floor(st/vec2(3.2,3.45)));
          float pane = rib(st.y-1.82,3.45,1.59)*rib(st.x-1.6,3.2,2.02);
          outgoingLight *= mix(vec3(.95),vec3(.07,.103,.139)+.30*blind,pane);
          outgoingLight *= 1. - .12*rib(st.x,.4,.037);
          if (stockumDusk) outgoingLight += vec3(.82,.46,.18)*pane*smoothstep(.57,.98,blind);
        } else if (mode > 5.5 && mode < 6.5) {
          outgoingLight *= 1. - .19*rib(st.x,1.15,.048) - .15*rib(st.y,2.1,.07);
        } else if (mode > 6.5 && mode < 7.5) {
          vec2 uv = vec2(st.x + .14*mod(floor(st.y/.092),2.), st.y);
          float grain = variation(floor(uv / vec2(.28,.092)));
          outgoingLight *= .84 + .2*grain + .22*max(rib(uv.x,.28,.014),rib(uv.y,.092,.012));
        } else if (stockumDusk) {
          if (abs(mode-${lettering}.) < .1) outgoingLight += diffuseColor.rgb * 1.5;
          if (abs(mode-${lightStrip}.) < .1) outgoingLight += vec3(1.9,1.86,1.7);
          if (abs(mode-${membrane}.) < .1) {
            float seam = 1.-smoothstep(18.06,18.42,vHeight);
            outgoingLight += vec3(.26,.26,.24)*seam*seam;
          }
          if (abs(mode-${roofSteel}.) < .1) outgoingLight += vec3(.10,.14,.19);
          if (abs(mode-${concourse}.) < .1) {
            float downlight = rib(st.x-6.,14.4,1.18)*rib(st.y-1.96,5.,.53);
            float spill = rib(st.x-6.,14.4,5.5)*(1.-smoothstep(.2,2.4,st.y));
            outgoingLight += vec3(1.,.68,.37)*(1.72*downlight+.24*spill);
          }
        }
        outgoingLight *= .65 + .35*smoothstep(-.4,2.1,vHeight);
        #include <opaque_fragment>`,
        )
  }
  return { material, phase, dusk }
}
