import { textures } from './textures'

const sounds = textures()
self.postMessage(sounds, { transfer: Object.values(sounds).map(({ samples }) => samples.buffer) })
