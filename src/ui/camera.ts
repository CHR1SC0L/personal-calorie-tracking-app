import { useEffect, useRef, useState } from 'preact/hooks'

function cameraMessage(e: unknown, instead: string): string {
  const name = (e as Error)?.name
  if (name === 'NotAllowedError') return `Camera access is off. Allow it in your phone's settings for this site, or ${instead}.`
  if (name === 'NotFoundError') return `No camera found. You can still ${instead}.`
  return `The camera didn't start. Close other apps using it, or ${instead}.`
}

interface Options {
  /** The camera runs only while this is true and the app is on screen. */
  on: boolean
  /** The shape to ask for. Phones give the nearest they have. */
  size: [width: number, height: number]
  /** What to do when there's no camera, such as "type the number below". */
  instead: string
  /** Called once the picture is moving. Returns how to stop whatever it started. */
  onStart?: (video: HTMLVideoElement, fail: (message: string) => void) => () => void
  /** Anything `onStart` needs, fetched while the camera starts. */
  prepare?: () => Promise<unknown>
}

/** Shows the back camera in the `video` it returns. */
export function useCamera(o: Options) {
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)
  const [torch, setTorch] = useState<boolean | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)

  useEffect(() => {
    const seen = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])

  useEffect(() => {
    if (!o.on || !visible) return
    let over = false
    let stop = () => {}
    let stream: MediaStream | undefined
    const end = () => {
      over = true
      stop()
      stream?.getTracks().forEach((t) => t.stop())
      setTorch(null)
      setReady(false)
    }
    void (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('no camera access')
        const [s] = await Promise.all([
          navigator.mediaDevices
            .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: o.size[0] }, height: { ideal: o.size[1] } }, audio: false })
            .then((got) => {
              if (over) got.getTracks().forEach((t) => t.stop())
              return (stream = got)
            }),
          o.prepare?.(),
        ])
        if (over) return
        setProblem('')
        video.current!.srcObject = s
        await video.current!.play()
        if (over) return
        track.current = s.getVideoTracks()[0]
        if ((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setTorch(false)
        setReady(true)
        stop = o.onStart?.(video.current!, (message) => {
          end()
          setProblem(message)
        }) ?? stop
      } catch (e) {
        stream?.getTracks().forEach((t) => t.stop())
        if (!over) setProblem(cameraMessage(e, o.instead))
      }
    })()
    return end
  }, [o.on, visible, attempt])

  const flipTorch = async () => {
    const on = !torch
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
      setTorch(on)
    } catch {
      setTorch(null)
    }
  }
  const retry = () => { setProblem(''); setAttempt((n) => n + 1) }

  return { video, problem, ready, torch, flipTorch, retry }
}
