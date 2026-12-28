"""Vertex visibility integrator for the optional faces. Runs headless on Linux via EGL."""
import math
import moderngl as gl
import numpy as np
from PIL import Image


class Studio:
    def __init__(self, size=512):
        self.ctx = c = gl.create_standalone_context(require=430, backend='egl')
        print(c.info['GL_RENDERER'], c.info['GL_VERSION'], flush=True)
        self.depth = c.depth_texture((size, size))
        self.depth.compare_func = ''
        self.depth.filter = (gl.NEAREST, gl.NEAREST)
        self.shadow = c.framebuffer(depth_attachment=self.depth)
        self.drawing = c.program(vertex_shader="""#version 430
            in vec3 pos;
            in vec2 page;
            uniform mat3 frame;
            out vec2 uv;
            void main() {
              uv = page;
              gl_Position = vec4(frame * (pos - vec3(0., .62, -.035)), 1.);
            }""",fragment_shader="""#version 430
            uniform sampler2D skin;
            in vec2 uv;
            void main() { if (texture(skin, uv).a < .36) discard; }""")
        self.visibility = c.compute_shader("""#version 430
            layout(local_size_x=64) in;
            struct Point { vec4 p; vec4 n; };
            layout(std430,binding=0) readonly buffer Mesh { Point points[]; };
            layout(std430,binding=1) buffer Visibility { vec2 visibility[]; };
            uniform sampler2D depth;
            uniform mat3 frame;
            uniform vec3 light;
            void main() {
              uint i = gl_GlobalInvocationID.x;
              if (i>=points.length()) return;
              vec3 n=points[i].n.xyz;
              float d = dot(n,light);
              // Hair ribbons are two sided. Face and eye samples see a hemisphere.
              float w = points[i].n.w > 1.5 ? abs(d) : max(d,0.);
              if(w <= .0001) return;
              vec3 p = points[i].p.xyz + sign(d)*n*.00063 + light*.00039;
              vec3 s = (frame * (p - vec3(0.,.62,-.035))) * .5 + .5;
              float g = textureLod(depth, s.xy, 0.).x;
              float h = (s.z-g)*.92;
              // Far occluders carry much less weight than the eyelid and brow.
              float v = h < .00024 ? 1. : smoothstep(.034, .19, h)*.78;
              if (max(abs(s.x-.5),abs(s.y-.5)) >= .5) v=1.;
              visibility[i]+=vec2(v*w,w);
            }""")
        self.drawing['skin'] = 0
        self.visibility['depth'] = 1
        self.beauty = c.program(vertex_shader="""#version 430
            in vec3 pos;
            in vec2 page;
            in vec3 normal;
            in float kind;
            in float ao;
            out vec2 uv;
            out vec3 n;
            out vec2 style;
            uniform mat3 frame;
            void main() {
                uv = page;
                n = frame*normal;
                style = vec2(kind,ao);
                gl_Position = vec4(frame * (pos - vec3(0.,.647,-.055)) * vec3(5.85,5.85,1.), 1.);
            }""",fragment_shader="""#version 430
            uniform sampler2D skin;
            in vec3 n;
            in vec2 style;
            in vec2 uv;
            out vec4 colour;
            void main() {
                vec4 base=texture(skin,uv);
                if(base.a<.32) discard;
                vec3 normal=normalize(n);
                if(!gl_FrontFacing) normal*=-1.;
                if(style.x>2.5) base.rgb*=vec3(.39,.30,.23);
                else if(style.x>1.5) base.rgb*=.55;
                float key=.62+.43*max(dot(normal,normalize(vec3(-.5,.55,-.58))),0.);
                float edge=.13*pow(1.-abs(normal.z),2.);
                colour=vec4((base.rgb*key+edge)*(.52+.48*style.y),1.);
            }""")
        self.target = c.simple_framebuffer((720,720))
        c.enable(gl.DEPTH_TEST)

    def visit(self,p,uv,n,f,kind,atlas,steps):
        c=self.ctx
        page = c.texture(atlas.size,4,atlas.tobytes())
        page.build_mipmaps()
        page.use(0)
        data = c.buffer(np.c_[p,uv].astype('f4'))
        idx=c.buffer(f.astype('i4'))
        vao=c.vertex_array(self.drawing,[(data,'3f 2f','pos','page')],idx)
        points = c.buffer(np.c_[p,np.ones(len(p)),n,kind].astype('f4'))
        scores = c.buffer(np.zeros((len(p),2),'f4'))
        points.bind_to_storage_buffer(0)
        scores.bind_to_storage_buffer(1)
        self.depth.use(1)
        self.shadow.use()
        for i in range(steps):
            y=(i+.5)*2/steps-1
            r=math.sqrt(max(0,1-y*y))
            t=math.pi*(3-math.sqrt(5))*i
            light=np.array([r*math.cos(t),y,r*math.sin(t)])
            right=np.array([math.sin(t),0,-math.cos(t)])
            frame=np.stack([right,np.cross(right,light),-light])
            frame[:2]/=.237
            frame[2]/=.46
            m=frame.T.astype('f4').tobytes()
            self.shadow.clear(depth=1)
            self.drawing['frame'].write(m)
            vao.render()
            c.memory_barrier()
            self.visibility['frame'].write(m)
            self.visibility['light'].value=tuple(light)
            self.visibility.run((len(p)+63)//64)
            c.memory_barrier()
        a,b = np.frombuffer(scores.read(),'f4').reshape(-1,2).T
        ao=np.where(b<.001,1,np.clip(a/np.maximum(b,.001),0,1))
        # Smooth tiny discontinuities that can be visible along the lips.
        sums=np.bincount(f.ravel(),np.broadcast_to(ao[f].mean(axis=1)[:,None],f.shape).ravel(),minlength=len(p))
        ao=.66*ao+.34*sums/np.maximum(1,np.bincount(f.ravel(),minlength=len(p)))
        render = c.buffer(np.c_[p,uv,n,kind,ao].astype('f4'))
        preview = c.vertex_array(self.beauty,[(render,'3f 2f 3f 1f 1f','pos','page','normal','kind','ao')],idx)
        self.target.use()
        angle=-.2
        co,si=math.cos(angle),math.sin(angle)
        self.beauty['frame'].write(np.array([[co,0,-si],[0,1,0],[si,0,co]],'f4').T.tobytes())
        self.target.clear(.23,.25,.27,depth=1)
        preview.render()
        proof=Image.frombytes("RGB",self.target.size,self.target.read()).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        for obj in [preview,render,vao,points,scores,data,idx,page]:
            obj.release()
        return ao,proof

    def close(self):
        for obj in [self.drawing,self.visibility,self.beauty,self.shadow,self.depth,self.target,self.ctx]:
            obj.release()
