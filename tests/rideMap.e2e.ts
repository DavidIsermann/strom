import { expect, test } from '@playwright/test'

test('live route, return button and profile keep separate space when a ride is resized', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'strom.settings.1',
      JSON.stringify({
        route: 'long',
        targetKm: 36.9,
        sound: false,
        light: 'day',
      }),
    ),
  )
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Probefahrt').click()
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 65_000 })
  await button('Pause').click()
  await button('Streckenkarte öffnen').click()
  const map = page.getByRole('dialog', { name: 'Deine Runde' })
  await expect(map.locator('.route-copy h1')).toContainText('Rheinschleife')
  for (const [width, height] of [
    [844, 390],
    [640, 360],
    [568, 320],
    [820, 450],
    [980, 540],
    [1366, 668],
    [1440, 840],
    [768, 1024],
    [390, 722],
    [320, 599],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          map.evaluate((d) => {
            const rect = (q: string) => d.querySelector(q)!.getBoundingClientRect()
            const back = rect('.route-go .lane-button')
            const head = rect('.menu-bar')
            const title = rect('h1'),
              loc = rect('.route-place')
            const profile = rect('.route-profile')
            const pin = rect('.route-from b')
            const failures: string[] = []
            if (title.top < head.bottom) failures.push('head')
            if (title.left < 0 || title.right > innerWidth) failures.push('title')
            if (loc.bottom > back.top) failures.push('place')
            if (back.bottom > Math.min(pin.top, profile.top + 19)) failures.push('profile')
            if (back.left < 0 || back.right > innerWidth || back.bottom > innerHeight)
              failures.push('return')
            if (
              !document
                .elementFromPoint(back.left + back.width / 2, back.top + back.height / 2)
                ?.closest('.lane-button')
            )
              failures.push('hit')
            return failures
          }),
        { message: width + ' × ' + height, timeout: 2500 },
      )
      .toEqual([])
  }
  await button('Zurück zur Fahrt').click()
  await expect(map).toBeHidden()
  await expect(button('Weiterfahren')).toBeVisible()
})
