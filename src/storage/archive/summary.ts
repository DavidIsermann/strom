import type { Entry } from '../journal'

export function archiveSummary({ route, source, startedAt, state }: Entry) {
  const { distanceM, seconds } = state.frame
  return { route, source, startedAt, distanceM, seconds }
}
