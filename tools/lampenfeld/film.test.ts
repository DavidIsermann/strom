import { readFile, writeFile } from 'node:fs/promises'
import { afterEach, expect, it, vi } from 'vitest'
import { anchor } from '../../src/quayside/profile'
import { circuits, type Circuit } from '../../src/world/course'
import { offset, type Section, type XYZ } from '../../src/world/path'
import { leftClearance, rideCamera, type CameraView } from '../../src/world/rideCamera'
import { TrackingShot } from '../../src/world/trackingShot'
import { lampsOf } from './load'
import { pool, type Lamp } from './model'
import { expected, FOOT, UNLIT, wallFace } from './places'

/** What a recording has to log: the ridden metre and the clock of the scene for each frame. */
type Ride = {
  course: Circuit['id']
  view: 'home' | CameraView
  fps: number
  aspect: number
  metres: number[]
  elapsed: number[]
}
/** Both clips of 27 December 2026. Their log only holds the first and last
 * metre. The rider speeds up evenly from 28 to 32 km/h. This lag of 2.5 m
 * halfway and the clock were read off the lamp heads. film.py checks them. */
function december(): Ride {
  const count = 510
  const at = (i: number) => i / (count - 1)
  return {
    course: 'city',
    view: 'home',
    fps: 30,
    aspect: 16 / 9,
    metres: Array.from(
      { length: count },
      (_, i) => 592.993 + 142.822 * at(i) - 10 * at(i) * (1 - at(i)),
    ),
    elapsed: Array.from({ length: count }, (_, i) => 0.5 + i / 30),
  }
}

/** Start view of renderer.ts in a wide window without a menu. */
function home(course: Circuit, s: number, p: Section, elapsed: number) {
  const theta = Math.sin(elapsed * 0.21) * 0.052 + (course.quayside(s) ? 0.7 : 0.45)
  const side = Math.min(leftClearance(course, s), 3.85 * Math.sin(theta))
  return {
    eye: offset(p, -side, 1.04, -Math.sqrt(3.85 ** 2 - side * side)),
    target: offset(p, 0, 0.81, 0.04),
    fov: 42.8,
  }
}

const target = process.env.LAMPEN_ORTE
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.skipIf(!target)(
  'writes camera and lit places of a clip for film.py',
  async () => {
    const log = process.env.LAMPEN_FAHRT
    const ride: Ride = log ? JSON.parse(await readFile(log, 'utf8')) : december()
    const course = circuits[ride.course]
    const { street, pendants, high } = await lampsOf(course)
    const all = [...street, ...pendants, ...high]
    const shot = new TrackingShot()
    const frames = ride.metres.map((s, i) => {
      const p = course.at(s, 3.8)
      const view =
        ride.view === 'home'
          ? home(course, s, p, ride.elapsed[i])
          : rideCamera(course, s, ride.view, false, p)
      shot.move(view.eye, view.target, p, 1 / ride.fps, i === 0, false)
      const fov =
        ride.view === 'home' || ride.view === 'cockpit'
          ? view.fov
          : shot.ridingFov(view.fov, p, course.grade(s), ride.aspect)
      return {
        s,
        eye: shot.position.toArray(),
        aim: shot.aim.toArray(),
        fov,
        rider: [p.x, p.y, p.z, p.dx, p.dz],
      }
    })

    const from = ride.metres[0] - 10
    const to = ride.metres.at(-1)! + 110
    const lamps = all
      .map((l) => ({ l, at: course.project(l) }))
      .filter(({ at }) => at.distance > from && at.distance < to && at.separation < 40)
      .sort((a, b) => a.at.distance - b.at.distance)
    // Paving at the height of the course and the flood wall, which ends with the Rheinwerft.
    type Spot = { m: number; surface: 'boden' | 'mauer'; p: XYZ; n: XYZ }
    const up = { x: 0, y: 1, z: 0 }
    const spots: Spot[] = []
    for (let m = from; m < to; m++) {
      const p = course.at(m, 3.8)
      const quay = course.werft(m) ? anchor(course.at(m, 4.4)) : undefined
      const [left, right] = quay ? [quay.wall + 0.8, quay.rail - 0.6] : [-2.5, 2.5]
      for (let r = left; r < right; r++)
        spots.push({ m, surface: 'boden', p: offset(p, r, 0.02), n: up })
      if (quay)
        for (let h = FOOT; h < quay.top - 0.3; h += 0.3)
          spots.push({ m, surface: 'mauer', ...wallFace(course, m, h) })
    }
    const flat = ({ x, y, z }: XYZ) => [x, y, z].map((v) => +v.toFixed(3))
    const near = (l: Lamp, p: XYZ) => Math.hypot(l.x - p.x, l.z - p.z) < 20
    const patches = lamps.flatMap(({ l, at }) =>
      (['boden', 'mauer'] as const).flatMap((surface) => {
        const around = spots.filter((q) => q.surface === surface && near(l, q.p))
        return (['licht', 'dunkel'] as const).map((role) => ({
          name: `Laterne ${Math.round(at.distance)} m`,
          surface,
          role: role as 'licht' | 'dunkel' | 'kontrolle',
          places: around.filter((q) => expected(l, all, q.p, q.n) === role).map((q) => flat(q.p)),
        }))
      }),
    )
    // The same surfaces where no lamp reaches. Whatever moves here is not lamplight.
    const dark = spots.filter((q) => all.every((l) => !near(l, q.p) || pool(l, q.p) < UNLIT))
    for (let m = from; m < to; m += 8)
      for (const surface of ['boden', 'mauer'] as const)
        patches.push({
          name: `Kontrolle ${Math.round(m)} m`,
          surface,
          role: 'kontrolle',
          places: dark
            .filter((q) => q.surface === surface && q.m >= m && q.m < m + 8)
            .map((q) => flat(q.p)),
        })
    // film.py has to know surfaces that are too small as well, to report its coverage.
    const usable = patches.filter((q) => q.places.length > 0)
    expect(usable.some((q) => q.role !== 'kontrolle')).toBe(true)
    await writeFile(
      target!,
      // renderer.ts moves the start view aside with setViewOffset.
      JSON.stringify({
        ...ride,
        shift: ride.view === 'home' ? [-0.207, 0.071] : [0, 0],
        frames,
        lenses: lamps.map(({ l }) => flat(l)),
        patches: usable,
      }),
    )
    console.info(usable.map((q) => `${q.name} ${q.surface} ${q.role} ${q.places.length}`).join('\n'))
  },
  60000,
)
