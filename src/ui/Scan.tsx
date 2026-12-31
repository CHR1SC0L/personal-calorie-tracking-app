import { useEffect, useRef, useState } from 'preact/hooks'
import { normaliseBarcode } from '../lib/barcode'
import { foodByBarcode } from '../lib/db'
import { isComplete } from '../lib/nutrition'
import { lookup } from '../lib/off'
import { emptyFood, offMessage } from './Add'
import { Page } from './bits'
import { useCamera } from './camera'
import { swap, type Screen } from './nav'

export function Scan({ screen }: { screen: Extract<Screen, { s: 'scan' }> }) {
  const { meal } = screen
  const [code, setCode] = useState(screen.code ?? '')
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState('')
  const reader = useRef<typeof import('../lib/scanner')>(null)
  const live = useRef(true)

  useEffect(() => {
    live.current = true
    if (screen.code) void find(screen.code)
    return () => void (live.current = false)
  }, [])

  const camera = useCamera({
    on: !code,
    size: [3840, 2160],
    // Phones can't focus right up close. Zoomed in, the bars are big enough from where they can.
    zoom: 2,
    instead: 'type the number below',
    prepare: async () => (reader.current = await import('../lib/scanner')),
    onStart: (video, fail) => reader.current!.watch(video, (c) => void find(c), () => fail("The scanner didn't load. Type the number below.")),
  })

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
      {camera.problem && (
        <div class="notice" role="alert">
          <p>{camera.problem}</p>
          <button class="link" onClick={camera.retry}>Try the camera again</button>
        </div>
      )}
      <div class="viewfinder" hidden={!!camera.problem}>
        <video ref={camera.video} playsInline muted aria-label="Camera view" />
        <i aria-hidden="true" />
        {camera.torch !== null && <button aria-pressed={camera.torch} onClick={() => void camera.flipTorch()}>{camera.torch ? 'Torch off' : 'Torch on'}</button>}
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
