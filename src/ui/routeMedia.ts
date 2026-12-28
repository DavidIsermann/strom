import type { RouteId } from '../world/course'

// The existing asset pack predates the eastern loop. Keep reports and the
// start screen offline even if only part of the optional pack is present.
export function hasFilm(id: RouteId) {
  return id !== 'grafenberg' || import.meta.env.STROM_GRAFENBERG_PREVIEWS
}

const skies = {
  day: ['#135381', '#72caca', '#fffacb', '#41878b', '#186159', '#293c2e'],
  sunset: ['#302d63', '#ed7e64', '#ffdd83', '#aa6966', '#623749', '#301f35'],
  dusk: ['#091833', '#34528c', '#f79870', '#424267', '#202c4c', '#101c2b'],
}
const stills = new Map<string, string>()

/** Illustrated view over the gliding field. No network fallback for missing films. */
export function routePicture(file: string) {
  if (!file.startsWith('grafenberg-') || hasFilm('grafenberg')) return '/scenes/' + file
  const light = file.split(/[.-]/)[1] as keyof typeof skies
  const cached = stills.get(light)
  if (cached) return cached
  const [zenith, sky, horizon, ridge, valley, wood] = skies[light]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="${zenith}"/><stop offset=".46" stop-color="${sky}"/><stop offset=".66" stop-color="${horizon}"/>
    </linearGradient>
    <g id="tree"><path d="M-1 0L-3-39 1-41 3 0Z"/><path d="M0-12C-18-11-26-26-20-35Q-27-50-14-55Q-14-72 0-73Q18-70 13-59Q24-57 18-42Q27-39 19-24Q17-17 0-12"/></g>
  </defs>
  <path fill="url(#sky)" d="M0 0H1600V900H0Z"/>
  <circle cx="1235" cy="${light === 'dusk' ? 223 : 457}" r="${light === 'dusk' ? 24 : 82}" fill="#fffbd0" opacity=".92"/>
  <path fill="${ridge}" d="M0 485Q311 458 725 557Q930 441 1132 517Q1204 542 1300 533Q1460 498 1600 502V900H0Z"/>
  <path fill="${valley}" d="M0 521Q380 555 723 506Q910 485 1210 614Q1430 518 1600 539V900H0Z"/>
  <path fill="#fff4d6" opacity=".28" d="M0 590Q681 506 1170 607T1600 641V900H0Z"/>
  <g fill="${wood}"><path d="M0 486Q420 533 800 655Q1210 783 1600 553V900H0Z"/>
  <use href="#tree" transform="translate(776 654) scale(1.7)"/><use href="#tree" transform="translate(738 649) scale(1.2)"/>
  <use href="#tree" transform="translate(860 675) scale(.8)"/><use href="#tree" transform="translate(908 684) scale(1.4)"/>
  <use href="#tree" transform="translate(1440 627) scale(1.8)"/><use href="#tree" transform="translate(1500 614) scale(2.6)"/>
  <use href="#tree" transform="translate(1557 614) scale(2)"/></g>
  <path fill="#fffced" transform="translate(1100 328) rotate(-17)" d="M-190-6L-184-2 -10 3Q-3-9 5-2L10 3 181-3 186-8 184 2 9 13 3 20 1 43 23 45 21 49 -20 49 -22 45 -3 43 -5 19 -11 13 -188 1Z"/>
  </svg>`
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg)
  stills.set(light, url)
  return url
}
