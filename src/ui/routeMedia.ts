import { route } from '../paderborn-course'
import type { RouteId } from '../world/course'

// Until the next data release the Paderborn films are an optional set.
// Do not request absent files when browsing, saving or viewing an older ride.
export const hasFilm = (id: RouteId) => id !== 'haxterberg' || import.meta.env.STROM_PADERBORN_PREVIEWS

const skies = {
  day: ['#3a91a1', '#ffe4a0', '#709878', '#225d4d'],
  sunset: ['#604966', '#ffb478', '#995963', '#533d57'],
  dusk: ['#122748', '#986889', '#3c4964', '#172e43'],
}
const stills = new Map<string, string>()

/** The actual elevation profile behind the glider, also when the media pack is missing. */
export function routePicture(file: string) {
  if (!file.startsWith('haxterberg-') || hasFilm('haxterberg')) return '/scenes/' + file
  const light = file.split(/[.-]/)[1] as keyof typeof skies
  const cached = stills.get(light)
  if (cached) return cached
  const [sky, horizon, hills, valley] = skies[light]
  const ridge = []
  for (let i = 0; i < route.length; i += 28)
    ridge.push(Math.round((i * 1600) / route.length) + ' ' + Math.round(600 - route[i].y * 1.65))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
    <defs><linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="${sky}"/><stop offset=".62" stop-color="${horizon}"/>
    </linearGradient></defs>
    <path fill="url(#sky)" d="M0 0H1600V900H0Z"/>
    <circle cx="1190" cy="413" r="82" fill="#fff5c6" opacity=".8"/>
    <path fill="${hills}" d="M${ridge.join(' ')}H1600V900H0Z"/>
    <path fill="${valley}" d="M0 520Q360 440 820 600T1600 499V900H0Z"/>
    <path fill="#102f33" d="M0 650Q540 820 990 677T1600 655V900H0Z"/>
    <path fill="#fffae9" transform="translate(1040 305) rotate(-15)"
      d="M-145 0L-8 5Q-4-3 4 2L8 5L145 0L142 4L6 13L3 15L2 29L22 30V33H-22V30L-2 29L-3 15L-6 13L-142 4Z"/>
  </svg>`
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg)
  stills.set(light, url)
  return url
}
