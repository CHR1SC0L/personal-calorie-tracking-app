import { useEffect, useRef, useState } from 'preact/hooks'
import { scanPhoto, ScannerMissing } from '../lib/scan'
import { Icon, Page } from './bits'
import { useCamera } from './camera'
import { go, type Screen } from './nav'

/** The part of the picture that's on screen, so what you see is what gets scanned. */
function shoot(video: HTMLVideoElement): Promise<Blob | null> {
  const { videoWidth: w, videoHeight: h, clientWidth, clientHeight } = video
  const zoom = Math.max(clientWidth / w, clientHeight / h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(clientWidth / zoom)
  canvas.height = Math.round(clientHeight / zoom)
  canvas.getContext('2d')!.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92))
}

/** Opens on the camera. A photo from it or from the library is scanned, then fills in quick add. */
export function PhotoScan({ screen }: { screen: Extract<Screen, { s: 'photo' }> }) {
  // The photo being scanned. The camera is off while there is one.
  const [photo, setPhoto] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const library = useRef<HTMLInputElement>(null)
  const running = useRef<AbortController | null>(null)
  const camera = useCamera({ on: !photo, size: [1920, 1440], instead: 'pick a photo from your library' })

  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  const scan = async (picture: Blob) => {
    if (running.current) return
    const mine = (running.current = new AbortController())
    setPhoto(URL.createObjectURL(picture))
    setError('')
    setStatus('Looking at your photo…')
    try {
      const estimate = await scanPhoto(picture, (p) => { if (!mine.signal.aborted) setStatus(p < 1 ? `Getting the scanner, ${Math.floor(p * 100)}%` : 'Looking at your photo…') }, mine.signal)
      if (mine.signal.aborted) return
      if (estimate) return go({ s: 'quick', meal: screen.meal, estimate })
      setError("It can't see any food in that photo. Try one closer up, with the whole plate in view.")
    } catch (e) {
      if (mine.signal.aborted) return
      console.warn(e)
      setError(e instanceof ScannerMissing ? "The scanner is missing from your phone and didn't download. Try again when you have signal." : "That photo didn't scan. Try again, or try another photo.")
    }
    running.current = null
    setPhoto('')
    setStatus('')
  }

  const press = async () => {
    const picture = await shoot(camera.video.current!)
    if (picture) void scan(picture)
  }

  return (
    <Page title="Scan your food">
      {error && camera.problem && <p class="notice" role="alert">{error}</p>}
      {camera.problem && !photo && (
        <div class="notice" role="alert">
          <p>{camera.problem}</p>
          <button class="link" onClick={camera.retry}>Try the camera again</button>
        </div>
      )}
      <div class="viewfinder tall" hidden={!!camera.problem && !photo}>
        <video ref={camera.video} playsInline muted aria-label="Camera view" />
        {photo && <img src={photo} alt="Your photo" />}
        {status ? <p role="status">{status}</p> : error && !camera.problem && <p role="alert">{error}</p>}
      </div>
      <div class="shots">
        <button disabled={!!photo} onClick={() => library.current?.click()}><Icon name="picture" />Library</button>
        <button class="shutter" aria-label="Take photo" disabled={!camera.ready || !!photo} onClick={() => void press()} />
        {camera.torch !== null && <button aria-pressed={camera.torch} onClick={() => void camera.flipTorch()}><Icon name="torch" />{camera.torch ? 'Torch off' : 'Torch on'}</button>}
      </div>
      <input ref={library} type="file" accept="image/*" hidden aria-label="Photo of your food" onChange={(e) => { const [file] = e.currentTarget.files ?? []; e.currentTarget.value = ''; if (file) void scan(file) }} />
    </Page>
  )
}
