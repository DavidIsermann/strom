import * as T from 'three'

/** Paint, glass and lamps of the cars. Instances need `finish`, `travel` and a colour. */
export function lacquer(moving: boolean) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  m.userData.roadLight = 'figure'
  const dusk = { value: 0 }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.streetDusk = dusk
    shader.uniforms.streetMoving = { value: Number(moving) }
    shader.vertexShader =
      'attribute float finish; attribute vec4 travel; varying float carFinish; varying float glassHeight;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
        vColor=vec4(color,1.);
        if(finish==1.) vColor.rgb*=instanceColor;
        carFinish=finish;
        glassHeight=clamp((position.y-.91)*1.69,0.,1.);
      `,
      )
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
          #include <begin_vertex>
          if(finish>=4.) transformed.y+=travel[int(finish)-4];
    `,
    )
    shader.fragmentShader =
      'varying float carFinish; varying float glassHeight; uniform float streetDusk; uniform float streetMoving;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float surfaceId=floor(carFinish+.5);
        if(surfaceId==2.)outgoingLight+=streetDusk*streetMoving*diffuseColor.rgb*2.7;
        if(surfaceId==3.||surfaceId==1.){
          vec3 ray=normalize(vViewPosition);
          vec3 sky=reflect(-ray,normal)*mat3(viewMatrix);
          float angle=1.-clamp(dot(ray,normal),0.,1.);
          float line=sky.y+.046*sin(sky.x*8.+sky.z*13.);
          float stripe=smoothstep(.04,.40,line);
          float canopy=.47+.12*sin(12.*sky.z+9.*sky.x)+.055*sin(28.*sky.z-17.*sky.x);
          float clearing=smoothstep(canopy-.06,canopy+.06,sky.y);
          float fresnel=angle*angle;
          vec3 skyColour=mix(vec3(.019,.028,.034),vec3(.21,.32,.41),stripe);
          float rim=1.-smoothstep(.0,.053,abs(line-.27));
          vec3 reflection=skyColour*(.68+.32*clearing)+rim*vec3(.044,.051,.056);
          if(surfaceId==3.){
            outgoingLight*=.26+.37*glassHeight;
            outgoingLight+=reflection*(.14+.43*fresnel+.27*glassHeight)*(1.-.85*streetDusk);
          }else{
            outgoingLight+=reflection*(.049+.32*fresnel)*(1.-.81*streetDusk);
          }
        }
        #include <opaque_fragment>
      `,
      )
  }
  return { m, dusk }
}
