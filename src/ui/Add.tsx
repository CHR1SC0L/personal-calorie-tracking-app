import { useEffect, useRef, useState } from 'preact/hooks'
import { loadBasics, withPieces } from '../lib/basics'
import { normaliseBarcode } from '../lib/barcode'
import { dayLabel, shiftDay } from '../lib/dates'
import { addEntries, deleteEntries, entriesBetween, foodByBarcode, getMealDraft, savedFoods, type MealDraft } from '../lib/db'
import { pastMeals, type PastMeal } from '../lib/history'
import { match } from '../lib/match'
import { isComplete, round1, total } from '../lib/nutrition'
import { OffError, search } from '../lib/off'
import type { Food, FoodDraft, SavedFood } from '../lib/types'
import { Icon, kcal, Page, toast } from './bits'
import { builder, go, home, type Screen } from './nav'
import { PasteFromClaude, photoOn } from './Photo'
import { ScanPhoto, scannerOn } from './Scanner'

export const offMessage = (e: unknown) =>
  e instanceof OffError && e.kind === 'offline'
    ? "You're offline. Saved foods and basics still work."
    : e instanceof OffError && e.kind === 'busy'
      ? 'Open Food Facts is busy. Wait a minute, then try again.'
      : "Open Food Facts didn't answer. Check your connection and try again."

export const emptyFood = (name = '', barcode?: string): FoodDraft => ({
  id: '', name, barcode, unit: 'g', source: 'mine', per100: { kcal: null, protein: null, carbs: null, fat: null },
})

/** Times of recent searches. The service allows about 10 searches a minute. */
const searches: number[] = []
const AUTO_PER_MINUTE = 8
/** How long until another automatic search is allowed. */
function autoWait(): number {
  const now = Date.now()
  while (searches.length && now - searches[0] >= 60_000) searches.shift()
  return searches.length < AUTO_PER_MINUTE ? 0 : 60_000 - (now - searches[0])
}

/** Calories are for one, for foods that are counted. `basis` says what they're for, when the list is mixed. */
function Row({ food, basis, onPick }: { food: FoodDraft; basis: boolean; onPick: () => void }) {
  const one = food.piece ? food.serving : undefined
  const k = food.per100.kcal === null ? null : (food.per100.kcal * (one ?? 100)) / 100
  const per = one ? `1 ${food.piece}, ${round1(one)} ${food.unit}` : food.whole ? undefined : `100 ${food.unit}`
  return (
    <li>
      <button onClick={onPick}>
        <span class="name">{food.name}</span>
        <span class="value">{k === null ? '?' : kcal(k)}</span>
        <span class="sub">{[basis && per, food.brand, food.pack, food.whole && 'whole meal', !isComplete(food) && 'label values missing'].filter(Boolean).join(', ')}</span>
      </button>
    </li>
  )
}

const refresh = () => dispatchEvent(new Event('entries-changed'))

export function Add({ screen, day, today }: { screen: Extract<Screen, { s: 'add' }>; day: string; today: string }) {
  const { meal } = screen
  const [text, setText] = useState(screen.memo?.text ?? '')
  // What the last packaged-food search found, and the text it was for.
  const [found, setFound] = useState(screen.memo?.found ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Too many searches in the last minute, so the next one has to wait or be asked for.
  const [waiting, setWaiting] = useState(false)
  const [allBasics, setAllBasics] = useState(false)
  // Set when picking foods for a meal being created.
  const [making] = useState(builder)
  const [draft, setDraft] = useState<MealDraft>()
  const [past, setPast] = useState<PastMeal[]>([])
  const copying = useRef(false)
  const [stored, setSaved] = useState<SavedFood[]>([])
  const [basics, setBasics] = useState<Food[]>([])
  const box = useRef<HTMLInputElement>(null)
  const run = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    void savedFoods().then((all) => setSaved(all.filter((f) => f.id !== making?.food?.id)), () => {})
    if (!making) {
      void getMealDraft().then(setDraft, () => {})
      void entriesBetween(shiftDay(day, -30), shiftDay(day, -1)).then((all) => setPast(pastMeals(all, meal)), () => {})
    }
    void loadBasics().then(setBasics, () => {})
    if (!screen.memo) box.current?.focus()
    return () => void run.current++
  }, [])
  useEffect(() => { screen.memo = { text, found } }, [text, found])

  const saved = withPieces(stored, basics)
  const typed = text.trim()
  const meals = typed || making ? [] : saved.filter((f) => f.parts)
  const mine = typed ? match(saved, typed, 8) : saved.filter((f) => !meals.includes(f)).slice(0, 25)
  const hidden = new Set([...mine.map((f) => f.id), ...saved.map((f) => f.replaces)])
  const plain = typed ? match(basics, typed, 25).filter((f) => !hidden.has(f.id)) : []

  const done = found?.text === typed
  // Still typing on from the last search: narrow what it found while the next one is on its way.
  const packaged = done ? found!.foods : found && typed.startsWith(found.text) ? match(found.foods, typed, 50) : []

  const type = (v: string) => {
    setText(v)
    if (v.trim() === typed) return
    run.current++ // drop any search still on its way for the old text
    setError('')
    setBusy(false)
    setAllBasics(false)
  }

  const submit = (e: Event) => {
    e.preventDefault()
    if (!typed || busy) return
    if (code) return go({ s: 'scan', meal, code })
    box.current?.blur()
    void findPackaged()
  }

  // Look online without being asked, once typing pauses.
  const code = normaliseBarcode(typed)
  const tooShort = typed.split(/\s+/).pop()!.length < 3
  const hasWords = /\p{L}/u.test(typed)
  useEffect(() => {
    setWaiting(false)
    if (!hasWords || done || tooShort) return
    const wait = autoWait()
    if (wait > 2000) setWaiting(true)
    timer.current = setTimeout(() => void findPackaged(), Math.max(500, wait))
    return () => clearTimeout(timer.current)
  }, [typed])

  const findPackaged = async () => {
    clearTimeout(timer.current)
    searches.push(Date.now())
    const mineRun = ++run.current
    setWaiting(false)
    setBusy(true)
    setError('')
    try {
      const foods = await search(typed)
      if (run.current === mineRun) setFound({ text: typed, foods })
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

  const copy = async (from: PastMeal) => {
    if (copying.current) return
    copying.current = true
    const now = Date.now()
    const added = from.entries.map((e, i) => ({ ...e, id: crypto.randomUUID(), day, at: now + i }))
    try {
      await addEntries(added)
      refresh()
      toast(`Copied to ${meal.toLowerCase()}`, () => void deleteEntries(added).then(refresh))
      home()
    } catch {
      copying.current = false
      toast("That didn't copy. Your phone may be out of space.")
    }
  }

  const list = (title: string, foods: FoodDraft[], per = 'kcal per 100') =>
    foods.length > 0 && (
      <section class="results">
        <header><h2>{title}</h2><span>{foods.some((f) => f.piece) ? 'kcal' : per}</span></header>
        <ul class="rows">{foods.map((f) => <Row key={f.id} food={f} basis={foods.some((x) => x.piece)} onPick={() => void pick(f)} />)}</ul>
      </section>
    )

  const quick = !making && <button class="secondary wide" onClick={() => go({ s: 'quick', meal, name: hasWords ? typed : undefined })}>Quick add a whole meal</button>

  return (
    <Page title={making ? 'Add a food' : `Add to ${meal.toLowerCase()}`}>
      <form class="searchbox" role="search" onSubmit={submit}>
        <input ref={box} type="search" enterkeyhint="search" autocomplete="off" aria-label="Food, brand or barcode number"
          placeholder="Food, brand or barcode number" value={text} onInput={(e) => type(e.currentTarget.value)} />
        <button type="button" class="round" aria-label="Scan barcode" onClick={() => go({ s: 'scan', meal })}><Icon name="scan" /></button>
      </form>

      {!typed && past.length > 0 && (
        <section class="results" aria-label="Copy from another day">
          <header><h2>{meal === 'Snacks' ? 'Copy past snacks' : `Copy a past ${meal.toLowerCase()}`}</h2><span>kcal</span></header>
          <ul class="rows">
            {past.map((m) => (
              <li key={m.day}>
                <button onClick={() => void copy(m)}>
                  <span class="name">{dayLabel(m.day, today)}</span>
                  <span class="value">{kcal(total(m.entries).kcal)}</span>
                  <span class="sub">{m.entries.map((e) => e.food.name).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!typed && quick}
      {!typed && !making && scannerOn() && <ScanPhoto meal={meal} />}
      {!typed && !making && photoOn() && <PasteFromClaude meal={meal} />}
      {!typed && !making && (
        <button class="secondary wide" onClick={() => go({ s: 'builder', meal, name: draft?.name ?? '', parts: draft?.parts ?? [] })}>
          {draft ? 'Finish creating your meal' : 'Create a meal'}
        </button>
      )}
      {list('Your meals', meals, 'kcal each')}
      {list(typed ? 'Your foods' : 'Recent', mine)}
      {!typed && !saved.length && <p class="empty">Foods you log show up here, so the second time is one tap.</p>}
      {list('Basics', allBasics ? plain : plain.slice(0, 5))}
      {!allBasics && plain.length > 5 && <button class="link wide" onClick={() => setAllBasics(true)}>Show {plain.length - 5} more basics</button>}
      {hasWords && !done && !error && !packaged.length && !waiting && (
        <p class="empty" role="status">{tooShort ? 'Keep typing to see brands and packaged foods.' : 'Searching brands and packaged foods…'}</p>
      )}
      {error && <p class="notice" role="alert">{error}</p>}
      {typed && !done && (error || waiting || code) && (
        <button class="secondary wide" disabled={busy} onClick={submit}>{code ? 'Look up this barcode' : error ? 'Try again' : 'Search packaged foods'}</button>
      )}
      {list('Packaged foods', packaged)}
      {done && !packaged.length && <p class="empty">No packaged foods match “{typed}”.</p>}
      {typed && quick}
      <button class="link wide" onClick={() => go({ s: 'form', meal, draft: emptyFood(typed) })}>Type a food in from its label</button>
    </Page>
  )
}
