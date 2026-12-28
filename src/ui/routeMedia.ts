import { route } from '../paderborn-course'
import type { RouteId } from '../world/course'

// Each Paderborn loop has an independent, optional preview pack.
// Do not request absent files when browsing, saving or viewing an older ride.
export function hasFilm(id: RouteId) {
  if (id === 'seentour') return import.meta.env.STROM_SEENTOUR_PREVIEWS
  return id !== 'haxterberg' || import.meta.env.STROM_PADERBORN_PREVIEWS
}

const skies = {
  day: ['#3a91a1', '#ffe4a0', '#709878', '#225d4d'],
  sunset: ['#604966', '#ffb478', '#995963', '#533d57'],
  dusk: ['#122748', '#986889', '#3c4964', '#172e43'],
}
const stills = new Map<string, string>()

/** Independent fallbacks for both routes when one or both packs are missing. */
export function routePicture(file: string) {
  const id = file.split('-')[0]
  if ((id !== 'haxterberg' && id !== 'seentour') || hasFilm(id)) return '/scenes/' + file
  const light = file.split(/[.-]/)[1] as keyof typeof skies
  const cached = stills.get(file)
  if (cached) return cached
  const [sky, horizon, hills, valley] = skies[light]
  const lake = id === 'seentour'
  const ridge = []
  if (!lake)
    for (let i = 0; i < route.length; i += 28)
      ridge.push(Math.round((i * 1600) / route.length) + ' ' + Math.round(600 - route[i].y * 1.65))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
    <defs><linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="${sky}"/><stop offset=".62" stop-color="${horizon}"/>
    </linearGradient></defs>
    <path fill="url(#sky)" d="M0 0H1600V900H0Z"/>
    <circle cx="1190" cy="413" r="82" fill="#fff5c6" opacity=".8"/>
    ${
      lake
        ? `<path fill="${valley}" d="M0 530Q80 500 271 544L583 537Q900 492 1060 537Q1320 472 1600 515V900H0Z"/>
    <path fill="${sky}" d="M0 570H1600V900H0Z"/>
    <path fill="${horizon}" opacity=".72" d="M1100 573h180l-90 13 143 7-221 11 172 6-188 8 99-14-170-10 153-9Z"/>
    <path fill="${hills}" d="M0 581Q75 603 375 642L119 674Q422 699 711 900H0Z"/>
    <path fill="#102f33" d="M1600 624L1290 698L1459 713Q1140 735 774 900H1600Z"/>`
        : `<path fill="${hills}" d="M${ridge.join(' ')}H1600V900H0Z"/>
    <path fill="${valley}" d="M0 520Q360 440 820 600T1600 499V900H0Z"/>
    <path fill="#102f33" d="M0 650Q540 820 990 677T1600 655V900H0Z"/>
    <path fill="#fffae9" transform="translate(1040 305) rotate(-15)"
      d="M-145 0L-8 5Q-4-3 4 2L8 5L145 0L142 4L6 13L3 15L2 29L22 30V33H-22V30L-2 29L-3 15L-6 13L-142 4Z"/>`
    }
  </svg>`
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg)
  stills.set(file, url)
  return url
}
