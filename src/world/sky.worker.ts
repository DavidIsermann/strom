import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  // A damaged file throws here and reaches the window as an error event.
  const image = new HDRLoader().parse(data)
  self.postMessage(image, { transfer: [image.data!.buffer as ArrayBuffer] })
}
// Only now may the window give its copy of the file away.
self.postMessage('ready')
