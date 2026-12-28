import { test, expect, type Page } from '@playwright/test'
import { enter } from './start'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function count(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('strom-local')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await Promise.all(
        ['rides', 'chunks'].map(
          (name) =>
            new Promise<number>((resolve, reject) => {
              const request = db.transaction(name).objectStore(name).count()
              request.onsuccess = () => resolve(request.result)
              request.onerror = () => reject(request.error)
            }),
        ),
      )
    } finally {
      db.close()
    }
  })
}

test('the opt-in example is local, interactive, read-only and outside of the journal', async ({
  page,
}) => {
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  await page.goto('/')
  const click = (name: string) => button(page, name).click()
  await enter(page)
  await click('Dashboard')
  await click('Beispieldaten ansehen')
  await expect(page.locator('.dash-row')).toHaveCount(10)
  await expect(page.locator('.dash-summary')).toContainText('zum Vorzeitraum')
  await expect(page.locator('dialog')).not.toContainText('Zone 2')
  await click('7 Tage')
  await expect(page.locator('.dash-row')).toHaveCount(3)
  await page
    .getByRole('group', { name: 'Strecke filtern' })
    .getByRole('button', { name: 'Große Rheinschleife' })
    .click()
  await expect(page.locator('.dash-row')).toHaveCount(1)
  await click('12 Wochen')
  await page.locator('.dash-metrics button').filter({ hasText: 'Ø Leistung' }).click()
  await expect(page.locator('.lane-marks > b')).not.toHaveCount(0)
  const chart = page.locator('dialog[open]').getByRole('slider')
  await expect(chart).toHaveAttribute('aria-label', 'Ø Leistung im Verlauf')
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuenow', '0')
  await chart.press('ArrowRight')
  await expect(chart).toHaveAttribute('aria-valuenow', '1')
  await expect(page.locator('.data-hint')).toContainText(/Fahrt/)
  await page.locator('.dash-row').first().click()
  await expect(page.locator('.report-map svg[role="img"]')).toBeVisible()
  await expect(page.locator('.report-tools')).toHaveCount(0)
  await expect(page.locator('.report-status')).toContainText('Beispieldaten')
  await click('Tempo')
  await chart.press('Home')
  const marker = page.locator('.report-map svg[role="img"]>g').last()
  const origin = await marker.getAttribute('transform')
  await chart.press('PageUp')
  await expect(marker).not.toHaveAttribute('transform', origin!)
  await page.keyboard.press('Escape')
  await click('Beispieldaten verlassen')
  await expect(page.locator('.dash-row')).toHaveCount(0)
  await expect(page.locator('.dash-empty')).toBeVisible()
  expect(await count(page)).toEqual([0, 0])
  expect(errors).toEqual([])
})

test('a saved demo survives reload, exports and is excluded from training totals', async ({ page }) => {
  const click = (name: string) => button(page, name).click()
  await page.goto('/')
  await click('Probefahrt')
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  await expect(page.getByRole('group', { name: 'Fahrzeit' })).not.toContainText('00:00:00')
  await click('Beenden')
  await click('Fahrt speichern')
  await expect(page.locator('.report-status')).toContainText('Fahrt gespeichert')
  expect(await count(page)).toEqual([1, 1])
  await expect(page.locator('.report')).not.toContainText('Zone 2')
  for (const name of ['TCX', 'CSV']) {
    const [download] = await Promise.all([page.waitForEvent('download'), click(name)])
    expect(download.suggestedFilename()).toMatch(/^Strom-Probe-/)
    expect(download.suggestedFilename().endsWith('.' + name.toLowerCase())).toBe(true)
  }
  await page.reload()
  await enter(page)
  await click('Dashboard')
  await expect(page.locator('.dash-empty')).toBeVisible()
  await click('Probefahrten')
  await expect(page.locator('.dash-row')).toHaveCount(1)
  await page.locator('.dash-row').first().click()
  await click('Fahrt löschen')
  await click('Abbrechen')
  expect(await count(page)).toEqual([1, 1])
  await click('Fahrt löschen')
  await click('Löschen')
  await expect(page.locator('.dash-empty')).toBeVisible()
  expect(await count(page)).toEqual([0, 0])
})

test('a local archive validates, skips duplicates and restores a deleted demo after confirmation', async ({
  page,
}) => {
  test.setTimeout(80000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const click = (name: string) => button(page, name).click()
  await page.goto('/')
  await click('Probefahrt')
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  await expect(page.getByRole('group', { name: 'Fahrzeit' })).not.toContainText('00:00:00')
  await click('Beenden')
  await click('Fahrt speichern')
  await click('Zum Dashboard')
  const summary = await page.locator('.dash-row').first().innerText()
  await click('Sicherung')
  const chooser = page.getByLabel('Sicherungsdatei')
  const [backup] = await Promise.all([page.waitForEvent('download'), click('Alle Fahrten sichern')])
  expect(backup.suggestedFilename()).toMatch(/^Strom-\d{4}-\d{2}-\d{2}\.strom\.gz$/)
  const saved = await backup.path()
  await chooser.setInputFiles(saved)
  await expect(page.locator('.backup-copy')).toContainText('bereits in diesem Browser')
  await expect(button(page, '1 Fahrt übernehmen')).toHaveCount(0)
  expect(await count(page)).toEqual([1, 1])
  await click('Zurück')
  await page.locator('.dash-row').first().click()
  await click('Fahrt löschen')
  await click('Löschen')
  await expect(page.locator('.dash-empty')).toBeVisible()
  await click('Sicherung')
  await expect(button(page, 'Alle Fahrten sichern')).toHaveCount(0)
  await chooser.setInputFiles({
    name: 'kaputt.strom.gz',
    mimeType: 'application/gzip',
    buffer: Buffer.from('invalid'),
  })
  const backupError = page.locator('.backup').getByRole('alert')
  await expect(backupError).toBeVisible()
  await expect(backupError).toContainText('beschädigt')
  expect(await count(page)).toEqual([0, 0])
  await chooser.setInputFiles(saved)
  await expect(button(page, '1 Fahrt übernehmen')).toBeVisible()
  await click('Vorschau schließen')
  expect(await count(page)).toEqual([0, 0])
  await chooser.setInputFiles(saved)
  await expect(button(page, '1 Fahrt übernehmen')).toBeVisible()
  expect(await count(page)).toEqual([0, 0])
  await click('1 Fahrt übernehmen')
  await expect(page.locator('.backup').getByRole('status')).toContainText('1 Fahrt übernommen')
  expect(await count(page)).toEqual([1, 1])
  await click('Zum Dashboard')
  await expect(button(page, 'Probefahrten')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.dash-row')).toHaveCount(1)
  expect(await page.locator('.dash-row').innerText()).toBe(summary)
  await page.reload()
  await enter(page)
  await click('Dashboard')
  await expect(page.locator('.dash-empty')).toBeVisible()
  await click('Probefahrten')
  await page.locator('.dash-row').first().click()
  await expect(page.locator('.report-map svg[role="img"]')).toBeVisible()
  expect(await count(page)).toEqual([1, 1])
  expect(errors).toEqual([])
})

test('shows the track and position even if the detailed street layer is delayed', async ({ page }) => {
  let release!: () => void
  let stalled = false
  let height = 0
  const pause = new Promise<void>((done) => {
    release = done
  })
  await page.route(
    /\/(?:assets\/cartography-[^/]+\.js|src\/cartography\/index\.ts)(?:\?.*)?$/,
    async (route) => {
      stalled = true
      await pause
      await route.continue()
    },
  )
  const atlas = page.locator('.report-map > svg[role="img"]')
  const districts = atlas.locator('path[fill="#444e60"]')
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await enter(page)
    await button(page, 'Dashboard').click()
    await button(page, 'Beispieldaten ansehen').click()
    await page.locator('.dash-row').first().click()
    await expect(atlas).toBeVisible()
    await expect(atlas.locator('g[transform] > circle').last()).toBeVisible()
    await expect.poll(() => stalled).toBe(true)
    await expect(districts).toHaveAttribute('d', '')
    height = (await atlas.boundingBox())!.height
  } finally {
    release()
  }
  await expect(districts).toHaveAttribute('d', /M/, { timeout: 15_000 })
  expect((await atlas.boundingBox())!.height).toBeCloseTo(height, 1)
})
