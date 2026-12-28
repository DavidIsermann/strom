import { expect, test } from '@playwright/test'

test('the welcome page has its own full screen button', async ({ page }) => {
  await page.goto('/')
  const button = page.locator('.welcome-fullscreen')
  await expect(button).toHaveAccessibleName('Vollbild')
  await button.click()
  await expect(button).toHaveAccessibleName('Vollbild beenden')
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await button.click()
  await expect(button).toHaveAccessibleName('Vollbild')
  // The route page keeps the one in its menu bar.
  await page.locator('.welcome-row .lane-button').click()
  await expect(button).toHaveCount(0)
  await expect(page.locator('.menu-bar').getByRole('button', { name: 'Vollbild' })).toBeVisible()
})
