import { useRef, useState } from 'preact/hooks'
import { CLAUDE_MESSAGE, readEstimate } from '../lib/estimate'
import type { Meal } from '../lib/types'
import { Icon, toast } from './bits'
import { go } from './nav'

// Off unless switched on in settings, and not mentioned anywhere else until then.
let on = false
try {
  on = localStorage.getItem('photo') === 'on'
} catch { /* storage is blocked: stays off */ }
export const photoOn = () => on

export function PhotoSetting() {
  const [shown, setShown] = useState(on)
  const [failed, setFailed] = useState(false)

  const flip = () => {
    on = !on
    setShown(on)
    try {
      localStorage.setItem('photo', on ? 'on' : 'off')
    } catch { /* it still changes until the app is closed */ }
  }
  const copy = () => {
    // Older phones have no clipboard here, which throws straight away.
    Promise.resolve().then(() => navigator.clipboard.writeText(CLAUDE_MESSAGE)).then(() => { setFailed(false); toast('Message copied') }, () => setFailed(true))
  }

  return (
    <section class="block">
      <button class="switch" role="switch" aria-checked={shown} onClick={flip}>Photo estimates with Claude<i /></button>
      {shown && (
        <>
          <ol class="steps">
            <li>Copy the message below and send it to Claude in a new chat.</li>
            <li>Send a photo of your meal in that chat, then copy the reply.</li>
            <li>Come back here, add to a meal and tap the clipboard icon at the top.</li>
          </ol>
          <button class="secondary wide" onClick={copy}>Copy the message for Claude</button>
          {failed && <><p class="hint">Your phone didn't allow that. Copy it from here instead.</p><textarea readonly rows={8} aria-label="Message for Claude" value={CLAUDE_MESSAGE} /></>}
          <p class="hint">Use the same chat next time and you only need the photo.</p>
        </>
      )}
    </section>
  )
}

/** Opens quick add filled in from a copied reply. The button is an icon, and `note` is what it has to say. */
export function usePasteFromClaude(meal: Meal) {
  const [open, setOpen] = useState(false)
  const [reply, setReply] = useState('')
  const reading = useRef(false)
  const [error, setError] = useState('')

  const use = (text: string) => {
    const estimate = readEstimate(text)
    if (estimate) return go({ s: 'quick', meal, estimate })
    setOpen(true)
    setError(text.trim() ? "There are no calories in what you copied. Copy Claude's whole reply and try again." : "There's nothing to paste yet. Copy Claude's reply first.")
  }
  const paste = async () => {
    if (reading.current) return
    reading.current = true
    setError('')
    try {
      use(await navigator.clipboard.readText())
    } catch {
      setOpen(true) // not allowed, or "Paste" wasn't tapped
    }
    reading.current = false
  }

  return {
    button: <button class="round" aria-label="Paste from Claude" onClick={() => void paste()}><Icon name="paste" /></button>,
    note: open && (
      <form class="field" noValidate onSubmit={(e) => { e.preventDefault(); use(reply) }}>
        <label for="reply">Or paste Claude's reply here</label>
        <textarea id="reply" rows={4} value={reply} aria-invalid={!!error} onInput={(e) => { setReply(e.currentTarget.value); setError('') }} />
        {error && <p class="error" role="alert">{error}</p>}
        <button class="secondary wide" type="submit">Use this reply</button>
      </form>
    ),
  }
}
