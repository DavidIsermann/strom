import type { Page } from '@playwright/test'

/** The app opens on the welcome page. Everything else is one click behind it. */
export const enter = (page: Page) =>
  page.getByRole('button', { name: 'Workout starten', exact: true }).click()

/** Keep the selected route and goal, then launch the simulation from the welcome screen. */
export async function tryRoute(page: Page) {
  await page.getByRole('button', { name: 'Strom, zur Startseite', exact: true }).click()
  await page.getByRole('button', { name: 'Probefahrt', exact: true }).click()
}

/** Link the simulated trainer in the hardware panel, which stays open. */
export async function linkTrainer(page: Page) {
  await page.getByRole('button', { name: 'Hardware verbinden', exact: true }).click()
  await page
    .getByRole('region', { name: 'Smarttrainer' })
    .getByRole('button', { name: 'Verbinden', exact: true })
    .click()
}

/** Pick a start point by name in the route page and return to the ride page. */
export async function startAt(page: Page, place: RegExp) {
  await page.getByRole('button', { name: 'Alle Orte', exact: true }).click()
  await page.getByRole('radio', { name: place }).click()
  await page.getByRole('button', { name: 'Hier starten', exact: true }).click()
}
