import { test, expect, type Page } from '@playwright/test'
import { linkTrainer } from './start'
import { trainingRig } from './trainingRig'

/** Screen geometry, including the translucent portion before the end stripes.
 * The dark background is skewed, but at mid-height its edges match the button. */
async function measure(page: Page) {
  return page.locator('.ride-sensors').evaluate((bar) => {
    const rect = (selector: string) => bar.querySelector(selector)!.getBoundingClientRect()
    const { left, right, top, bottom } = bar.getBoundingClientRect()
    const end = parseFloat(getComputedStyle(bar, '::after').width)
    const heart = rect('.pulse svg')
    const unit = rect('.pulse small')
    const digits = rect('.pulse b')
    const cell = rect('.pulse')
    const last = bar.lastElementChild!.getBoundingClientRect()
    const stacked = last.top >= cell.bottom - 1
    const singleRow = !stacked
    // The skewed pseudo-elements deliberately project beyond the button. ScrollWidth
    // includes their tips. Measure the painted area at the actual height of each row.
    const slope = new DOMMatrix(getComputedStyle(bar, '::before').transform).c
    const centre = (top + bottom) / 2
    const tip = (Math.abs(slope) * (bottom - top)) / 2
    const incline = (box: DOMRect) => slope * ((box.top + box.bottom) / 2 - centre)
    const innerLeft = cell.left + (Math.abs(cell.left - left) < 1 ? incline(cell) : 0)
    const innerRight = cell.right + (Math.abs(cell.right - right) < 1 ? incline(cell) - end : 0)
    const fits = Array.from(bar.children).every((item) => {
      const area = item.getBoundingClientRect()
      const start = Math.max(area.left, left + incline(area))
      const stop = Math.min(area.right, right - end + incline(area))
      return Array.from(item.children).every((child) => {
        const bounds = child.getBoundingClientRect()
        return bounds.left >= start && bounds.right <= stop
      })
    })
    const watts = document.querySelector('.metric.watts')!.getBoundingClientRect()
    const actions = document.querySelector('.ride-target')!.getBoundingClientRect()
    const location = document.querySelector('.location')!.getBoundingClientRect()
    return {
      drift: (heart.left + unit.right - innerLeft - innerRight) / 2,
      divider: bar.children.length === 2 ? cell.right - (watts.left + watts.right) / 2 : 0,
      whole: (left + right - watts.left - watts.right) / 2,
      vertical: singleRow ? (heart.top + heart.bottom - top - bottom) / 2 : 0,
      gap: unit.left - digits.right,
      overlaps: actions.right > left && actions.top < bottom && actions.bottom > top,
      grounded: actions.bottom < location.top,
      within: left >= tip && right <= innerWidth - tip && fits,
      stacked,
    }
  })
}

test('heart, pulse and unit stay centred on the visible glass across the ride', async ({ page }) => {
  test.setTimeout(145_000)
  const rig = await trainingRig(page)
  await page.goto('/')
  await linkTrainer(page)
  await page
    .getByRole('region', { name: 'Pulssensor' })
    .getByRole('button', { name: 'Verbinden', exact: true })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 65_000 })
  await page.evaluate(() => document.fonts.ready)
  const sensors = page.locator('.ride-sensors')
  const sizes = [
    [1440, 830],
    [1024, 680],
    [844, 390],
    [720, 530],
    [640, 360],
    [390, 844],
  ] as const
  async function check(cells: number) {
    await expect(sensors).toHaveAttribute('data-cells', String(cells))
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(
        () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const m = await measure(page)
      const where = width + ' px, ' + cells + ' cells ' + JSON.stringify(m)
      expect.soft(Math.abs(m.drift), where).toBeLessThan(1.5)
      expect.soft(Math.abs(m.divider), where).toBeLessThan(1.5)
      expect.soft(Math.abs(m.whole), where).toBeLessThan(1.5)
      expect.soft(Math.abs(m.vertical), where).toBeLessThan(1.5)
      expect.soft(m.gap, where).toBeGreaterThan(0)
      expect.soft(m.gap, where).toBeLessThan(4)
      expect.soft(m.within && !m.overlaps && m.grounded, where).toBe(true)
    }
  }
  await check(1)
  await page.setViewportSize({ width: 1440, height: 830 })
  await page.getByRole('button', { name: 'Trainingsziel', exact: true }).click()
  const plan = page.getByRole('dialog', { name: 'Trainingsziel' })
  await plan.getByRole('button', { name: 'Puls', exact: true }).click()
  for (const [name, value] of Object.entries({ min: '120', max: '145', start: '100', main: '30' })) {
    await plan.locator('input[name="' + name + '"]').fill(value)
  }
  await plan.getByRole('button', { name: 'Plan starten', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.interval-time')).toBeVisible()
  await check(2)
  await rig.update({ pulse: 98 })
  await expect(sensors).toContainText('98 bpm')
  await check(2)
  await rig.update({ pulse: 129, cadence: 106 })
  await expect(sensors).toContainText('106 rpm')
  await check(3)
  expect(await rig.writes()).toEqual([])
})
