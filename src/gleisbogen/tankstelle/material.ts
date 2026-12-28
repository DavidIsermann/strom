import { DoubleSide, MeshLambertMaterial, Uniform } from 'three'

/** One opaque material for the whole yard. Joints and ribs are evaluated from
 * the world position and fade out before they get finer than a pixel. */
export function coating() {
  const dusk = new Uniform(0)
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  material.name = 'Tankstelle · Asphalt, Blech und Glas'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.yardDusk = dusk
    shader.vertexShader =
      'attribute vec2 finish; varying vec3 yardPoint; varying vec2 yardFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nyardPoint=position; yardFinish=vec2(finish.x,finish.y/255.);',
      )
    shader.fragmentShader =
      `uniform float yardDusk; varying vec3 yardPoint; varying vec2 yardFinish;
      float yardHash(vec2 p) {
        vec3 q=fract(p.xyx*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float yardSoft(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f*=f*(3.-2.*f);
        return mix(mix(yardHash(i),yardHash(i+vec2(1.,0.)),f.x),
          mix(yardHash(i+vec2(0.,1.)),yardHash(i+vec2(1.,1.)),f.x),f.y);
      }
      float yardLine(float u, float half_) {
        float w=max(fwidth(u),1e-5);
        float d=abs(fract(u-.5)-.5);
        return (1.-smoothstep(half_,half_+w,d))*clamp(1.4-3.*w,0.,1.);
      }\n` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            // Forward and right along the shop front, both in metres.
            vec2 q=vec2(yardPoint.x*.8669+yardPoint.z*.4983,yardPoint.x*.4983-yardPoint.z*.8669);
            float near=clamp(1.3-22.*max(fwidth(q.x),fwidth(q.y)),0.,1.);
            float grain=mix(.5,yardHash(floor(q*46.)),near);
            float worn=yardSoft(q*.31)*.6+yardSoft(q*1.1+4.)*.4;
            if (yardFinish.x>.5) {
              if (yardFinish.x<1.5) diffuseColor.rgb*=.74+.24*grain+.3*worn;
              else if (yardFinish.x<2.5) {
                float joint=max(yardLine(q.x*.2,.0035),yardLine(q.y*.2,.0035));
                // Tyre tracks and drips in the lanes beside the three islands.
                float u=-q.x-377.03, v=q.y-2111.91;
                float a=abs(min(min(abs(u-4.6),abs(u-12.)),abs(u-19.2))-2.);
                float lane = smoothstep(0.,1.5,u) * (1.-smoothstep(22.,24.,u))
                           * smoothstep(0.,2.,v) * (1.-smoothstep(17.,20.,v));
                float track=1.-smoothstep(.1,.36,abs(a-.76));
                float drip=(1.-smoothstep(.15,.6,a))*smoothstep(.5,.8,yardSoft(q*1.7+9.));
                diffuseColor.rgb*=(.8+.16*grain+.24*worn)*(1.-.55*joint)*(1.-lane*(.14*track+.3*drip));
              } else if (yardFinish.x<3.5) diffuseColor.rgb*=1.-.42*yardLine(q.x*4.,.16);
              else if (yardFinish.x<4.5) diffuseColor.rgb*=.6+.7*grain;
              else if (yardFinish.x>7.5) {
                // Courses of 8 cm, the joints upright only from close up.
                float course=yardPoint.y*12.5;
                float bond=(q.x+q.y)*4.+.5*mod(floor(course),2.);
                diffuseColor.rgb*=1.-.3*max(yardLine(course,.07),yardLine(bond,.03));
              } else if (yardFinish.x<5.5) diffuseColor.rgb*=.62+.7*mix(.5,yardHash(floor(yardPoint.xz*7.)+floor(yardPoint.y*9.)*17.),near);
            }
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Panes and lamps shine by themselves, the rest is lit by them.
          vec3 yardShine=mix(diffuseColor.rgb,vec3(.6),.6*smoothstep(.5,1.,yardFinish.y));
          totalEmissiveRadiance+=yardShine*vec3(1.,.95,.86)*yardDusk*2.2*yardFinish.y;
          // Panes and paint take on some sky or ground. The lights still scale it.
          if (yardFinish.x>5.5 && yardFinish.x<7.5) {
            vec3 yardEye=normalize(vViewPosition);
            float yardRise=dot(reflect(-yardEye,normal),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
            float yardRim=pow(1.-clamp(dot(yardEye,normal),0.,1.),4.);
            float yardMirror=yardFinish.x<6.5 ? .16+.6*yardRim : .04+.34*yardRim;
            vec3 yardScene=mix(vec3(.1,.105,.1),vec3(.62,.72,.8),smoothstep(-.06,.14,yardRise));
            diffuseColor.rgb=mix(diffuseColor.rgb,yardScene,yardMirror*(1.-.7*yardDusk));
          }`,
        )
  }
  return { material, dusk }
}
