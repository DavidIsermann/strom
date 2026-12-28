import { expect, test, type Page } from '@playwright/test'

const place = (p: Page) => p.locator('.place span')
const pause = (p: Page) => p.locator('.motion')
const step = (p: Page) => p.locator('.next')
const format = { width: 390, height: 844 }
const quarterTurn = { width: 844, height: 390 }

test('a change of city keeps the same rider, even when scrolling backwards or rotating the phone', async ({
  page,
}) => {
  await page.setViewportSize(format)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const response = await page.goto('/entdecken/')
  expect(response?.status()).toBe(200)
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await expect(pause(page)).toHaveAttribute('aria-label', 'Animation abspielen')
  const rider = page.locator('.cyclist')
  const box = await rider.boundingBox()
  await step(page).click()
  await expect(place(page)).toHaveText('Bahnhof Grunewald')
  expect(await rider.boundingBox()).toEqual(box)
  await page.setViewportSize(quarterTurn)
  await expect(page.locator('.plate img').first()).toHaveAttribute('src', /rhein-wide.webp/)
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 3000 }).toBe(390)
  await expect(place(page)).toHaveText('Bahnhof Grunewald')
  await page.keyboard.press('ArrowRight')
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await page.setViewportSize(format)
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 3000 }).toBe(1688)
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await page.keyboard.press('ArrowLeft')
  await expect(place(page)).toHaveText('Bahnhof Grunewald')
  expect(await rider.boundingBox()).toEqual(box)
  await pause(page).click()
  await expect(pause(page)).toHaveAttribute('aria-label', 'Animation anhalten')
  await pause(page).click()
  await page.getByRole('link', { name: 'App öffnen' }).click()
  await expect(page.getByRole('region', { name: 'Startseite' })).toBeVisible()
})

test('missing plates are skipped in both directions and return in the other format', async ({
  page,
}) => {
  await page.setViewportSize(format)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/grunewald-tall.webp', (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await step(page).click()
  await expect(place(page)).toHaveText('Oberkasseler Brücke', { timeout: 2400 })
  await page.keyboard.press('ArrowLeft')
  await expect(place(page)).toHaveText('Rheinuferpromenade')
  await page.keyboard.press('ArrowRight')
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await page.setViewportSize(quarterTurn)
  await expect(page.locator('.plate img').first()).toHaveAttribute('src', /rhein-wide.webp/)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(780)
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await page.keyboard.press('ArrowLeft')
  await expect(place(page)).toHaveText('Bahnhof Grunewald')
})

test('the first scene can fail on a device with no 3D, without hiding the rider or app link', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.route('**/rhein-wide.webp', (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist img')).toBeVisible()
  await expect(pause(page)).toBeHidden()
  await expect(place(page)).toHaveText('Bahnhof Grunewald', { timeout: 2000 })
  await step(page).click()
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await expect(page.getByRole('link', { name: 'App öffnen' })).toHaveAttribute('href', '/')
})

test('single surviving scene stays usable when a second plate disappears at a different aspect ratio', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/panorama/*-wide.webp', (r) =>
    r.request().url().includes('messedamm-') ? r.continue() : r.fulfill({ status: 404 }),
  )
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await expect(place(page)).toHaveText('Messedamm')
  await expect(step(page)).toBeHidden()
  await expect(page.getByRole('navigation')).toBeHidden()
  await page.setViewportSize(format)
  await expect(page.locator('.plate img').last()).toHaveAttribute('src', /messedamm-tall.webp/)
  await expect(step(page)).toBeVisible()
  await expect(place(page)).toHaveText('Messedamm')
  await expect(step(page)).toHaveText('Zum Anfang')
  await step(page).click()
  await expect(place(page)).toHaveText('Rheinuferpromenade')
})

test('paused rider stays put and no workout is opened during a scroll or a resize', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await pause(page).click()
  await expect(pause(page)).toHaveAttribute('aria-label', 'Animation abspielen')
  const canvas = page.locator('canvas')
  const box = await canvas.boundingBox()
  for (const n of [0.33, 1.3, 1.5, 2.4, 2.7, 1.4]) {
    await page.evaluate((pos) => window.scrollTo(0, innerHeight * pos), n)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(Math.round(n * 900))
    expect(await canvas.boundingBox()).toEqual(box)
  }
  await expect(page.locator('.wipe')).toBeVisible()
  await page.setViewportSize(format)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(Math.round(1.4 * 844))
  await expect(page.locator('.wipe')).toBeVisible()
  await expect(pause(page)).toHaveAttribute('aria-label', 'Animation abspielen')
  expect(
    requests.filter(
      (url) => url.includes('/local/ble') || url.includes('/scenes/') || url.includes('/terrain/'),
    ),
  ).toEqual([])
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(errors).toEqual([])
})

test('two failed wide plates keep Messedamm selected through scrolling and repeated turns', async ({
  page,
}) => {
  await page.setViewportSize(format)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(/\/(grunewald|bruecke)-wide\.webp$/, (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await page.keyboard.press('End')
  await expect(place(page)).toHaveText('Messedamm')
  for (const size of [quarterTurn, { width: 640, height: 360 }, format, quarterTurn]) {
    const stops = size === format ? 4 : 2
    await page.setViewportSize(size)
    await expect(page.locator('nav button:visible')).toHaveCount(stops)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(size.height * (stops - 1))
    await expect(page.locator('[aria-current=step]')).toHaveAccessibleName('Berlin, Messedamm')
    await expect(place(page)).toHaveText('Messedamm')
    await expect(step(page)).toHaveText('Zum Anfang')
  }
  await page.keyboard.press('ArrowLeft')
  await expect(place(page)).toHaveText('Rheinuferpromenade')
  await page.keyboard.press('ArrowRight')
  await expect(place(page)).toHaveText('Messedamm')
})

test('a panorama outage leaves a static title and a working local app link', async ({ page }) => {
  await page.setViewportSize(format)
  await page.route('**/panorama/*', (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  await expect(page.locator('.caption')).toBeHidden()
  await expect(page.locator('.cyclist')).toBeHidden()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /Strom Indoor Cycling/i })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(format.height)
  const open = page.getByRole('link', { name: 'App öffnen' })
  await expect(open).toHaveAttribute('href', '/')
  await page.keyboard.press('Tab')
  await expect(open).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Startseite' })).toBeVisible()
})

test('a failed orientation stops rendering until the same place can be shown again', async ({
  page,
}) => {
  await page.setViewportSize(format)
  await page.route('**/panorama/*-wide.webp', (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  const live = page.locator('.cyclist.live')
  await expect(live).toBeVisible()
  await page.evaluate(() => scrollTo(0, innerHeight * 2))
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await page.setViewportSize(quarterTurn)
  await expect(live).toBeHidden()
  await expect(pause(page)).toBeHidden()
  const scheduled = await page.evaluate(async () => {
    const frame = window.requestAnimationFrame
    let count = 0
    window.requestAnimationFrame = (cb) => {
      count++
      return frame(cb)
    }
    await new Promise<void>((done) => frame(() => frame(() => frame(() => done()))))
    window.requestAnimationFrame = frame
    return count
  })
  expect(scheduled).toBe(0)
  await page.setViewportSize(format)
  await expect(live).toBeVisible()
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(format.height * 2)
  await expect(pause(page)).toHaveAttribute('aria-label', 'Animation anhalten')
})

test('a missing still only hides the panoramas if WebGL also fails', async ({ page }) => {
  await page.route('**/panorama/rider.webp', (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.locator('.world')).toBeHidden()
  await page.setViewportSize(format)
  await expect(page.locator('.caption')).toBeHidden()
  await expect(page.getByRole('link', { name: 'App öffnen' })).toBeVisible()
})

test('a missing bridge light direction cannot interrupt scrolling or the live rider', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/panorama/lights.json', async (r) => {
    const json = await (await r.fetch()).json()
    delete json.bruecke.direction
    await r.fulfill({ json })
  })
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  for (const name of ['Bahnhof Grunewald', 'Oberkasseler Brücke', 'Messedamm']) {
    await page.keyboard.press('ArrowRight')
    await expect(place(page)).toHaveText(name)
  }
  expect(errors).toEqual([])
  await expect(pause(page)).toBeVisible()
})

test('the place clears the app link on short and nearly square screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/entdecken/')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('nav button').nth(2).click()
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  for (const [width, height] of [
    [412, 380],
    [320, 320],
    [320, 460],
    [375, 500],
    [550, 500],
    [760, 681],
  ]) {
    await page.setViewportSize({ width, height })
    const gap = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      return box('.place').top - box('header').bottom
    })
    expect(gap, `${width} × ${height}`).toBeGreaterThanOrEqual(6)
  }
})

test('short landscape captions and app link clear the front wheel and helmet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/entdecken/')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('nav button').nth(1).click()
  await expect(place(page)).toHaveText('Bahnhof Grunewald')
  for (const [width, height] of [
    [320, 280],
    [360, 320],
    [390, 348],
    [430, 374],
    [490, 434],
    [568, 320],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
            const rider = box('.cyclist')
            // Conservative bounds of the front rim, helmet and arm in the transparent rider crop.
            if (Math.abs(rider.height - box('.world').height * 0.72) > 1) return false
            const bounds = [box('.place'), box('h2'), box('.route')]
            const textEdge = Math.max(...bounds.map((rect) => rect.right))
            const app = box('.open')
            return (
              textEdge < rider.left + rider.width * 0.18 &&
              (app.left - 6 > rider.left + rider.width * 0.61 ||
                app.bottom + 5 < rider.top + rider.height * 0.11) &&
              box('header').bottom < box('.place').top &&
              box('footer').top > box('.route').bottom
            )
          }),
        { message: width + ' × ' + height, timeout: 1000 },
      )
      .toBe(true)
    await expect(page.getByRole('link', { name: 'App öffnen' })).toBeVisible()
  }
})

test('the next stop is named when only views of the same city remain', async ({ page }) => {
  await page.setViewportSize(quarterTurn)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(/\/(grunewald|messedamm)-wide\.webp$/, (r) => r.fulfill({ status: 404 }))
  await page.goto('/entdecken/')
  await expect(page.locator('nav button:visible')).toHaveCount(2)
  await expect(step(page)).toHaveAccessibleName('Oberkasseler Brücke')
  await step(page).click()
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
  await expect(step(page)).toHaveAccessibleName('Zum Anfang')
})

test('two quick reduced-motion steps are counted before the next paint', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await page.evaluate(() => {
    const next = document.querySelector<HTMLButtonElement>('.next')!
    next.click()
    next.click()
  })
  await expect(place(page)).toHaveText('Oberkasseler Brücke', { timeout: 2400 })
  await page.setViewportSize(format)
  await expect(place(page)).toHaveText('Oberkasseler Brücke')
})

test('a turn between scrolling and painting uses the latest position, even on a shorter screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/entdecken/')
  await expect(page.locator('.cyclist.live')).toBeVisible()
  await pause(page).click()
  await page.evaluate(() => scrollTo(0, innerHeight * 2.7))
  await expect(place(page)).toHaveText('Messedamm')

  for (const [pos, size, label] of [
    [1.4, format, 'Bahnhof Grunewald'],
    [2.7, quarterTurn, 'Messedamm'],
    [1.25, format, 'Bahnhof Grunewald'],
  ] as const) {
    // Defer one paint so the viewport definitely changes before the rider redraws.
    const from = await page.evaluate((target) => {
      const raf = window.requestAnimationFrame.bind(window)
      const pending: FrameRequestCallback[] = []
      window.requestAnimationFrame = (cb) => pending.push(cb)
      window.addEventListener(
        'resize',
        () => {
          window.requestAnimationFrame = raf
          pending.forEach((cb) => raf(cb))
        },
        { once: true },
      )
      const y = Math.round(target * innerHeight)
      scrollTo(0, y)
      return { y: scrollY, expected: y, height: innerHeight }
    }, pos)
    expect(from.y).toBe(from.expected)
    await page.setViewportSize(size)
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBe(Math.round((from.y / from.height) * size.height))
    await expect(place(page)).toHaveText(label)
    await expect(pause(page)).toHaveAttribute('aria-label', 'Animation abspielen')
  }
})
