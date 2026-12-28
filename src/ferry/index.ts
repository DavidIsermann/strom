import { Group, Mesh, Vector3, type BufferGeometry } from 'three'
import { amber, beacons, green, red, runningLights } from '../riverlife/beacons'
import { Builder, marinePaint, type Detail } from '../riverlife/geometry'
import { grain, wakePaint, wakeSurface } from '../riverlife/wake'
import { ferryCycle, ferryStation } from '../riverlife/navigation'
import { mix, wrap } from '../world/path'
import { cyclists, transit, vehiclePose } from './cargo'
import { car } from './coachwork'
import { crossing, deck, half, hinge, lowered, terminals, type Options, type Ground } from './crossing'
import { createForeland, furnish, mouths, neighbourhood } from './foreland'
import { rigging } from './rigging'
import { approach, exclusions as roads, shore } from './shore'
import { barrier, ramp, ship, waterline } from './ship'

export const exclusions = [...roads, ...mouths]
export type { Options }

/** North course only. Supply the same absolute seconds to createRiverLife. */
export function createFerry(options: Options, ground: Ground) {
  const root = new Group()
  root.name = 'Autofähre Langst-Kierst – Kaiserswerth'
  const boat = new Group()
  boat.name = 'Michaela II'
  root.add(boat)
  const dusk = { value: false }
  const paint = marinePaint(dusk)
  const buffers = new Set<BufferGeometry>()
  const stops = terminals(options)
  const pose = crossing(stops)
  const lap = neighbourhood(options.route)

  function build(draw: (b: Builder) => void, d: Detail) {
    const b = new Builder(d)
    draw(b)
    const geo = b.finish()
    buffers.add(geo)
    return geo
  }
  function levels(draw: (b: Builder) => void) {
    return ([0, 1, 2] as const).map((d) => build(draw, d))
  }
  function add(parent: Group, name: string, lod: BufferGeometry[]) {
    const mesh = new Mesh(lod[0], paint)
    mesh.name = name
    mesh.receiveShadow = true
    parent.add(mesh)
    const select = (distance: number) => {
      mesh.geometry = lod[distance < 200 ? 2 : distance < 545 ? 1 : 0] ?? lod[0]
      mesh.castShadow = distance < 112
    }
    return { mesh, select }
  }

  const hull = add(boat, 'Doppelendfähre', levels(ship))
  const rig = rigging()
  buffers.add(rig.geometry)
  const mast = add(boat, 'Mast und Flaggen', [rig.geometry]).mesh
  const flaps = levels(ramp)
  const boom = [build(barrier, 1)]
  const lamps = [0xfa3826, 0x1bd578].map((color, i) =>
    build((b) => {
      for (const n of [0, 1]) {
        const y = -n * 0.61
        b.box(0, y, 0, 0.46, 0.46, 0.058, 0x1d282c)
        b.beam([0, y, 0.033], [0, y, 0.085], 0.198, n === i ? color : 0x26373b, 10)
      }
    }, 1),
  )
  // These high slipway lights sit 6.88 m above the road at Langst.
  const slipLights: Vector3[] = []
  const ends = stops.map((p) => {
    const sign = p.east ? 1 : -1
    const frame = new Group()
    frame.name = p.east ? 'Fährerweg' : 'Zur Rheinfähre'
    frame.rotation.y = p.yaw
    frame.position.set(p.x, 0, p.z)
    root.add(frame)
    frame.updateMatrix()
    const road = approach(p, ground)
    const slip = add(
      frame,
      'Zufahrt',
      levels((b) => {
        shore(b, road)
        if (p.east && lap) furnish(b, road, lap, ground)
        if (!b.detail)
          for (const p of b.lenses) slipLights.push(new Vector3(...p).applyMatrix4(frame.matrix))
      }),
    )
    const signal = add(root, 'Freigabe', lamps).mesh
    signal.position.set(...road.light)
    signal.rotation.y = p.east ? 0 : p.yaw
    const flap = add(boat, p.east ? 'Klappe Ost' : 'Klappe West', flaps)
    flap.mesh.position.set(0, deck, hinge * sign)
    flap.mesh.rotation.order = 'YXZ'
    flap.mesh.rotation.y = p.east ? 0 : Math.PI
    const gates = [-1, 1].map((side) => {
      const { mesh } = add(boat, 'Schranke', boom)
      mesh.position.set(-3.69 * side, deck + 0.92, 16.09 * sign)
      mesh.rotation.order = 'YXZ'
      mesh.rotation.y = side > 0 ? 0 : Math.PI
      return mesh
    })
    return { p, frame, road, slip, signal, flap, gates, sign }
  })

  const foreland = lap && createForeland(lap, ends[1].road, ground)
  if (foreland) root.add(foreland.root)

  const clock = { value: 0 },
    power = { value: 0 }
  const map = grain()
  const wake = new Mesh(wakeSurface(waterline), wakePaint(map, hinge * 2, clock, power))
  wake.name = 'Fahrwasser'
  wake.renderOrder = 3
  root.add(wake)

  // Each boarding party occupies a single lane. Bikes have their own
  // coloured edge strip, clear of the cars and the stair stringers.
  const traffic = ends.flatMap((from, i) => {
    const to = ends[1 - i]
    const colors = i
      ? [0xac4033, 0xe4ebe2, 0x384555, 0x77978f]
      : [0x285673, 0xccab70, 0xe4e4dd, 0x5e7184]
    return [...colors, 0].map((color, j) => {
      const bikes = j === colors.length
      const model = bikes ? 'Radgruppe' : 'Pkw'
      const { mesh, select } = add(
        root,
        model,
        levels((b) => {
          if (bikes) cyclists(b, !i)
          else car(b, color, j === (i ? 1 : 2))
        }),
      )
      return (phase: number, range: number, x: number, z: number) => {
        const t = wrap(phase - i * half, ferryCycle)
        const state = transit(t, bikes ? 1.5 : j, from.road.length, to.road.length)
        mesh.visible = false
        if (!state) return
        const onboard = state.where === 'deck',
          inbound = state.where === 'from'
        const terminal = inbound ? from : to
        const d = onboard ? range : Math.hypot(x - terminal.p.x, z - terminal.p.z)
        if (d >= (bikes ? 545 : 790)) return
        const parent = onboard ? boat : terminal.frame
        if (mesh.parent !== parent) parent.add(mesh)
        mesh.visible = true
        select(d)
        const lane = bikes ? 2.846 : 1.24
        if (onboard) {
          mesh.position.set(lane * from.sign, deck, -state.s * from.sign)
          mesh.rotation.set(0, i ? Math.PI : 0, 0, 'YXZ')
        } else {
          const pose = vehiclePose(terminal.road, state.s, lane, inbound ? -1 : 1)
          mesh.position.set(pose.x, pose.y, pose.z)
          mesh.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
        }
      }
    })
  })

  let direction = 1
  const lights = beacons(root, dusk, 9 + slipLights.length + ends.length, (plot, x, z) => {
    if (boat.visible) runningLights(plot, boat, x, z, boat.rotation.y, 'ferry', direction)
    for (const p of slipLights) plot(p.x, p.y, p.z, amber, 570, 0.9)
    // The existing loading signal is visible only to approaching traffic.
    for (const { signal } of ends) {
      if (!signal.visible) continue
      const p = signal.position
      const dx = Math.sin(signal.rotation.y),
        dz = Math.cos(signal.rotation.y)
      if ((x - p.x) * dx + (z - p.z) * dz <= 0) continue
      const free = signal.geometry === lamps[1]
      plot(p.x + 0.09 * dx, p.y - (free ? 0.61 : 0), p.z + 0.09 * dz, free ? green : red, 335, 0.71)
    }
  })
  let disposed = false
  function update(x: number, z: number, timeSeconds: number) {
    if (disposed) return
    root.visible = (x - ferryStation.x) ** 2 + (z - ferryStation.z) ** 2 < 1960 ** 2
    if (!root.visible) return lights.update(x, z)
    foreland?.update(x, z, timeSeconds)
    const state = pose(timeSeconds)
    const d = Math.hypot(state.x - x, state.z - z)
    boat.visible = d < 1750
    boat.position.set(state.x, state.heave, state.z)
    boat.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ')
    direction = state.side
    hull.select(d)
    mast.visible = d < 545
    if (mast.visible) rig.update(timeSeconds, state.power)
    for (const { p, frame, road, slip, signal, flap, gates, sign } of ends) {
      const dist = Math.hypot(p.x - x, p.z - z)
      frame.visible = dist < 930
      slip.select(Math.max(0, dist - road.length * 0.45))
      const here = state.side !== sign
      signal.visible = dist < 460
      signal.geometry = lamps[here && state.t >= 27 && state.t < 47 ? 1 : 0]
      flap.select(d)
      flap.mesh.rotation.x = -mix(0.16, lowered, here ? state.open : 0)
      for (const gate of gates) {
        gate.visible = d < 545
        gate.rotation.z = here ? state.gate * 1.48 : 0
      }
    }
    wake.visible = d < 590 && state.power > 0
    wake.position.set(state.x, 0, state.z)
    wake.rotation.y = state.yaw + (state.side < 0 ? Math.PI : 0)
    power.value = state.power
    clock.value = timeSeconds * 0.61
    lights.update(x, z)
    for (const place of traffic) place(state.phase, d, x, z)
  }
  update(options.route[0]?.x ?? 0, options.route[0]?.z ?? 0, 0)
  return {
    root,
    exclusions,
    setDusk: lights.setDusk,
    reflectionLights: lights.reflectionLights,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      lights.dispose()
      foreland?.dispose()
      root.removeFromParent()
      root.clear()
      for (const geo of buffers) geo.dispose()
      buffers.clear()
      paint.dispose()
      wake.geometry.dispose()
      wake.material.dispose()
      map.dispose()
    },
  }
}
