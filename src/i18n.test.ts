import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => void vi.resetModules())
afterEach(() => vi.unstubAllGlobals())
const load = (stored: string | null) => {
  const values = new Map(stored === null ? [] : [['strom-sprache', stored]])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  })
  return import('./i18n')
}

it('starts in German without a choice, with an unknown one and without storage', async () => {
  for (const stored of [null, 'de', 'fr']) {
    vi.resetModules()
    expect((await load(stored)).t('Fertig', 'Done')).toBe('Fertig')
  }
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem() {
      throw new Error('blocked')
    },
  })
  const { language, chooseLanguage } = await import('./i18n')
  expect(language).toBe('de')
  expect(chooseLanguage('en')).toBe(false)
})

it('reads the stored choice and keeps the open page in one language', async () => {
  const { t, locale, chooseLanguage, storedLanguage } = await load('en')
  expect(t('Fertig', 'Done')).toBe('Done')
  expect(locale).toBe('en-GB')
  expect(chooseLanguage('de')).toBe(true)
  expect(storedLanguage()).toBe('de')
  expect(t('Fertig', 'Done')).toBe('Done')
})
