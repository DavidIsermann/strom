import { test, expect } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import { circuits } from '../src/world/course'
import { insertRide, journal } from './journal'
import { enter } from './start'

test('names a damaged ride and saves the others only on request, without changing the journal', async ({
  page,
}) => {
  test.setTimeout(80_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const { city } = circuits
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 40_000 })
  for (const [id, daysAgo] of [
    ['intact-1', 3],
    ['damaged', 2],
    ['intact-2', 1],
  ] as const) {
    const engine = new RideEngine({ weightKg: 72, bikeKg: 8, ftp: 240 }, (s) => city.gradeAt(s))
    engine.advance(90.5, { powerW: 140 })
    const startedAt = Date.now() - daysAgo * 86_400_000
    const entry: Entry = {
      id,
      route: 'city',
      startM: 0,
      calibrated: true,
      source: 'trainer',
      startedAt,
      updatedAt: startedAt + 90_500,
      targetMinutes: 0,
      pauses: [],
      status: 'saved',
      revision: 1,
      state: engine.snapshot(engine.samples.length),
    }
    await insertRide(page, entry, id === 'damaged' ? engine.samples.slice(0, -5) : engine.samples)
  }
  const before = await journal(page)
  let downloads = 0
  page.on('download', () => downloads++)

  await enter(page)
  await click('Dashboard')
  await click('Sicherung')
  await click('Alle Fahrten sichern')
  const view = page.locator('.backup')
  await expect(view.getByRole('heading', { name: '1 Fahrt ist beschädigt' })).toBeVisible()
  await expect(view.getByRole('alert')).toContainText('Messwerte unvollständig oder ungültig')
  const list = view.getByRole('list', { name: 'Beschädigte Fahrten' })
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list).toContainText(city.title)
  expect(downloads).toBe(0)

  await click('Nicht sichern')
  await expect(list).toHaveCount(0)
  await click('Alle Fahrten sichern')
  const [file] = await Promise.all([page.waitForEvent('download'), click('2 übrige Fahrten sichern')])
  expect(file.suggestedFilename()).toMatch(/^Strom-unvollstaendig-.*\.strom\.gz$/)
  await expect(view.getByRole('status')).toContainText('2 Fahrten, 1 fehlt')
  await expect(page.getByRole('button', { name: '2 übrige Fahrten sichern' })).toHaveCount(0)
  expect(downloads).toBe(1)

  await page.getByLabel('Sicherungsdatei').setInputFiles(await file.path())
  await expect(view.locator('.backup-copy')).toContainText('bereits in diesem Browser')
  expect(await journal(page)).toEqual(before)
  expect(errors).toEqual([])
})
