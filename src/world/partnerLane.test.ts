import { Mesh, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { fleet, footprint, separation } from '../../tools/encounters/bikes'
import { groundFor } from '../../tools/encounters/ground'
import { createTraffic } from '../cycling-life/traffic'
import { createRider } from '../rider'
import { circuits, type Circuit } from './course'
import { bankAngle, bendAt } from './cornering'
import { placement } from './finishLine/placement'
import { carriageway } from './finishLine/profile'
import {
  BEHIND,
  BESIDE,
  besideAt,
  BODY_GAP,
  COMFORT,
  DIKE,
  EDGE,
  FASTEST,
  figure,
  partnerGap,
  partnerLane,
  partnerView,
  preparePartnerLane,
} from './partnerLane'
import { offset, type Section, type XYZ } from './path'
import { initialOrbit, photoCamera, photoRoom } from './photoCamera'
import { rideCamera } from './rideCamera'

const courses = Object.values(circuits)
/** Sideways reach of the head in the hardest lean, negative to the left. */
const tilt = (course: Circuit, s: number) =>
  -Math.sin(bankAngle(bendAt(course, s), FASTEST)) * figure.height

type Box = { at: XYZ; dx: number; dz: number; left: number; right: number }
/** Gap between two figures seen from above, on the best separating axis. Negative when they overlap. */
function gapBetween(a: Box, b: Box) {
  const corners = ({ at, dx, dz, left, right }: Box) =>
    [-left, right].flatMap((r) =>
      [-figure.half, figure.half].map((f) => [at.x - dz * r + dx * f, at.z + dx * r + dz * f]),
    )
  const p = corners(a),
    q = corners(b)
  let gap = -Infinity
  for (const { dx, dz } of [a, b])
    for (const [x, z] of [
      [dx, dz],
      [-dz, dx],
    ]) {
      const u = p.map((c) => c[0] * x + c[1] * z),
        v = q.map((c) => c[0] * x + c[1] * z)
      gap = Math.max(gap, Math.min(...u) - Math.max(...v), Math.min(...v) - Math.max(...u))
    }
  return gap
}

it('knows the reach of both riders at full effort and with the bottle', () => {
  const v = new Vector3()
  const reach = { left: 0, right: 0, half: 0, height: 0 }
  for (const athlete of ['woman', 'man'] as const) {
    const rider = createRider({
      athlete,
      build: 'strong',
      wheels: 'aero',
      jersey: '#ff4824',
      bike: '#f5efdf',
      helmet: '#1c2028',
      skin: '#bd7855',
    })
    // One revolution, then a reach for the bottle, a sip and back.
    for (let frame = 0; frame < 32; frame++) {
      rider.update(1 / 12, 12, 90, 1, Math.max(0, frame - 8) / 24)
      rider.root.updateMatrixWorld(true)
      rider.root.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
          reach.left = Math.max(reach.left, -v.x)
          reach.right = Math.max(reach.right, v.x)
          reach.half = Math.max(reach.half, Math.abs(v.z))
          reach.height = Math.max(reach.height, v.y)
        }
      })
    }
    rider.dispose()
  }
  for (const side of ['left', 'right', 'half', 'height'] as const) {
    expect(reach[side], side).toBeLessThanOrEqual(figure[side])
    expect(reach[side], side).toBeGreaterThan(figure[side] - 0.04)
  }
  // The suggested 0.7 m would let the drinking hand touch the other bar, even upright.
  expect(reach.left + reach.right).toBeGreaterThan(0.7)
  expect(figure.left + figure.right + BODY_GAP).toBeLessThan(COMFORT)
}, 60_000)

let models: ReturnType<typeof fleet>
beforeAll(() => {
  models = fleet()
})

describe.each(courses)('partner on $title', (course) => {
  let ground: Awaited<ReturnType<typeof groundFor>>
  beforeAll(async () => {
    // The built-in terrain is enough. It only sets the feet of the masts and filters oncoming traffic.
    ground = await groundFor(course, '')
  }, 60_000)

  it('never shows two figures in the same place', () => {
    let least = Infinity,
      where = ''
    const n = Math.round(course.length * 2)
    const line = Array.from({ length: n }, (_, i) => course.at((i * course.length) / n, 3.8))
    for (let i = 0; i < n; i += 4) {
      const p = line[i],
        s = p.distance
      const own = { at: p, dx: p.dx, dz: p.dz, left: figure.left, right: figure.right }
      for (let k = -12; k <= 12; k++) {
        const gap = (k * course.length) / n
        const { right, opacity } = partnerLane(course, s, s + gap)
        if (opacity < 0.004) continue
        const q = line[(i + k + n) % n]
        const other = {
          at: offset(q, right),
          dx: q.dx,
          dz: q.dz,
          left: figure.left,
          right: figure.right,
        }
        // Too far apart for even the corners to meet.
        if (Math.hypot(other.at.x - p.x, other.at.z - p.z) > 3) continue
        // Either bike may stand upright while the other one corners at full speed.
        const space = Math.min(
          gapBetween({ ...own, right: own.right + Math.max(0, tilt(course, s)) }, other),
          gapBetween(own, { ...other, left: other.left + Math.max(0, -tilt(course, s + gap)) }),
        )
        if (space < least) {
          least = space
          where = `${s} ${gap} ${right.toFixed(2)} ${opacity.toFixed(2)}`
        }
      }
    }
    console.info(course.id, 'smallest gap', least.toFixed(3), 'at', where)
    expect(least, where).toBeGreaterThan(0.05)
  }, 60_000)

  it('stays on the pavement and inside the surveyed room, and finds enough places', () => {
    const { right, clear } = preparePartnerLane(course)
    let shown = 0
    for (let i = 0; i < right.length; i++) {
      const s = (i * course.length) / right.length
      const out = right[i]
      expect(out, `${s}`).toBeGreaterThanOrEqual(0)
      if (out) {
        expect(out, `${s}`).toBeLessThan(carriageway(course, s).right - EDGE + 1e-3)
        const reach = out + figure.right + Math.max(0, tilt(course, s))
        expect(reach, `${s}`).toBeLessThan(photoRoom(course, s, true) + 1e-3)
      }
      if (clear[i]) expect(out, `${s}`).toBeGreaterThan(figure.left + figure.right + BODY_GAP - 1e-3)
      if (clear[i] === 1) shown++
    }
    const share = shown / right.length
    console.info(course.id, 'abreast on', (100 * share).toFixed(1) + ' %')
    expect(share).toBeGreaterThan(
      { city: 0.6, north: 0.6, long: 0.5, havel: 0.6, grafenberg: 0.7 }[course.id],
    )
  })

  it('passes inside the finish banners', () => {
    for (let s = 0; s < course.length; s += 60)
      for (const { side, centre, pole, width, section } of placement(course, s, ground).masts) {
        if (side < 0) continue
        const at = section.distance
        const reach = besideAt(course, at).right + figure.right + Math.max(0, tilt(course, at))
        expect(Math.min(centre - width / 2, pole), `${s}`).toBeGreaterThan(reach)
      }
  }, 60_000)

  it('leaves the lane of every oncoming cyclist, also as one of them on the dike', () => {
    const traffic = createTraffic(course, ground)
    let least = Infinity,
      where = '',
      met = 0
    for (let time = 0, s = 0; s < course.length; time += 0.4, s = time * 7) {
      const p = course.at(s, 3.8)
      for (const bike of traffic(p.x, p.z, time, s)) {
        met++
        const nearest = course.project(bike).distance
        const space = footprint(bike, models[bike.style])
        for (const d of [-1.5, 0, 1.5]) {
          const { right, opacity } = partnerLane(course, s, nearest + d)
          if (!opacity) continue
          const q = course.at(nearest + d, 3.8)
          const gap = separation({ ...q, ...offset(q, right) }, space)
          if (gap < least) {
            least = gap
            where = `${s.toFixed(0)} ${nearest.toFixed(0)} ${right.toFixed(2)} ${bike.style}`
          }
        }
      }
    }
    console.info(course.id, 'oncoming', met, least.toFixed(3), 'at', where)
    expect(met).toBeGreaterThan(100)
    expect(least, where).toBeGreaterThan(0)
  }, 60_000)

  it('moves and fades without a step, across the timing line and after several laps', () => {
    const step = 0.25
    let slide = 0,
      fade = 0
    for (let s = -40; s < course.length; s += 7.3)
      for (const gap of [-23, -12, -5, -3, 0, 2.5, 4.5, 9, 20]) {
        const a = partnerLane(course, s, s + gap)
        for (const [own, other] of [
          [step, step],
          [step, 0],
          [0, step],
        ]) {
          const b = partnerLane(course, s + own, s + gap + other)
          slide = Math.max(slide, Math.abs(b.right - a.right) / step)
          fade = Math.max(fade, Math.abs(b.opacity - a.opacity) / step)
        }
      }
    console.info(course.id, 'per metre: right', slide.toFixed(3), 'opacity', fade.toFixed(3))
    expect(slide).toBeLessThan(0.2)
    expect(fade).toBeLessThan(0.45)
    const { length } = course
    for (const [own, other] of [
      [length - 2, 3],
      [1, length - 4],
      [100, 101],
    ]) {
      const a = partnerLane(course, own, other)
      const b = partnerLane(course, own + 3 * length, other + 7 * length)
      expect(b.right).toBeCloseTo(a.right, 5)
      expect(b.opacity).toBeCloseTo(a.opacity, 5)
    }
    expect(partnerGap(course, length - 2, 3)).toBeCloseTo(5, 6)
    expect(partnerGap(course, 1, 2 * length - 4)).toBeCloseTo(-5, 6)
  })

  it('uses the riding line in the distance and hides an overlap on narrow stretches', () => {
    const { clear } = preparePartnerLane(course)
    const index = clear.findIndex((c, i) => i > 50 && !c)
    const station = index < 0 ? course.length / 2 : (index * course.length) / clear.length
    if (course.id === 'grafenberg') {
      // The four-metre pavement continues across all three short bridges.
      expect(clear.every((c) => c === 1)).toBe(true)
      expect(partnerLane(course, station, station).opacity).toBe(1)
    } else {
      expect(index).toBeGreaterThan(50)
      expect(partnerLane(course, station, station).opacity).toBeCloseTo(0, 6)
      expect(partnerLane(course, station - BEHIND.hidden, station).opacity).toBeCloseTo(0, 5)
      expect(partnerLane(course, station - BEHIND.clear, station).opacity).toBe(1)
    }
    for (const s of [0, station, 1000, course.length - 5])
      for (const gap of [-BESIDE.far, BESIDE.far, 90]) {
        const { right, opacity } = partnerLane(course, s, s + gap)
        expect(opacity).toBe(1)
        expect(right).toBeCloseTo(0, 6)
      }
  })

  it('fades gently while one overtakes the other in front of the camera', () => {
    // 3 m/s faster, sixty times a second, started all around the lap.
    let most = 0
    for (let start = 0; start < course.length; start += 397)
      for (const sign of [-1, 1]) {
        let last: number | undefined
        for (let frame = 0; frame < 60 * 9; frame++) {
          const s = start + (frame * (8 - 1.5 * sign)) / 60,
            other = start - 13 * sign + (frame * (8 + 1.5 * sign)) / 60
          const { right, opacity } = partnerLane(course, s, other)
          const p = course.at(s, 3.8)
          const { eye } = rideCamera(course, s, 'chase', false, p)
          const shown = opacity * partnerView(eye, p, course.at(other, 3.8), right)
          if (last !== undefined) most = Math.max(most, Math.abs(shown - last))
          last = shown
        }
      }
    console.info(course.id, 'opacity per frame', most.toFixed(3))
    // At least a fifth of a second even where the partner slips past the lens.
    expect(most).toBeLessThan(0.12)
  }, 60_000)

  it('keeps the lens and the view of the player free in every camera', () => {
    let least = Infinity,
      where = '',
      hidden = 0,
      abreast = 0
    function look(eye: XYZ, p: Section, s: number, gap: number, name: string) {
      const q = course.at(s + gap, 3.8)
      const { right, opacity } = partnerLane(course, s, s + gap)
      const view = partnerView(eye, p, q, right)
      if (gap === 0 && opacity === 1 && name === 'chase') {
        abreast++
        if (view < 1) hidden++
      }
      if (opacity * view < 0.004) return
      // From the lens to the figure, both seen from above.
      const x = eye.x - q.x,
        z = eye.z - q.z
      const across = z * q.dx - x * q.dz - right,
        along = x * q.dx + z * q.dz
      // The lens is lower than the helmet, where the lean reaches furthest.
      const lean = tilt(course, s + gap) * Math.min(1, (eye.y - q.y + 0.12) / figure.height)
      const reach = across < 0 ? figure.left + Math.max(0, -lean) : figure.right + Math.max(0, lean)
      const above = eye.y - q.y - figure.height
      const space = Math.max(Math.abs(across) - reach, Math.abs(along) - figure.half, above)
      if (space < least) {
        least = space
        where = `${name} ${s} ${gap}`
      }
    }
    for (let s = 0; s < course.length; s += 6) {
      const p = course.at(s, 3.8)
      for (const gap of [-9, -7.4, -6, -5.2, -4, -3, -1.5, 0, 1.5, 3, 4.5]) {
        for (const name of ['chase', 'wide', 'side', 'cockpit'] as const)
          look(rideCamera(course, s, name, false, p).eye, p, s, gap, name)
        const orbit = { ...initialOrbit, yaw: (s % 48) * (Math.PI / 24) }
        look(photoCamera(course, s, p, orbit, 1.6).eye, p, s, gap, 'photo')
      }
    }
    console.info(course.id, 'lens', least.toFixed(3), where, 'chase hides', hidden, 'of', abreast)
    expect(least, where).toBeGreaterThan(0.12)
    expect(hidden / abreast).toBeLessThan(0.12)
  }, 60_000)
})

it('shows a partner beside the player from behind, from the left and from the bars, but not in between', () => {
  const course = circuits.city
  const s = 1500
  const p = course.at(s, 3.8)
  const { right, opacity } = partnerLane(course, s, s)
  expect(opacity).toBe(1)
  expect(right).toBeGreaterThan(0.9)
  for (const view of ['chase', 'wide', 'side', 'cockpit'] as const)
    expect(partnerView(rideCamera(course, s, view).eye, p, p, right), view).toBe(1)
  // The free camera on the right looks through the partner.
  const { eye } = photoCamera(course, s, p, { ...initialOrbit, yaw: Math.PI / 2 }, 1.6)
  expect(partnerView(eye, p, p, right)).toBe(0)
  // On one line behind the player, right in front of the lens. Ten metres ahead is fine.
  const chase = rideCamera(course, s, 'chase').eye
  expect(partnerView(chase, p, course.at(s - 4), 0)).toBe(0)
  expect(partnerView(chase, p, course.at(s + 10), 0)).toBe(1)
  // A partner on a deck far above is no obstacle.
  expect(partnerView(chase, p, { ...p, y: p.y + 8 }, 0)).toBe(1)
})

it('meets the player on the common dike with room for both and for the traffic beside them', () => {
  const course = circuits.long
  const p = course.at(2000, 3.8)
  const opposite = course.project(offset(p, -2.8)).distance
  const { right, opacity } = partnerLane(course, 2000, opposite)
  expect(opacity).toBe(1)
  expect(right).toBeCloseTo(DIKE, 5)
  const q = course.at(opposite, 3.8)
  const at = offset(q, right)
  expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeGreaterThan(2)
  // Not a reason to leave the line for someone a kilometre away.
  expect(Math.abs(partnerLane(course, 2000, opposite - 1000).right)).toBe(0)
})
