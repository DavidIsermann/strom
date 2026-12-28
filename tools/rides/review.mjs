import { chromium } from '@playwright/test'
import { giveWay } from './courtesy.mjs'
import { graphicsArgs } from './graphics.mjs'

/** One shared entry for standalone scene inspections. */
export async function launchReview(options) {
  const args = graphicsArgs(options.args ?? [])
  const stop = args.includes('--use-angle=swiftshader') ? undefined : await giveWay()
  try {
    const browser = await chromium.launch({ ...options, args })
    if (stop) browser.once('disconnected', stop)
    return browser
  } catch (err) {
    stop?.()
    throw err
  }
}
