import { test, expect, type Page } from '@playwright/test'
import { enter, linkTrainer } from './start'
import { trainingRig } from './trainingRig'
import { journal } from './journal'

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const mode = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Zielmodus' }).getByRole('button', { name, exact: true }).click()
const input = (page: Page, name: string) => page.locator('.plan-number input[name="' + name + '"]')
const change = (page: Page, fields: Record<string, string>) =>
  Object.entries(fields).reduce(async (ready, [key, value]) => {
    await ready
    await input(page, key).fill(value)
  }, Promise.resolve())
const waitRide = async (page: Page) => {
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 65_000 })
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await expect(page.getByRole('group', { name: 'Leistung', exact: true })).toContainText('90')
}
const control = (page: Page) => page.locator('.enable-drive')
const stop = (page: Page) =>
  page.getByRole('button', { name: 'Rollensteuerung ausschalten', exact: true })

test('personal plan, authorised target, pause, pulse loss and saved phases without a crank sensor', async ({
  page,
}) => {
  test.setTimeout(155_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const rig = await trainingRig(page)
  await page.goto('/')
  await enter(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Puls')
  await click(page, 'Plan übernehmen')
  await expect(input(page, 'min')).toBeFocused()
  await change(page, {
    min: '120',
    max: '140',
    start: '120',
    warmup: '10',
    warmupW: '100',
    main: '30',
    cooldown: '5',
    cooldownW: '60',
  })
  await click(page, 'Plan übernehmen')
  await expect(page.locator('.plan-opener')).toHaveText('120–140 bpm')
  await linkTrainer(page)
  await page
    .getByRole('region', { name: 'Pulssensor' })
    .getByRole('button', { name: 'Verbinden', exact: true })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await expect(page.locator('.target-link')).toContainText('Warm-up')
  await expect(page.locator('.ride-sensors')).toContainText('127 bpm')
  await expect(page.locator('.ride-sensors')).not.toContainText('rpm')
  await click(page, 'Trainingsziel')
  const cap = page.getByRole('textbox', { name: 'Obergrenze in Watt' })
  await expect(cap).toHaveValue('100')
  await cap.fill('0')
  await expect(control(page)).toBeDisabled()
  await cap.fill('401')
  await expect(control(page)).toBeDisabled()
  await cap.fill('130')
  await expect(control(page)).toHaveText('Mit 100 W regeln')
  expect(await rig.calls()).toContain(0x2ad8)
  expect(await rig.writes()).toEqual([])
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 100 W')
  expect(await rig.writes()).toEqual([[0], [1], [0], [7], [5, 100, 0]])
  await expect(page.getByRole('group', { name: 'Leistung', exact: true })).toContainText('90')
  await click(page, 'Trainingsziel')
  await click(page, 'Hauptteil starten')
  await expect(page.locator('.regulator-line')).toContainText('120 W bestätigt')
  await rig.update({ power: 120 })
  await click(page, 'Ziel ändern')
  await change(page, { min: '122', max: '135' })
  await page.locator('.training-page .plan-actions .lane-button').click()
  await expect(page.locator('.phase-body h2')).toHaveText('122–135 bpm')
  await page.keyboard.press('Escape')
  expect((await rig.writes()).filter(([op]) => op === 5)).toEqual([
    [5, 100, 0],
    [5, 120, 0],
  ])
  await click(page, 'Pause')
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
  const afterPause = await rig.writes()
  await click(page, 'Weiterfahren')
  await expect(page.locator('.target-link')).toContainText('Regelung aus')
  await page.keyboard.press('t')
  await expect(cap).toHaveValue('')
  await cap.fill('150')
  await expect(control(page)).toBeEnabled()
  expect(await rig.writes()).toEqual(afterPause)
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 120 W')
  await rig.update({ drop: 'heart' })
  await expect(page.locator('.target-link')).toContainText('Kein aktueller Puls')
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await expect(stop(page)).toHaveCount(0)
  await click(page, 'Trainingsziel')
  await expect(control(page)).toBeDisabled()
  await click(page, 'Cooldown starten')
  await expect(control(page)).toHaveText('Mit 60 W regeln')
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 60 W')
  await click(page, 'Einstellungen')
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Rollensteuerung ausschalten' }),
  ).toBeVisible()
  await click(page, 'Ton')
  const volume = page.getByRole('slider', { name: 'Umgebung' })
  await volume.press('ArrowLeft')
  await expect(volume).toBeFocused()
  await page.keyboard.press('x')
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
  await page.keyboard.press('Escape')
  await expect(stop(page)).toHaveCount(0)
  await click(page, 'Beenden')
  await click(page, 'Fahrt speichern')
  await click(page, 'Trainingsabschnitte')
  const sections = page.getByRole('dialog', { name: /Trainingsabschnitte/ })
  await expect(sections).toContainText('Warm-up')
  await expect(sections).toContainText('Hauptteil')
  await expect(sections).toContainText('Cooldown')
  const warmup = sections.locator('.workout-row').first()
  const details = warmup.getByRole('button', { name: /^Details ab / })
  await expect(details).toHaveAttribute('aria-expanded', 'false')
  await expect(warmup.locator('.workout-details')).toBeHidden()
  await expect(sections.locator('.workout-remarks details')).not.toHaveAttribute('open')
  for (const [width, height] of [
    [1440, 830],
    [1040, 480],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await details.focus()
    await details.press('Space')
    await expect(details).toHaveAttribute('aria-expanded', 'true')
    await expect(warmup.locator('.workout-details')).toBeVisible()
    await expect(warmup.locator('.workout-details')).toContainText('10:00')
    await expect
      .poll(() =>
        sections.evaluate((dialog) =>
          Array.from(
            dialog.querySelectorAll(
              '.workout-head dl, .workout-list, .workout-page, .workout-row, .workout-details:not([hidden])',
            ),
          )
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => element.className),
        ),
      )
      .toEqual([])
    await details.press('Enter')
    await expect(details).toHaveAttribute('aria-expanded', 'false')
    await expect(warmup.locator('.workout-details')).toBeHidden()
  }
  const [[entry], chunks] = await journal(page)
  expect(entry.status).toBe('saved')
  expect(entry.workout).toBeDefined()
  expect(chunks.flatMap((c) => c.samples).length).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('a repeated click cannot skip the main interval or turn the trainer back on', async ({ page }) => {
  test.setTimeout(120_000)
  const rig = await trainingRig(page)
  await page.goto('/')
  await linkTrainer(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Watt')
  await change(page, {
    warmup: '10',
    warmupW: '100',
    main: '20',
    power: '120',
    cooldown: '5',
    cooldownW: '60',
  })
  await click(page, 'Plan starten')
  const editor = page.getByRole('dialog', { name: 'Trainingsziel' })
  const advance = editor.getByRole('button', { name: 'Hauptteil starten', exact: true })
  const cool = editor.getByRole('button', { name: 'Cooldown starten', exact: true })
  await expect(advance).toBeVisible()
  await advance.click()
  // Separate touch taps can both arrive as detail=1 when React replaces the button.
  await expect(cool).toBeVisible()
  await expect(cool).toBeDisabled()
  await expect(cool).toBeEnabled()
  await page.getByRole('textbox', { name: 'Obergrenze in Watt' }).focus()
  await page.keyboard.down('Enter')
  await cool.focus()
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(cool).toBeVisible()
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(editor.locator('.phase-body h2')).toContainText('60 W')
  await expect(control(page)).toHaveText('Mit 60 W regeln')
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 60 W')
  await click(page, 'Trainingsziel')
  await editor.locator('.cut-drive').click()
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
  await expect(control(page)).toBeVisible()
  const afterStop = await rig.writes()
  await expect(control(page)).toBeDisabled()
  await expect(control(page)).toBeEnabled()
  // A second mouse event can arrive even later (OS double-click delay).
  const box = (await control(page).boundingBox())!
  // mouse.click({ clickCount: 2 }) sends an extra first click, which would be a
  // deliberate opt-in here. Send just the trailing press and release.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.up({ clickCount: 2 })
  await expect(control(page)).toBeVisible()
  expect(await rig.writes()).toEqual(afterStop)
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 60 W')
  await page.keyboard.press('x')
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
})

test('a late reset and an unchanged edit both require a fresh opt-in', async ({ page }) => {
  test.setTimeout(120_000)
  const rig = await trainingRig(page)
  await page.goto('/')
  await linkTrainer(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Watt')
  await change(page, { power: '100', cooldown: '5', cooldownW: '60' })
  await click(page, 'Plan starten')
  const editor = page.getByRole('dialog', { name: 'Trainingsziel' })
  const advance = editor.getByRole('button', { name: 'Cooldown starten', exact: true })
  await expect(control(page)).toBeEnabled()

  for (const action of ['Ziel übernehmen', 'Abbrechen']) {
    await click(page, 'Ziel ändern')
    await editor.getByRole('button', { name: action, exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.enable-drive') != null)
    expect.soft(await control(page).isDisabled(), action).toBe(true)
    expect.soft(await advance.isDisabled(), action).toBe(true)
    await expect(control(page)).toBeEnabled()
    await expect(advance).toBeEnabled()
  }
  expect(await rig.writes()).toEqual([])
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 100 W')
  await click(page, 'Trainingsziel')
  await rig.update({ resetDelay: 1200 })
  await editor.locator('.cut-drive').click()
  await expect(editor).toContainText('Steuerung wird beendet')
  // Start counting when the button is first shown. A delayed indication can
  // consume the entire double-tap window while the release notice is visible.
  await page.waitForFunction(() => document.querySelector('.enable-drive') != null)
  expect.soft(await control(page).isDisabled(), 'late reset').toBe(true)
  await expect(control(page)).toBeEnabled()
  expect((await rig.writes()).at(-1)).toEqual([1])
})

test('a read-only trainer stays usable, including starting and stopping plans on the road', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const rig = await trainingRig(page, true)
  await page.goto('/')
  await linkTrainer(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Watt')
  await input(page, 'power').fill('140')
  await click(page, 'Plan starten')
  const editor = page.getByRole('dialog', { name: 'Trainingsziel' })
  await expect(editor).toContainText('keine Wattsteuerung')
  await expect(control(page)).toHaveCount(0)
  await click(page, 'Plan beenden')
  await expect(editor).toContainText('Freie Fahrt')
  await mode(page, 'Puls')
  await change(page, { min: '120', max: '150', start: '100' })
  await click(page, 'Plan starten')
  await expect(editor).toContainText('120–150 bpm')
  await page.keyboard.press('Escape')
  await expect(page.locator('.target-link')).toContainText('120–150 bpm')
  expect(await rig.writes()).toEqual([])
})

test('unconfirmed Reset warns visibly in the ride and its panels without hiding the stop action', async ({
  page,
}) => {
  test.setTimeout(110_000)
  const rig = await trainingRig(page)
  await page.goto('/')
  await linkTrainer(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Watt')
  await input(page, 'power').fill('120')
  await click(page, 'Plan starten')
  const cap = page.getByRole('textbox', { name: 'Obergrenze in Watt' })
  await cap.fill('107')
  await expect(control(page)).toHaveText('Mit 105 W regeln')
  await control(page).click()
  await expect(page.locator('.target-link')).toContainText('Soll 105 W')
  await click(page, 'Live-Statistik')
  const modal = page.locator('dialog[open]')
  await expect(modal.locator('.cut-drive')).toBeVisible()
  await rig.update({ rejectReset: true })
  await modal.locator('.cut-drive').click()
  const warning = page.locator('.motor-alert [role=alert]')
  await expect(warning).toContainText('Die Rolle kann noch auf 105 W stehen')
  await expect(warning).toContainText('Trenne und verbinde')
  await expect(modal.locator('.motor-alert')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.locator('body > .motor-alert')).toContainText('105 W')
  await click(page, 'Einstellungen')
  await expect(modal.locator('.motor-alert')).toContainText('105 W')
  await page.keyboard.press('Escape')
  await click(page, 'Pause')
  await expect(page.locator('body > .motor-alert')).toBeInViewport()
  const writes = await rig.writes()
  expect(writes.slice(-2)).toEqual([[1], [8, 1]])
  expect(writes.filter(([op]) => op === 5)).toEqual([[5, 105, 0]])
})

test('free choice clears both goals, cancelling leaves the plan and the ride goal intact', async ({
  page,
}) => {
  await page.goto('/')
  await enter(page)
  const time = page.getByRole('slider', { name: 'Ziel in Minuten' })
  await time.press('ArrowRight')
  await click(page, 'Trainingsziel')
  await mode(page, 'Watt')
  await input(page, 'power').fill('120')
  await click(page, 'Plan übernehmen')
  await click(page, 'Trainingsziel')
  await mode(page, 'Frei')
  await click(page, 'Abbrechen')
  await expect(page.locator('.plan-opener')).toHaveText('120 W')
  await expect(time).toHaveAttribute('aria-valuetext', '25 min')
  await click(page, 'Trainingsziel')
  await mode(page, 'Frei')
  await click(page, 'Freie Fahrt wählen')
  await expect(page.locator('.plan-opener')).toHaveText('Training')
  await expect(time).toHaveAttribute('aria-valuetext', 'Kein Ziel')
  await expect(page.getByRole('slider', { name: 'Ziel in Runden' })).toHaveAttribute(
    'aria-valuetext',
    'Kein Ziel',
  )
})

test('a pulse workout follows measured time, confirms each step and hands control back', async ({
  page,
}) => {
  // Real elapsed time and the real session clock. Nothing in this test advances
  // a drive timer directly, only the Bluetooth transport is simulated.
  test.setTimeout(215_000)
  const rig = await trainingRig(page)
  const faults: string[] = []
  page.on('pageerror', (err) => faults.push(err.message))
  await page.goto('/')
  await enter(page)
  await click(page, 'Trainingsziel')
  await mode(page, 'Puls')
  await change(page, { min: '130', max: '145', start: '100', main: '3' })
  await click(page, 'Plan übernehmen')
  await linkTrainer(page)
  await rig.update({ pulse: 117 })
  await page
    .getByRole('region', { name: 'Pulssensor' })
    .getByRole('button', { name: 'Verbinden', exact: true })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren', exact: true }).click()
  await waitRide(page)
  await rig.update({ power: 100 })
  await expect(page.locator('.ride-sensors')).toContainText('117 bpm')
  await expect(page.locator('.target-link')).not.toContainText('130–145 bpm')
  await click(page, 'Trainingsziel')
  await page.getByRole('textbox', { name: 'Obergrenze in Watt' }).fill('105')
  const target = page.locator('.target-link')
  const changeArrow = page.locator('.target-change')
  const commands = async () =>
    (await rig.writes()).filter(([op]) => op === 5).map(([, lo, hi]) => lo + 256 * hi)
  const clock = async () =>
    (await page.getByRole('group', { name: 'Fahrzeit', exact: true }).locator('b').innerText())
      .split(':')
      .reduce((n, s) => n * 60 + Number(s), 0)
  const begin = await clock()
  expect(await commands()).toEqual([])
  await control(page).click()
  await expect(target).toContainText('Soll 100 W')
  await expect.poll(commands, { timeout: 84_000, intervals: [300] }).toEqual([100, 105])
  expect((await clock()) - begin).toBeGreaterThanOrEqual(59)
  await expect(changeArrow).toContainText('105')
  await expect(changeArrow.getByRole('img')).toHaveAccessibleName('Erhöht')
  await expect(target).toContainText('Soll 105 W')
  await expect(page.getByRole('group', { name: 'Leistung', exact: true })).toContainText('100')
  const peak = await clock()
  await rig.update({ power: 105, pulse: 151 })
  await expect(changeArrow).toHaveCount(0, { timeout: 9_000 })
  await expect.poll(commands, { timeout: 45_000, intervals: [300] }).toEqual([100, 105, 100])
  expect((await clock()) - peak).toBeGreaterThanOrEqual(29)
  await expect(changeArrow.getByRole('img')).toHaveAccessibleName('Gesenkt')
  await rig.update({ power: 100, pulse: 137 })
  await click(page, 'Pause')
  await expect.poll(async () => (await rig.writes()).at(-1)).toEqual([1])
  await expect(changeArrow).toHaveCount(0)
  await expect(stop(page)).toHaveCount(0)
  await click(page, 'Beenden')
  await click(page, 'Fahrt speichern')
  const [[entry], chunks] = await journal(page)
  expect(entry.status).toBe('saved')
  expect(chunks.flatMap((c) => c.samples).length).toBeGreaterThanOrEqual(89)
  expect(await commands()).toEqual([100, 105, 100])
  expect(faults).toEqual([])
})
