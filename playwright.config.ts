import { defineConfig } from '@playwright/test'
import { graphicsArgs } from './tools/rides/graphics.mjs'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.e2e.ts',
  workers: 1,
  globalSetup: './tools/rides/courtesy.mjs',
  timeout: 45_000,
  use: {
    channel: process.env.PW_BROWSER ?? 'chrome',
    launchOptions: { args: ['--mute-audio', ...graphicsArgs()] },
    baseURL: 'http://localhost:5189',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/start.mjs --test-app',
    url: 'http://localhost:5189',
    timeout: 30_000,
  },
})
