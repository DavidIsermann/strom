import type { CompanionStyle } from '../ausfahrt'
import { jerseyPrint } from '../rider/artwork'
import { circuits, type RouteId } from './course'
import { preparePartnerLane, type PartnerProfile } from './partnerLane'

export type Pattern = { print: Uint8Array<ArrayBuffer>; lane?: PartnerProfile }

self.onmessage = ({ data }: MessageEvent<{ route?: RouteId; style: CompanionStyle }>) => {
  const lane = data.route ? preparePartnerLane(circuits[data.route]) : undefined
  const print = jerseyPrint(data.style).image.data as Uint8Array<ArrayBuffer>
  const transfer: Transferable[] = [print.buffer]
  if (lane) transfer.push(lane.clear.buffer, lane.right.buffer)
  self.postMessage({ lane, print } satisfies Pattern, { transfer })
}
