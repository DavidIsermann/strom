/**
 * German and English side by side. The German text stays where it is used, its translation stands next
 * to it: `t('Fertig', 'Done')`. Names of places and courses are never translated.
 *
 * The language is fixed while the page is open, so constants outside of components may use it as well.
 * `/entdecken/` reads the same key.
 */
export type Language = 'de' | 'en'
const key = 'strom-sprache'

export function storedLanguage(): Language {
  try {
    return localStorage.getItem(key) === 'en' ? 'en' : 'de'
  } catch {
    return 'de' // Blocked site data, or a test without a browser.
  }
}

export const language = storedLanguage()
export const locale = language === 'en' ? 'en-GB' : 'de-DE'
if (typeof document !== 'undefined') document.documentElement.lang = language

export function t<T>(de: T, en: T): T {
  return language === 'en' ? en : de
}

/** Applies on the next load. The caller decides when a reload would not interrupt a ride. */
export function chooseLanguage(next: Language) {
  try {
    localStorage.setItem(key, next)
    return true
  } catch {
    return false
  }
}
