import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { normaliseBarcode } from './barcode'
import { agreement, sharpenBars } from './bars'

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })

/** Reads the middle of the video until it's sure of a product barcode. */
export function watch(video: HTMLVideoElement, onCode: (code: string) => void, onError: () => void): () => void {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let stopped = false
  const agreed = agreement()
  let closer = false
  let fails = 0

  const tick = async () => {
    if (stopped) return
    if (video.readyState >= 2 && video.videoWidth) {
      const w = video.videoWidth
      closer = !closer
      // Every other look takes what's on screen, enlarged and sharpened, for thin, soft or crumpled bars.
      // The ones between are plain, and also read barcodes held sideways.
      const h = Math.round(closer ? Math.min(video.videoHeight, w * 0.75) : video.videoHeight * 0.6)
      const size = closer ? 2160 / w : Math.min(1, 1280 / w)
      canvas.width = Math.round(w * size)
      canvas.height = Math.round(h * size)
      ctx.drawImage(video, 0, (video.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
      try {
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
        if (closer) sharpenBars(image)
        const found = await readBarcodes(image, {
          formats: ['EAN13', 'EAN8', 'UPCA'],
          maxNumberOfSymbols: 1,
        })
        if (stopped) return
        fails = 0
        const code = found[0]?.isValid ? normaliseBarcode(found[0].text) : null
        if (code && agreed(code)) {
          stopped = true
          return onCode(code)
        }
      } catch {
        if (stopped) return
        if (++fails >= 5) return onError()
      }
    }
    setTimeout(tick, 80)
  }
  void tick()
  return () => void (stopped = true)
}
