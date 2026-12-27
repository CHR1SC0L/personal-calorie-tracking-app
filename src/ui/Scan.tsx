import { useEffect, useRef, useState } from 'preact/hooks'
import { normaliseBarcode } from '../lib/barcode'
import { foodByBarcode } from '../lib/db'
import { isComplete } from '../lib/nutrition'
import { lookup } from '../lib/off'
import { emptyFood, offMessage } from './Add'
import { Page } from './bits'
import { swap, type Screen } from './nav'

function cameraMessage(e: unknown): string {
  const name = (e as Error)?.name
  if (name === 'NotAllowedError') return "Camera access is off. Allow it in your phone's settings for this site, or type the number below."
  if (name === 'NotFoundError') return 'No camera found. Type the number below.'
  return "The camera didn't start. Close other apps using it, or type the number below."
}

export function Scan({ screen }: { screen: Extract<Screen, { s: 'scan' }> }) {
  const { meal } = screen
  const [code, setCode] = useState(screen.code ?? '')
  const [camera, setCamera] = useState('')
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState('')
  const [torch, setTorch] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const live = useRef(true)

  useEffect(() => {
    live.current = true
    const seen = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', seen)
    if (screen.code) void find(screen.code)
    return () => {
      live.current = false
      document.removeEventListener('visibilitychange', seen)
    }
  }, [])

  // The camera runs only while nothing has been scanned and the app is on screen.
  useEffect(() => {
    if (code || !visible) return
    let over = false
    let stop = () => {}
    let stream: MediaStream | undefined
    const end = () => {
      over = true
      stop()
      stream?.getTracks().forEach((t) => t.stop())
      setTorch(null)
    }
    void (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('no camera access')
        const [s, scanner] = await Promise.all([
          navigator.mediaDevices
            .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
            .then((got) => {
              if (over) got.getTracks().forEach((t) => t.stop())
              return (stream = got)
            }),
          import('../lib/scanner'),
        ])
        if (over) return
        setCamera('')
        video.current!.srcObject = s
        await video.current!.play()
        if (over) return
        track.current = s.getVideoTracks()[0]
        if ((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setTorch(false)
        stop = scanner.watch(video.current!, (c) => void find(c), () => {
          end()
          setCamera("The scanner didn't load. Type the number below.")
        })
      } catch (e) {
        stream?.getTracks().forEach((t) => t.stop())
        if (!over) setCamera(cameraMessage(e))
      }
    })()
    return end
  }, [code, visible, attempt])

  async function find(c: string) {
    setCode(c)
    setError('')
    navigator.vibrate?.(40)
    try {
      const known = await foodByBarcode(c)
      if (!live.current) return
      if (known) return swap({ s: 'food', meal, food: known })
      const food = await lookup(c)
      if (!live.current) return
      if (food && food.name && isComplete(food)) return swap({ s: 'food', meal, food })
      swap({
        s: 'form', meal, draft: food ?? emptyFood('', c),
        note: food
          ? 'Some values are missing online. Copy them from the pack.'
          : "Open Food Facts doesn't have this one. Copy the label once and it's saved for next time.",
      })
    } catch (e) {
      if (live.current) setError(offMessage(e))
    }
  }

  const flip = async () => {
    const on = !torch
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      setTorch(on)
    } catch {
      setTorch(null)
    }
  }

  const submit = (e: Event) => {
    e.preventDefault()
    const c = normaliseBarcode(typed)
    if (!c) return setTypedError('That number has a digit wrong or missing. Check it against the pack.')
    void find(c)
  }

  if (code) {
    return (
      <Page title={error ? 'Lookup failed' : 'Looking it up'}>
        <p class="brand">Barcode {code}</p>
        {error ? (
          <>
            <p class="notice" role="alert">{error}</p>
            <button class="primary wide" onClick={() => void find(code)}>Try again</button>
            <button class="secondary wide" onClick={() => swap({ s: 'form', meal, draft: emptyFood('', code) })}>Type it in from the label</button>
          </>
        ) : (
          <p class="empty" role="status">Checking your foods, then Open Food Facts…</p>
        )}
      </Page>
    )
  }

  return (
    <Page title="Scan barcode">
      {camera && (
        <div class="notice" role="alert">
          <p>{camera}</p>
          <button class="link" onClick={() => { setCamera(''); setAttempt((n) => n + 1) }}>Try the camera again</button>
        </div>
      )}
      <div class="viewfinder" hidden={!!camera}>
        <video ref={video} playsInline muted aria-label="Camera view" />
        <i aria-hidden="true" />
        {torch !== null && <button aria-pressed={torch} onClick={flip}>{torch ? 'Torch off' : 'Torch on'}</button>}
      </div>
      <form onSubmit={submit}>
        <div class="field">
          <label for="code">Or type the number under the bars</label>
          <div class="inline">
            <input id="code" inputMode="numeric" autocomplete="off" value={typed} aria-invalid={!!typedError}
              onInput={(e) => { setTyped(e.currentTarget.value); setTypedError('') }} />
            <button class="secondary" type="submit">Look up</button>
          </div>
          {typedError && <p class="error" role="alert">{typedError}</p>}
        </div>
      </form>
    </Page>
  )
}
