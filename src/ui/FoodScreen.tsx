import { useRef, useState } from 'preact/hooks'
import { dayLabel } from '../lib/dates'
import { deleteEntry, saveEntry } from '../lib/db'
import { looksWrong, parseNumber, round1, scale } from '../lib/nutrition'
import { MEALS, type Entry, type Food, type SavedFood } from '../lib/types'
import { Choice, NumberField, NutrientTable, Page, toast } from './bits'
import { go, home, type Screen } from './nav'

const refresh = () => dispatchEvent(new Event('entries-changed'))
const SOURCE = { off: 'Open Food Facts', basics: 'the built-in basics list', mine: 'your own label entry' }

export function FoodScreen({ screen, day, today }: { screen: Extract<Screen, { s: 'food' }>; day: string; today: string }) {
  const { food, entry } = screen
  const serving = food.whole ? 100 : food.serving
  const start = entry?.amount ?? (food as SavedFood).lastAmount ?? serving ?? 100
  const [meal, setMeal] = useState(screen.meal)
  const [by, setBy] = useState<'amount' | 'servings'>(
    food.whole || (serving && !entry && start === serving) ? 'servings' : 'amount',
  )
  // The exact amount in g or ml. The box shows it rounded, but only typing changes it.
  const [amount, setAmount] = useState(start)
  const [text, setText] = useState(String(by === 'servings' ? Math.round((start / serving!) * 100) / 100 : round1(start)))
  const [error, setError] = useState('')
  const saving = useRef(false)

  const type = (v: string) => {
    const n = parseNumber(v) ?? 0
    setText(v)
    setAmount(by === 'servings' ? n * serving! : n)
    setError('')
  }

  const change = (to: 'amount' | 'servings') => {
    if (to === by) return
    setBy(to)
    if (amount > 0) setText(String(to === 'servings' ? Math.round((amount / serving!) * 100) / 100 : round1(amount)))
  }

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    if (amount <= 0) return setError('Enter an amount above 0.')
    if (amount > 5000) return setError(food.whole ? "That's over 50 portions. Check the amount." : `That's over 5,000 ${food.unit}. Check the amount.`)
    saving.current = true
    // Keep only the food itself in the log, not when it was last used.
    const { lastUsed: _u, lastAmount: _a, ...plain } = food as SavedFood
    const next: Entry = {
      id: entry?.id ?? crypto.randomUUID(), day: entry?.day ?? day, meal, food: plain as Food, amount, at: entry?.at ?? Date.now(),
    }
    try {
      await saveEntry(next, !entry || entry.food !== food)
      refresh()
      toast(entry ? 'Saved' : `Added to ${meal.toLowerCase()}`)
      home()
    } catch {
      saving.current = false
      setError("That didn't save. Your phone may be out of space.")
    }
  }

  const remove = async () => {
    if (saving.current) return
    saving.current = true
    try {
      await deleteEntry(entry!.id)
      refresh()
      toast(`${food.name} deleted`, () => void saveEntry(entry!, false).then(refresh))
      home()
    } catch {
      saving.current = false
      setError("That didn't delete. Try again.")
    }
  }

  const { lastUsed: _u, lastAmount: _a, ...draft } = food as SavedFood
  const edit = () => go(food.whole ? { s: 'quick', meal, food: draft, entry } : { s: 'form', meal, draft, entry })

  return (
    <Page title={food.name}>
      {food.brand && <p class="brand">{food.brand}</p>}
      <form onSubmit={save}>
        <NumberField id="amount" label="How much" unit={food.whole ? (amount === 100 ? 'portion' : 'portions') : by === 'servings' ? `× ${round1(serving!)} ${food.unit}` : food.unit}
          value={text} onInput={type} error={error} />
        {serving && !food.whole && (
          <Choice label="Measure in" options={['amount', 'servings'] as const} value={by} onPick={change}
            name={(o) => (o === 'servings' ? 'Servings' : food.unit === 'ml' ? 'Millilitres' : 'Grams')} />
        )}
        <NutrientTable values={scale(food.per100, amount)} />
        <Choice label="Meal" options={MEALS} value={meal} onPick={setMeal} />
        {food.source !== 'basics' && looksWrong(food.per100, food.whole) && !food.unknown && (
          <p class="notice">The calories and macros for this food don't add up, which is only normal for alcohol. <button type="button" class="link" onClick={edit}>{food.whole ? 'Check them' : 'Check them against the pack'}</button></p>
        )}
        <button class="primary wide" type="submit">
          {entry ? 'Save changes' : `Add to ${meal.toLowerCase()}${day === today ? '' : `, ${dayLabel(day, today)}`}`}
        </button>
      </form>
      {entry && <button class="danger wide" onClick={remove}>Delete from log</button>}
      <p class="source">{food.whole ? 'Your own estimate for the whole meal.' : `Values from ${SOURCE[food.source]}.`}{food.unknown ? ` Not entered: ${food.unknown.join(', ')}.` : ''} <button class="link" onClick={edit}>{food.whole ? 'Change it' : 'Correct them'}</button></p>
    </Page>
  )
}
