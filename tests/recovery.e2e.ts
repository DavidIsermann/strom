import { test, expect, type Page } from '@playwright/test'
import { journal } from './journal'
import { enter, startAt, tryRoute } from './start'

test('resumes a checkpoint after reload and keeps one continuous recording at the chosen start', async ({
  page,
}) => checkRecovery(page, 'ready'))

test('recovers, resumes and commits a recording without WebGL', async ({ page }) => {
  // Deny only 3D context creation, including after reload. Leave 2D maps and the journal intact.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, node, args) {
        if (String(args[0]).includes('webgl')) return null
        return Reflect.apply(target, node, args)
      },
    })
  })
  await checkRecovery(page, 'fallback')
})

async function checkRecovery(page: Page, scene: 'ready' | 'fallback') {
  test.setTimeout(110_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const main = page.locator('main')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const resume = page.getByRole('button', { name: /Probefahrt fortsetzen/ })
  const time = page.getByRole('group', { name: 'Fahrzeit' }).locator('b')
  await page.goto('/')
  await enter(page)
  await click('Strecke')
  await startAt(page, /^Jachthafen /)
  await expect(page.getByRole('button', { name: 'Probefahrt', exact: true })).toHaveCount(0)
  await tryRoute(page)
  await expect(main).toHaveAttribute('data-world', scene, { timeout: 45_000 })
  await expect(main).toHaveAttribute('data-phase', 'riding')
  await expect(page.getByRole('button', { name: 'Sensoren' })).toHaveText('Sensoren')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await journal(page))[1].length, { timeout: 16_000 }).toBeGreaterThan(0)
  const [[before], prior] = await journal(page)
  expect(before).toMatchObject({
    route: 'city',
    startM: 1538,
    source: 'demo',
    status: 'open',
    pauses: [],
  })
  expect(before.state.frame.powerW).toBe(150)
  expect(prior[0].samples.length).toBeGreaterThanOrEqual(5)
  // Reopen the recording before the new tab has finished loading the terrain.
  // Restoring is allowed, but neither a click nor Space may run the clock yet.
  let release!: () => void
  const blocked = new Promise<void>((open) => {
    release = open
  })
  if (scene === 'ready') {
    await page.route(
      '**/terrain/rhine.bin',
      async (route) => {
        await blocked
        await route.continue()
      },
      { times: 1 },
    )
  }
  try {
    await page.reload()
    await resume.click()
    await expect(main).toHaveAttribute('data-phase', 'paused')
    if (scene === 'ready') {
      await expect(main).toHaveAttribute('data-scene', 'loading')
      await expect(page.getByRole('button', { name: 'Weiterfahren' })).toBeDisabled()
      await page.keyboard.press('Space')
      await expect(main).toHaveAttribute('data-phase', 'paused')
    }
  } finally {
    release()
  }
  await expect(main).toHaveAttribute('data-scene', scene, { timeout: 35_000 })
  if (scene === 'fallback') {
    await expect(page.locator('.fallback')).toContainText('Aufzeichnung bleiben aktiv')
  }
  await expect(page.getByText('Lokale Aufzeichnung wiederhergestellt.', { exact: false })).toBeVisible()
  const idleTime = await time.innerText()
  await click('Weiterfahren')
  await expect(main).toHaveAttribute('data-phase', 'riding')
  await expect(time).not.toHaveText(idleTime)
  await click('Beenden')
  await click('Fahrt speichern')
  await expect(page.getByRole('button', { name: '3D-Rückblick', exact: true })).toBeVisible()
  const [rides, chunks] = await journal(page)
  expect(rides).toHaveLength(1)
  const [saved] = rides
  expect(saved).toMatchObject({
    id: before.id,
    startedAt: before.startedAt,
    startM: 1538,
    source: 'demo',
    route: before.route,
    status: 'saved',
  })
  expect(saved.revision).toBeGreaterThan(before.revision)
  expect(saved.pauses).toHaveLength(1)
  expect(saved.pauses[0].at).toBeGreaterThanOrEqual(before.state.frame.seconds)
  expect(saved.pauses[0].duration).toBeGreaterThan(0)
  const samples = chunks.flatMap((chunk) => chunk.samples)
  expect(chunks.every((chunk) => chunk.id === saved.id)).toBe(true)
  expect(samples.slice(0, prior[0].samples.length)).toEqual(prior[0].samples)
  expect(samples.length).toBe(Math.floor(saved.state.frame.seconds))
  expect(samples.length).toBeGreaterThan(Math.floor(saved.pauses[0].at))
  expect(samples.every((s, i) => s.seconds === i + 1)).toBe(true)
  expect(samples.at(-1)?.powerW).toBe(150)
  expect(saved.state.frame.distanceM).toBeGreaterThan(before.state.frame.distanceM)
  await page.reload()
  await enter(page)
  await click('Dashboard')
  await click('Probefahrten')
  await expect(page.locator('.dash-row')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Startseite' })).toBeVisible()
  await expect(resume).toHaveCount(0)
  expect(errors).toEqual([])
}
