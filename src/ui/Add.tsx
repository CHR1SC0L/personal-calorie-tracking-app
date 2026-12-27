import { useEffect, useRef, useState } from 'preact/hooks'
import { loadBasics } from '../lib/basics'
import { normaliseBarcode } from '../lib/barcode'
import { foodByBarcode, savedFoods } from '../lib/db'
import { match } from '../lib/match'
import { isComplete } from '../lib/nutrition'
import { OffError, search } from '../lib/off'
import type { Food, FoodDraft, SavedFood } from '../lib/types'
import { Icon, kcal, Page } from './bits'
import { go, type Screen } from './nav'

export const offMessage = (e: unknown) =>
  e instanceof OffError && e.kind === 'offline'
    ? "You're offline. Saved foods and basics still work."
    : e instanceof OffError && e.kind === 'busy'
      ? 'Open Food Facts is busy. Wait a minute, then try again.'
      : "Open Food Facts didn't answer. Check your connection and try again."

export const emptyFood = (name = '', barcode?: string): FoodDraft => ({
  id: '', name, barcode, unit: 'g', source: 'mine', per100: { kcal: null, protein: null, carbs: null, fat: null },
})

/** Times of recent automatic searches. The service allows about 10 searches a minute. */
const autoSearches: number[] = []
function mayAutoSearch(): boolean {
  const now = Date.now()
  while (autoSearches.length && now - autoSearches[0] > 60_000) autoSearches.shift()
  if (autoSearches.length >= 4) return false
  autoSearches.push(now)
  return true
}

function Row({ food, onPick }: { food: FoodDraft; onPick: () => void }) {
  const k = food.per100.kcal
  return (
    <li>
      <button onClick={onPick}>
        <span class="name">{food.name}</span>
        <span class="value">{k === null ? '?' : kcal(k)}</span>
        <span class="sub">{[food.brand, food.pack, !isComplete(food) && 'label values missing'].filter(Boolean).join(', ')}</span>
      </button>
    </li>
  )
}

export function Add({ screen }: { screen: Extract<Screen, { s: 'add' }> }) {
  const { meal } = screen
  const [text, setText] = useState(screen.memo?.text ?? '')
  const [online, setOnline] = useState<FoodDraft[] | null>(screen.memo?.online ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [saved, setSaved] = useState<SavedFood[]>([])
  const [basics, setBasics] = useState<Food[]>([])
  const box = useRef<HTMLInputElement>(null)
  const run = useRef(0)

  useEffect(() => {
    void Promise.all([savedFoods().then(setSaved, () => {}), loadBasics().then(setBasics, () => {})]).then(() => setLoaded(true))
    if (!screen.memo) box.current?.focus()
    return () => void run.current++
  }, [])
  useEffect(() => { screen.memo = { text, online } }, [text, online])

  const typed = text.trim()
  const mine = typed ? match(saved, typed, 8) : saved.slice(0, 25)
  const hidden = new Set([...mine.map((f) => f.id), ...saved.map((f) => f.replaces)])
  const plain = typed ? match(basics, typed, 25).filter((f) => !hidden.has(f.id)) : []

  const type = (v: string) => {
    run.current++ // drop any search still on its way for the old text
    setText(v)
    setOnline(null)
    setError('')
    setBusy(false)
  }

  const submit = (e: Event) => {
    e.preventDefault()
    if (!typed || busy) return
    const code = normaliseBarcode(typed)
    if (code) return go({ s: 'scan', meal, code })
    box.current?.blur()
    void findPackaged()
  }

  // Nothing saved or built in matches: look online without being asked, once typing pauses.
  const nothingHere = loaded && !mine.length && !plain.length
  useEffect(() => {
    if (!nothingHere || online || typed.length < 3 || !/\p{L}/u.test(typed)) return
    const timer = setTimeout(() => { if (mayAutoSearch()) void findPackaged() }, 900)
    return () => clearTimeout(timer)
  }, [typed, nothingHere])

  const findPackaged = async () => {
    const mineRun = ++run.current
    setBusy(true)
    setError('')
    try {
      const found = await search(typed)
      if (run.current === mineRun) setOnline(found)
    } catch (err) {
      if (run.current === mineRun) setError(offMessage(err))
    } finally {
      if (run.current === mineRun) setBusy(false)
    }
  }

  const pick = async (food: FoodDraft) => {
    // A version already corrected by hand beats the online one.
    const own = food.source === 'off' && food.barcode ? await foodByBarcode(food.barcode).catch(() => undefined) : undefined
    if (own?.source === 'mine') return go({ s: 'food', meal, food: own })
    if (isComplete(food)) return go({ s: 'food', meal, food })
    go({ s: 'form', meal, draft: food, note: 'Some values are missing online. Copy them from the pack.' })
  }

  const list = (title: string, foods: FoodDraft[]) =>
    foods.length > 0 && (
      <section class="results">
        <header><h2>{title}</h2><span>kcal per 100</span></header>
        <ul class="rows">{foods.map((f) => <Row key={f.id} food={f} onPick={() => void pick(f)} />)}</ul>
      </section>
    )

  return (
    <Page title={`Add to ${meal.toLowerCase()}`}>
      <form class="searchbox" role="search" onSubmit={submit}>
        <input ref={box} type="search" enterkeyhint="search" autocomplete="off" aria-label="Food, brand or barcode number"
          placeholder="Food, brand or barcode number" value={text} onInput={(e) => type(e.currentTarget.value)} />
        <button type="button" class="round" aria-label="Scan barcode" onClick={() => go({ s: 'scan', meal })}><Icon name="scan" /></button>
      </form>

      {typed && online === null && (
        <button class="primary wide" disabled={busy} onClick={submit}>{busy ? 'Searching packaged foods…' : 'Search brands and packaged foods'}</button>
      )}
      {error && <p class="notice" role="alert">{error}</p>}
      {list(typed ? 'Your foods' : 'Recent', mine)}
      {!typed && !saved.length && <p class="empty">Foods you log show up here, so the second time is one tap.</p>}
      {list('Basics', plain)}
      {online && list('Packaged foods', online)}
      {online?.length === 0 && <p class="empty">No packaged foods match “{typed}”.</p>}
      <button class="link wide" onClick={() => go({ s: 'form', meal, draft: emptyFood(typed) })}>Type a food in from its label</button>
    </Page>
  )
}
