import { useEffect, useRef, useState } from 'preact/hooks'
import { downloadScanner, dropScanners, scanPhoto, ScannerMissing, SCAN_SIZE } from '../lib/scan'
import type { Meal } from '../lib/types'
import { Icon, toast } from './bits'
import { go } from './nav'

// Off unless switched on in settings, and not mentioned anywhere else until then.
let on = false
try {
  on = localStorage.getItem('scanner') === 'on'
} catch { /* storage is blocked: stays off */ }
export const scannerOn = () => on

const percent = (part: number) => `${Math.floor(part * 100)}%`
const remember = (value: boolean) => {
  on = value
  try {
    localStorage.setItem('scanner', value ? 'on' : 'off')
  } catch { /* it still changes until the app is closed */ }
}

export function ScannerSetting() {
  const [shown, setShown] = useState(on)
  const [part, setPart] = useState<number | null>(null)
  const [error, setError] = useState('')
  const getting = useRef<AbortController | null>(null)
  useEffect(() => () => getting.current?.abort(), [])

  const flip = async () => {
    setError('')
    if (shown) {
      getting.current?.abort()
      remember(false)
      setShown(false)
      setPart(null)
      return void dropScanners().catch(() => {})
    }
    const mine = (getting.current = new AbortController())
    setShown(true)
    setPart(0)
    try {
      await downloadScanner((p) => { if (!mine.signal.aborted) setPart(p) }, mine.signal)
      if (mine.signal.aborted) return
      remember(true)
      toast('Photo scanner ready')
    } catch {
      if (mine.signal.aborted) return
      setShown(false)
      setError("The scanner didn't download. Check your connection and switch it on again.")
    }
    setPart(null)
  }

  return (
    <section class="block">
      <button class="switch" role="switch" aria-checked={shown} onClick={() => void flip()}>Photo scanner on this phone<i /></button>
      {part !== null && <p class="hint" role="status">Downloading, {percent(part)} of {SCAN_SIZE}. Stay on this page until it's done.</p>}
      {shown && part === null && (
        <>
          <p class="hint">Tap the camera on the main screen, or at the top when you're adding to a meal. It works offline and your photos never leave your phone. Expect a rough guess, not a measurement.</p>
          <p class="hint">The scanner is <a href="https://github.com/thejusdutt/nutrilens" target="_blank" rel="noopener">NutriLens</a>, for personal use only. Switching it off deletes it from your phone.</p>
        </>
      )}
      {error && <p class="error" role="alert">{error}</p>}
    </section>
  )
}

/** Takes or picks a photo. */
export function PhotoButton(p: { class: string; disabled?: boolean; onPhoto: (photo: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button class={p.class} aria-label="Scan a photo of your food" disabled={p.disabled} onClick={() => input.current?.click()}><Icon name="camera" /></button>
      <input ref={input} type="file" accept="image/*" hidden aria-label="Photo of your food" onChange={(e) => { const [file] = e.currentTarget.files ?? []; e.currentTarget.value = ''; if (file) p.onPhoto(file) }} />
    </>
  )
}

/** Opens quick add filled in with what the scanner sees in a photo. The button is an icon, and `note` is how it's going. */
export function useScanPhoto(meal: Meal) {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])

  const scan = async (photo: File) => {
    const mine = (running.current = new AbortController())
    setError('')
    setStatus('Looking at your photo…')
    try {
      const estimate = await scanPhoto(photo, (p) => { if (!mine.signal.aborted) setStatus(p < 1 ? `Getting the scanner, ${percent(p)}` : 'Looking at your photo…') }, mine.signal)
      if (mine.signal.aborted) return
      if (estimate) return go({ s: 'quick', meal, estimate })
      setError("It can't see any food in that photo. Try one closer up, with the whole plate in view.")
    } catch (e) {
      if (mine.signal.aborted) return
      console.warn(e)
      setError(e instanceof ScannerMissing ? "The scanner is missing from your phone and didn't download. Try again when you have signal." : "That photo didn't scan. Try again, or try another photo.")
    }
    setStatus('')
  }

  return {
    scan,
    button: <PhotoButton class="round" disabled={!!status} onPhoto={(photo) => void scan(photo)} />,
    note: status ? <p class="notice" role="status">{status}</p> : error && <p class="error" role="alert">{error}</p>,
  }
}
