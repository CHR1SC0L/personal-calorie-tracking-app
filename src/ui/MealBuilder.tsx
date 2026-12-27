import { useEffect, useRef, useState } from 'preact/hooks'
import { deleteFood, savedFoods, saveMyFood, setMealDraft } from '../lib/db'
import { amountText, mealFrom, scale, total } from '../lib/nutrition'
import { Icon, kcal, NutrientTable, Page, toast } from './bits'
import { finishForm, go, home, type Screen } from './nav'

const tidy = (s: string) => s.trim().replace(/\s+/g, ' ')

/** Makes one item out of several foods. Also edits one made that way. */
export function MealBuilder({ screen }: { screen: Extract<Screen, { s: 'builder' }> }) {
  const { food, meal } = screen
  const [name, setName] = useState(screen.name)
  const [parts, setParts] = useState(screen.parts)
  const [error, setError] = useState<{ name?: string; form?: string }>({})
  const saving = useRef(false)

  // The screen object outlives this view, so the meal is still here after picking a food.
  useEffect(() => {
    screen.name = name
    screen.parts = parts
    if (!food && !saving.current) void setMealDraft(name.trim() || parts.length ? { name, parts } : undefined).catch(() => {})
  }, [name, parts])

  const remove = (i: number) => {
    const gone = parts[i]
    setParts(parts.filter((_, n) => n !== i))
    toast(`${gone.food.name} removed`, () => setParts((now) => [...now.slice(0, i), gone, ...now.slice(i)]))
  }

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    const plain = tidy(name)
    if (!plain) {
      setError({ name: 'Give it a name.' })
      return document.getElementById('b-name')?.focus()
    }
    if (!parts.length) return setError({ form: 'Add at least one food.' })
    saving.current = true
    try {
      if ((await savedFoods()).some((f) => f.parts && f.id !== food?.id && f.name.toLowerCase() === plain.toLowerCase())) {
        saving.current = false
        return setError({ name: 'You already have a meal with this name. Pick another.' })
      }
      const made = mealFrom(food?.id ?? `mine:${crypto.randomUUID()}`, plain, parts)
      await saveMyFood(made)
      if (!food) await setMealDraft(undefined)
      toast('Meal saved')
      finishForm({ s: 'food', meal, food: made, entry: screen.entry })
    } catch {
      saving.current = false
      setError({ form: "That didn't save. Your phone may be out of space." })
    }
  }

  const drop = async () => {
    try {
      await deleteFood(food!.id)
      toast(`${food!.name} removed from your foods`)
      home()
    } catch {
      setError({ form: "That didn't delete. Try again." })
    }
  }

  return (
    <Page title={food ? 'Change this meal' : 'Create a meal'}>
      <form onSubmit={save} noValidate>
        <div class="field">
          <label for="b-name">Name</label>
          <input id="b-name" value={name} autocomplete="off" placeholder="Protein shake" aria-invalid={!!error.name} onInput={(e) => { setName(e.currentTarget.value); setError({}) }} />
          {error.name && <p class="error" role="alert">{error.name}</p>}
        </div>
        <section class="results" aria-label="Foods in this meal">
          <header><h2>Foods in this meal</h2>{parts.length > 0 && <span>kcal</span>}</header>
          {parts.length ? (
            <ul class="rows parts">
              {parts.map((p, i) => (
                <li key={i}>
                  <button type="button" onClick={() => go({ s: 'food', meal, food: p.food, part: i })}>
                    <span class="name">{p.food.name}</span>
                    <span class="value">{kcal(scale(p.food.per100, p.amount).kcal)}</span>
                    <span class="sub">{amountText(p.food, p.amount)}{p.food.brand ? `, ${p.food.brand}` : ''}</span>
                  </button>
                  <button type="button" class="round" aria-label={`Remove ${p.food.name}`} onClick={() => remove(i)}><Icon name="bin" /></button>
                </li>
              ))}
            </ul>
          ) : (
            <p class="empty">Add each food with the amount you use.</p>
          )}
        </section>
        <div class="pair">
          <button type="button" class="secondary" onClick={() => go({ s: 'scan', meal })}><Icon name="scan" />Scan</button>
          <button type="button" class="secondary" onClick={() => go({ s: 'add', meal })}><Icon name="search" />Search</button>
        </div>
        {parts.length > 0 && <NutrientTable values={total(parts)} />}
        {error.form && <p class="error" role="alert">{error.form}</p>}
        <button class="primary wide" type="submit">Save meal</button>
      </form>
      {!food && parts.length > 0 && <button class="link wide" onClick={() => { setName(''); setParts([]) }}>Start again</button>}
      {food && !screen.entry && <button class="danger wide" onClick={() => void drop()}>Remove from your foods</button>}
    </Page>
  )
}
