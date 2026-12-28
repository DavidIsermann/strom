import { test, expect, type Page } from '@playwright/test'
import { journal } from './journal'

test('a legacy window without Web Locks can still export its copy after a journal conflict', async ({
  context,
  page,
}) => {
  test.setTimeout(75_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  // Use two real app windows sharing the same store. No need for two renderers.
  await context.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, node, args) {
        if (String(args[0]).includes('webgl')) return null
        return Reflect.apply(target, node, args)
      },
    })
  })
  const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
  // Simulate an older tab opened before exclusive recovery was introduced.
  await page.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
  await page.goto('/')
  await click(page, 'Probefahrt')
  await expect(page.getByRole('group', { name: 'Fahrzeit' })).not.toContainText('00:00:00')
  await click(page, 'Pause')
  await expect.poll(async () => (await journal(page))[0][0]?.status).toBe('open')
  const other = await context.newPage()
  other.on('pageerror', (err) => errors.push(err))
  await other.goto('/')
  await other.getByRole('button', { name: /Probefahrt fortsetzen/ }).click()
  await click(other, 'Beenden')
  await click(other, 'Fahrt speichern')
  await expect(other.locator('.report')).toBeVisible()
  const snapshot = await journal(other)
  expect(snapshot[0]).toHaveLength(1)
  expect(snapshot[0][0].status).toBe('saved')
  await other.close()
  await page.bringToFront()
  await click(page, 'Weiterfahren')
  await click(page, 'Pause')
  await click(page, 'Lokale Kopie')
  const localCopy = page.getByRole('dialog', { name: 'Zwei Versionen' })
  await expect(localCopy.getByRole('alert')).toContainText('anderen Fenster')
  for (const kind of ['CSV', 'TCX']) {
    const [download] = await Promise.all([page.waitForEvent('download'), click(page, kind + ' laden')])
    expect(download.suggestedFilename().endsWith('.' + kind.toLowerCase())).toBe(true)
    expect(await download.failure()).toBeNull()
  }
  await click(page, 'Nur diese Kopie schließen')
  await click(page, 'Zurück')
  await expect(page.getByRole('button', { name: 'CSV laden' })).toBeVisible()
  await click(page, 'Nur diese Kopie schließen')
  await click(page, 'Lokale Kopie verwerfen')
  await expect(page.getByRole('region', { name: 'Startseite' })).toBeVisible()
  expect(await journal(page)).toEqual(snapshot)
  expect(errors).toEqual([])
})
