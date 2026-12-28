import * as T from 'three'
import { offset, Path, seeded, wrap } from '../world/path'
import { cars, coachwork } from './coachwork'
import { contactShadow, pavementHeight, settle, suspension, type Suspension } from './tyreContact'
import { track, type Ground } from './pavement'
import streets from './streets.json'

const bodies = [
  0x90372c, 0x245654, 0xb7bec0, 0xe3e0d8, 0x333b45, 0x243b52, 0xa7a090, 0xe4e1d4, 0x3e5557, 0x86412e,
  0x8795a7, 0x353639,
]

const material = (moving: boolean) => {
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

export function traffic(root: T.Group, course: Path, level: Ground, motorway: Ground) {
  const random = seeded(27574)
  const bays = streets.spaces
    .map(([s, r]) => {
      const p = course.at(s)
      const at = { ...p, ...offset(p, r) }
      const model = choose()
      // Preserve the original survey eligibility even where the visible deck
      // interpolates differently from the underlying elevation field.
      const rise = (r: number, f: number) =>
        level(at.x - at.dz * r + at.dx * f, at.z + at.dx * r + at.dz * f)
      const grade = (rise(0.8, -1.47) + rise(0.8, 1.47) - rise(-0.8, -1.47) - rise(-0.8, 1.47)) / 3.2
      return { at, model, color: color(), grade }
    })
    .filter(({ grade }) => Math.abs(grade) < 0.108)
  function choose() {
    const u = random()
    return u < 0.48 ? 0 : u < 0.88 ? 1 : 2
  }
  function color() {
    return new T.Color(bodies[Math.floor(random() * bodies.length)])
  }
  const [heer, jaffe, south, north] = streets.paths.map(track)
  const fleet = material(true),
    kerb = material(false)
  function pool(model: T.BufferGeometry, mat: T.Material, capacity: number, name: string) {
    const travel = new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
    travel.setUsage(T.DynamicDrawUsage)
    model.setAttribute('travel', travel)
    const mesh = new T.InstancedMesh(model, mat, capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = name
    mesh.setColorAt(0, new T.Color())
    mesh.count = 0
    root.add(mesh)
    // Select one range per existing pool, so near detail never needs an
    // extra draw. Depth rendering always uses the simple closed hull.
    const far = model.userData.distantCount as number
    let detailed = false
    const shadowStart = model.userData.shadowStart as number
    const range = () =>
      detailed ? model.setDrawRange(far, shadowStart - far) : model.setDrawRange(0, far)
    mesh.onBeforeShadow = () => model.setDrawRange(shadowStart, model.index!.count - shadowStart)
    mesh.onAfterShadow = range
    return {
      reset() {
        mesh.count = 0
        detailed = false
      },
      add(distanceSquared: number, color: T.Color, pose: Suspension) {
        if (distanceSquared < 32 ** 2) detailed = true
        mesh.setColorAt(mesh.count, color)
        mesh.setMatrixAt(mesh.count, pose.matrix)
        pose.travel.toArray(travel.array, mesh.count * 4)
        mesh.count++
      },
      commit() {
        range()
        travel.needsUpdate = true
        commit(mesh)
      },
    }
  }
  const routes = [
    [heer, 3.17, 11.3, 18, 14, 54],
    [heer, -3.17, -10.65, 15, 14, 54],
    [jaffe, 1.56, 9.3, 6, 12, 16],
    [jaffe, -1.56, -10.9, 5, 12, 16],
    [south, 0, 19.5, 9, 62, 7],
    [north, 0, 21.5, 8, 6, 66],
  ] as const
  const streams = routes.map(([path, r, speed, count, start, end]) => {
    const length = path.length - start - end
    const surface = path === south || path === north ? motorway : level
    return {
      path,
      r,
      speed,
      start,
      length,
      surface,
      cars: Array.from({ length: count }, (_, i) => ({
        shift: (length * (i + random() * 0.55)) / count,
        color: color(),
        model: choose(),
      })),
    }
  })
  // The optional base relief can also be too steep for through traffic.
  // Test a whole stream once, never hide individual cars on a steep sample.
  const usable = streams.filter(({ path, start, length, r, surface }) => {
    for (let d = start; d < start + length; d += 12) {
      const p = path.at(d)
      const l = offset(p, r - 0.8),
        q = offset(p, r + 0.8)
      if (Math.abs(surface(l.x, l.z) - surface(q.x, q.z)) > 0.32) return false
    }
    return true
  })
  const surface = pavementHeight(root, bays, usable)
  const parked = bays.map(({ at, model, color }) => ({
    x: at.x,
    z: at.z,
    model,
    color,
    pose: settle(at, level, surface, cars[model], suspension()),
  }))
  const models = cars.map(coachwork)
  const standing = models.map((g, i) =>
    pool(g.clone(), kerb.m, parked.filter((p) => p.model === i).length, 'Eichkamp · Parkbucht'),
  )
  const moving = models.map((g, i) =>
    pool(
      g,
      fleet.m,
      streams.reduce((n, s) => n + s.cars.filter((c) => c.model === i).length, 0),
      'Eichkamp · Verkehr',
    ),
  )
  const movingPose = suspension()
  const shadow = contactShadow(parked.length + streams.reduce((n, s) => n + s.cars.length, 0))
  root.add(shadow)
  let parkedShadows = 0
  function commit(mesh: T.InstancedMesh) {
    mesh.visible = mesh.count > 0
    if (!mesh.visible) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  let lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number, time: number) {
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 > 8 ** 2) {
      lastX = x
      lastZ = z
      for (const m of standing) m.reset()
      parkedShadows = 0
      for (const p of parked) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2
        if (d < 154 ** 2) {
          standing[p.model].add(d, p.color, p.pose)
          if (d < 65 ** 2) shadow.setMatrixAt(parkedShadows++, p.pose.shadow)
        }
      }
      for (const m of standing) m.commit()
    }
    shadow.count = parkedShadows
    for (const m of moving) m.reset()
    for (const { path, r, speed, start, length, surface: level, cars: stream } of usable)
      for (const car of stream) {
        const s = wrap(time * speed + car.shift, length)
        const p = path.at(s + start, 5)
        const d = (p.x - x) ** 2 + (p.z - z) ** 2
        if (d > 222 ** 2) continue
        const at = { ...p, ...offset(p, r) }
        if (speed < 0) {
          at.dx = -p.dx
          at.dz = -p.dz
        }
        const pose = settle(at, level, surface, cars[car.model], movingPose)
        moving[car.model].add(d, car.color, pose)
        if (d < 65 ** 2) shadow.setMatrixAt(shadow.count++, pose.shadow)
      }
    for (const m of moving) m.commit()
    commit(shadow)
  }
  return {
    update,
    setDusk: (active: boolean) => {
      fleet.dusk.value = kerb.dusk.value = Number(active)
    },
  }
}
