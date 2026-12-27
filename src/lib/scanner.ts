import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { normaliseBarcode } from './barcode'

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })

/** Reads the middle band of the video until a valid product barcode shows up twice in a row. */
export function watch(video: HTMLVideoElement, onCode: (code: string) => void, onError: () => void): () => void {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let stopped = false
  let last = ''
  let fails = 0

  const tick = async () => {
    if (stopped) return
    if (video.readyState >= 2 && video.videoWidth) {
      const w = video.videoWidth
      const h = Math.round(video.videoHeight * 0.6)
      const size = Math.min(1, 1280 / w)
      canvas.width = Math.round(w * size)
      canvas.height = Math.round(h * size)
      ctx.drawImage(video, 0, (video.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
      try {
        const found = await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), {
          formats: ['EAN13', 'EAN8', 'UPCA'],
          maxNumberOfSymbols: 1,
        })
        if (stopped) return
        fails = 0
        const code = found[0]?.isValid ? normaliseBarcode(found[0].text) : null
        if (code && code === last) {
          stopped = true
          return onCode(code)
        }
        if (code) last = code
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
