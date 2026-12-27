import { useRef, useState } from 'preact/hooks'
import { dayLabel } from '../lib/dates'
import { saveEntry, savedFoods, saveMyFood } from '../lib/db'
import type { Estimate } from '../lib/estimate'
import { looksWrong, parseNumber } from '../lib/nutrition'
import { MACROS, MEALS, NUTRIENT_KEYS, type Food, type Nutrients } from '../lib/types'
import { Choice, LABEL, NumberField, Page, toast } from './bits'
import { finishForm, home, type Screen } from './nav'

type Texts = Record<keyof Nutrients, string>

/** Logs a meal from rough totals, such as the calories on a menu. Also edits one logged that way. */
export function QuickAdd({ screen, day, today }: { screen: Extract<Screen, { s: 'quick' }>; day: string; today: string }) {
  const { food, estimate } = screen
  const [name, setName] = useState(food?.name ?? estimate?.name ?? screen.name ?? '')
  const [meal, setMeal] = useState(screen.meal)
  const [values, setValues] = useState(() =>
    Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, estimate ? String(estimate.values[k] ?? '') : !food || (k !== 'kcal' && food.unknown?.includes(k)) ? '' : String(food.per100[k])])) as Texts,
  )
  const guesses = estimate?.saw ? [estimate, ...(estimate.others ?? [])] : []
  const [guess, setGuess] = useState(estimate)
  const [errors, setErrors] = useState<Partial<Record<keyof Nutrients | 'name' | 'form', string>>>({})
  const saving = useRef(false)

  const numbers = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, parseNumber(values[k])])) as { [K in keyof Nutrients]: number | null }
  const odd = NUTRIENT_KEYS.every((k) => numbers[k] !== null) && looksWrong(numbers as Nutrients, true)

  const type = (k: keyof Nutrients, v: string) => {
    setValues((o) => ({ ...o, [k]: v }))
    setErrors((o) => ({ ...o, [k]: undefined }))
  }

  /** The scanner's next likeliest dish, with its own numbers. */
  const pick = (g: Estimate) => {
    setGuess(g)
    setName(g.name)
    setValues(Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, String(g.values[k] ?? '')])) as Texts)
    setErrors({})
  }

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    const found: typeof errors = {}
    if (!name.trim()) found.name = 'Give it a name.'
    if (numbers.kcal === null) found.kcal = 'Enter the calories.'
    else if (numbers.kcal > 10_000) found.kcal = "That's over 10,000. Check it's kcal, not kJ."
    for (const k of MACROS) {
      if (!values[k].trim()) continue
      if (numbers[k] === null) found[k] = 'Enter a number, or leave it empty.'
      else if (numbers[k]! > 2000) found[k] = 'Check this number.'
    }
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) return document.getElementById(`q-${first}`)?.focus()

    saving.current = true
    const unknown = MACROS.filter((k) => numbers[k] === null)
    const plain = name.trim().replace(/\s+/g, ' ')
    try {
      // The same name again updates the saved meal, so recents don't fill up with copies.
      const same = food ?? (await savedFoods()).find((f) => f.whole && !f.parts && f.name.toLowerCase() === plain.toLowerCase())
      const next: Food = {
        id: same?.id ?? `mine:${crypto.randomUUID()}`, name: plain, unit: 'g', source: 'mine', whole: true,
        per100: { kcal: numbers.kcal!, protein: numbers.protein ?? 0, carbs: numbers.carbs ?? 0, fat: numbers.fat ?? 0 },
        ...(unknown.length ? { unknown } : {}),
      }
      if (food) {
        await saveMyFood(next, food.id)
        return finishForm({ s: 'food', meal: screen.meal, food: next, entry: screen.entry })
      }
      await saveEntry({ id: crypto.randomUUID(), day, meal, food: next, amount: 100, at: Date.now() })
      dispatchEvent(new Event('entries-changed'))
      toast(`Added to ${meal.toLowerCase()}`)
      home()
    } catch {
      saving.current = false
      setErrors({ form: "That didn't save. Your phone may be out of space." })
    }
  }

  return (
    <Page title={food ? 'Change this meal' : 'Quick add'}>
      <form onSubmit={save} noValidate>
        {guess?.saw && (
          <>
            <p class="notice">This is a rough guess from your photo: {guess.saw}. The macros can be well out, so change anything that looks off before you add it.</p>
            {guesses.length > 1 && (
              <>
                <h2>Which is it?</h2>
                <div class="guesses" role="group" aria-label="Which is it?">
                  {guesses.map((g, i) => <button type="button" key={i} aria-pressed={g === guess} onClick={() => pick(g)}>{g.name}</button>)}
                </div>
              </>
            )}
          </>
        )}
        {estimate && !estimate.saw && <p class="notice">This is Claude's guess from your photo. Change anything that looks off before you add it.</p>}
        <div class="field">
          <label for="q-name">What was it?</label>
          <input id="q-name" value={name} autocomplete="off" aria-invalid={!!errors.name} onInput={(e) => { setName(e.currentTarget.value); setErrors((o) => ({ ...o, name: undefined })) }} />
          {errors.name && <p class="error">{errors.name}</p>}
        </div>
        <h2>For the whole meal</h2>
        <NumberField id="q-kcal" label={LABEL.kcal} unit="kcal" value={values.kcal} error={errors.kcal} onInput={(v) => type('kcal', v)} />
        <div class="grid three">
          {MACROS.map((k) => (
            <NumberField key={k} id={`q-${k}`} label={LABEL[k]} unit="g" value={values[k]} error={errors[k]} onInput={(v) => type(k, v)} />
          ))}
        </div>
        <p class="hint">Leave a macro empty if you don't know it. A rough guess at protein is better than nothing.</p>
        {odd && <p class="notice">Those macros don't match the calories, which is only normal with alcohol.</p>}
        {!food && <Choice label="Meal" options={MEALS} value={meal} onPick={setMeal} />}
        {errors.form && <p class="error" role="alert">{errors.form}</p>}
        <button class="primary wide" type="submit">{food ? 'Save meal' : `Add to ${meal.toLowerCase()}${day === today ? '' : `, ${dayLabel(day, today)}`}`}</button>
      </form>
    </Page>
  )
}
