import { callSign } from '../rider/club'

const birds = ['EISVOGEL', 'KRANICH', 'MILAN', 'SPERBER', 'KIEBITZ', 'REIHER', 'KORMORAN', 'BUSSARD']

/** A proposal for the dialog, never taken from the jersey, the profile or a device. */
export function suggestAlias() {
  const [bird, number] = crypto.getRandomValues(new Uint8Array(2))
  return callSign(`${birds[bird % birds.length]} ${10 + (number % 90)}`)
}
