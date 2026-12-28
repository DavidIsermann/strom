import { expect, it } from 'vitest'
import { shots, SECONDS, FADE } from '../../tools/welcome/shots.mjs'
import { cities, filmAt, filmLength, outline, shotFade, shotLength } from './welcomeFilm'

const edit = cities.flatMap((c) => c.shots)
it('names the places in the order and at the metres they were filmed', () => {
  expect([SECONDS, FADE]).toEqual([shotLength, shotFade])
  expect(shots.map((s) => [s.route, s.from])).toEqual(edit.map((s) => [s.route, s.from]))
})
it('moves on in the middle of each dissolve and starts again with the film', () => {
  const step = shotLength - shotFade
  expect(filmAt(0)).toEqual({ city: 0, shot: 0 })
  expect(filmAt(step - 0.4)).toEqual({ city: 0, shot: 0 })
  expect(filmAt(step - 0.3)).toEqual({ city: 0, shot: 1 })
  expect(filmAt(4 * step + 1)).toEqual({ city: 1, shot: 0 })
  expect(filmAt(filmLength - 0.5)).toEqual({ city: 1, shot: 3 })
  expect(filmAt(filmLength + 1)).toEqual({ city: 0, shot: 0 })
})
it('keeps every filmed place inside the outline of its city', () => {
  for (const city of cities) {
    const { width, points, lines } = outline(city, 300)
    expect(lines).toHaveLength(city.routes.length)
    for (const { x, y } of points) {
      expect(x).toBeGreaterThanOrEqual(-1)
      expect(x).toBeLessThanOrEqual(width + 1)
      expect(y).toBeGreaterThanOrEqual(-1)
      expect(y).toBeLessThanOrEqual(301)
    }
  }
})
