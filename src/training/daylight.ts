import type { LightMode } from '../world/sky'
import type { Profile } from './profile'

/** Local hours at which the automatic light changes. Every mood includes its first minute. */
export const lightHours = { day: 6, sunset: 17, dusk: 21 } as const

/** The mood for a local time of day. The date and the season play no part. */
export function lightAt(time: Date): LightMode {
  const hour = time.getHours()
  if (hour < lightHours.day || hour >= lightHours.dusk) return 'dusk'
  return hour < lightHours.sunset ? 'day' : 'sunset'
}

export type LightChoice = LightMode | 'auto'
export const lightChoice = ({ autoLight, light }: Profile): LightChoice => (autoLight ? 'auto' : light)
/** The automatic mode leaves the mood chosen by hand in the profile. */
export const chooseLight = (choice: LightChoice): Partial<Profile> =>
  choice === 'auto' ? { autoLight: true } : { autoLight: false, light: choice }
