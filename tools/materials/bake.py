"""Generate repeatable quay PBR textures offline on OpenGL/EGL, including an optional CPU comparison."""
import argparse
import os
import pathlib
import time

parser = argparse.ArgumentParser()
parser.add_argument("--size", type=int, default=2048)
parser.add_argument("--samples", type=int, default=4, help="stratified samples per axis")
parser.add_argument("--out", type=pathlib.Path, default=pathlib.Path.home()/".cache/strom-assets/quay")
parser.add_argument("--benchmark", action="store_true")
parser.add_argument("--software", action="store_true")
args = parser.parse_args()
if args.software:
    os.environ["LIBGL_ALWAYS_SOFTWARE"] = "1"
    os.environ["LP_NUM_THREADS"] = "4"
import moderngl as gl
from PIL import Image

ctx = gl.create_standalone_context(backend="egl", require=330)
print(ctx.info["GL_RENDERER"], ctx.info["GL_VERSION"], flush=True)
if not args.software and "llvmpipe" in ctx.info["GL_RENDERER"].lower():
    raise RuntimeError("No hardware EGL renderer. Use --software for a deliberate CPU render.")
size = 512 if args.benchmark else args.size
dimension = (size, size)
prog = ctx.program(vertex_shader="""#version 330
void main(){
    gl_Position=vec4((gl_VertexID==1?3.:-1.),(gl_VertexID==2?3.:-1.),0.,1.);
}""",fragment_shader=(pathlib.Path(__file__).parent / "stone.glsl").read_text())
mesh = ctx.vertex_array(prog, [])
targets = [ctx.texture(dimension, 4) for _ in range(2)]
fbo = ctx.framebuffer(targets)
fbo.use()
prog["size"].value = size
prog["samples"].value = 2 if args.benchmark else args.samples
args.out.mkdir(exist_ok=True,parents=True)
for variant, name in enumerate(["basalt", "masonry", "asphalt", "setts"]):
    prog["variant"].value=variant
    # Compile and prime outside of the timed pass.
    if args.benchmark:
        ctx.viewport = (0,0,8,8)
        mesh.render(gl.TRIANGLES,vertices=3)
        ctx.finish()
        ctx.viewport=(0,0,size,size)
    started=time.perf_counter()
    mesh.render(gl.TRIANGLES,vertices=3)
    ctx.finish()
    print(name, size, "x",size,round((time.perf_counter()-started)*1000,1),"ms",flush=True)
    for channel, suffix in enumerate(["", "-normal"]):
        data=fbo.read(attachment=channel,components=3,alignment=1)
        if args.benchmark:
            # Sanity-check the pixels produced by the driver.
            print(suffix or "colour",min(data),max(data),round(sum(data)/len(data),2),flush=True)
        else:
            image=Image.frombytes("RGB",dimension,data).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            image.save(args.out/(name+suffix+".webp"),quality=89 if channel==0 else 86, method=5)
