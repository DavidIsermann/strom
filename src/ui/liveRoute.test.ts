import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { CourseSheet, MiniMap } from './Map'

vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)

it('keeps the rider on the profile across the zero point and in later laps', () => {
  const ride = new Workout(undefined, defaults)
  const { length } = ride.course
  ride.previewAt(length - 500)
  ride.start('demo')
  const frame = ride.frame
  const at = (metres: number) => {
    vi.spyOn(ride, 'frame', 'get').mockReturnValue({ ...frame, distanceM: metres })
    const html = renderToStaticMarkup(
      createElement(CourseSheet, { ride, planning: false, pace: 0.4, close() {}, open() {} }),
    )
    return {
      left: Number(/class="route-from" style="left:([\d.]+)px/.exec(html)![1]),
      lap: /Runde (?:<!-- -->)?(\d+)/.exec(html)![1],
      ridden: [...html.matchAll(/<rect x="([\d.]+)" width="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]),
    }
  }
  const before = at(100)
  expect(before.left).toBeGreaterThan(1400)
  expect(before.ridden).toHaveLength(1)
  const after = at(800)
  expect(after.left).toBeCloseTo(48 + (300 / length) * 1504, 0)
  expect(after.ridden).toHaveLength(2)
  const third = at(2 * length + 800)
  expect(third.left).toBeCloseTo(after.left, 0)
  expect(third.lap).toBe('3')
})

it('shows the same destination on the live map and the profile across the course origin', () => {
  const ride = new Workout(undefined, { ...defaults, targetKm: 0.8 })
  const { length } = ride.course
  ride.previewAt(length - 500)
  ride.start('demo')
  const map = () =>
    renderToStaticMarkup(
      createElement(CourseSheet, { ride, planning: false, pace: 0.4, close() {}, open() {} }),
    )
  const mini = () => renderToStaticMarkup(createElement(MiniMap, { ride, open() {} }))
  const goal = map()
  expect(goal).toContain('class="route-start route-finish"')
  expect(Number(/class="route-to" style="left:([\d.]+)px/.exec(goal)![1])).toBeCloseTo(
    48 + (300 / length) * 1504,
    0,
  )
  expect(mini()).toContain('class="map-finish"')
  ride.updateProfile({ showFinish: false })
  expect(map()).not.toContain('class="route-to"')
  expect(mini()).not.toContain('class="map-finish"')
  ride.updateProfile({ showFinish: true })
  const frame = ride.frame
  vi.spyOn(ride, 'frame', 'get').mockReturnValue({ ...frame, distanceM: 841 })
  expect(mini()).not.toContain('class="map-finish"')
  expect(map()).not.toContain('class="route-to"')
})
it('avoids a false finish in the first lap of a multi-lap ride', () => {
  const ride = new Workout(undefined, { ...defaults, targetKm: 18 })
  ride.start('demo')
  const mini = () => renderToStaticMarkup(createElement(MiniMap, { ride, open() {} }))
  expect(mini()).not.toContain('class="map-finish"')
  const frame = ride.frame
  vi.spyOn(ride, 'frame', 'get').mockReturnValue({ ...frame, distanceM: 17830 })
  expect(mini()).toContain('class="map-finish"')
})
