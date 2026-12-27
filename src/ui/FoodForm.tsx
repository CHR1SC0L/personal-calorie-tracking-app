import { useRef, useState } from 'preact/hooks'
import { deleteFood, saveMyFood } from '../lib/db'
import { looksWrong, parseNumber } from '../lib/nutrition'
import { NUTRIENT_KEYS, type Food, type Nutrients, type Unit } from '../lib/types'
import { Choice, LABEL, NumberField, Page, toast } from './bits'
import { builder, finishForm, home, type Screen } from './nav'

export function FoodForm({ screen }: { screen: Extract<Screen, { s: 'form' }> }) {
  const { draft } = screen
  const [name, setName] = useState(draft.name)
  const [brand, setBrand] = useState(draft.brand ?? '')
  const [unit, setUnit] = useState<Unit>(draft.unit)
  const [serving, setServing] = useState(draft.serving ? String(draft.serving) : '')
  const [values, setValues] = useState(
    () => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, draft.per100[k] === null ? '' : String(draft.per100[k])])) as Record<keyof Nutrients, string>,
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const saving = useRef(false)

  const numbers = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, parseNumber(values[k])])) as { [K in keyof Nutrients]: number | null }
  const complete = NUTRIENT_KEYS.every((k) => numbers[k] !== null)
  const odd = complete && looksWrong(numbers as Nutrients)

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = 'Give it a name.'
    for (const k of NUTRIENT_KEYS) if (numbers[k] === null) found[k] = 'Enter a number. Use 0 if the pack says 0.'
    const size = serving.trim() ? parseNumber(serving) : undefined
    if (size === null || size === 0) found.serving = 'Enter a number above 0, or leave it empty.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) return document.getElementById(`f-${first}`)?.focus()

    saving.current = true
    const food: Food = {
      id: draft.source === 'mine' && draft.id ? draft.id : `mine:${crypto.randomUUID()}`,
      name: name.trim(), brand: brand.trim() || undefined, barcode: draft.barcode, unit,
      serving: size ?? undefined, ...(size && draft.piece ? { piece: draft.piece } : {}), source: 'mine', pack: draft.pack,
      replaces: draft.source === 'basics' ? draft.id : draft.replaces, per100: numbers as Nutrients,
    }
    try {
      await saveMyFood(food, draft.id || undefined)
      finishForm({ s: 'food', meal: screen.meal, food, entry: screen.entry, part: screen.part })
    } catch {
      saving.current = false
      setErrors({ form: "That didn't save. Your phone may be out of space." })
    }
  }

  const remove = async () => {
    await deleteFood(draft.id)
    toast(`${draft.name} removed from your foods`)
    home()
  }

  return (
    <Page title={draft.id ? 'Correct this food' : 'New food'}>
      {screen.note && <p class="notice">{screen.note}</p>}
      <form onSubmit={save} noValidate>
        <div class="field">
          <label for="f-name">Name</label>
          <input id="f-name" value={name} autocomplete="off" aria-invalid={!!errors.name} onInput={(e) => setName(e.currentTarget.value)} />
          {errors.name && <p class="error">{errors.name}</p>}
        </div>
        <div class="field">
          <label for="f-brand">Brand (optional)</label>
          <input id="f-brand" value={brand} autocomplete="off" onInput={(e) => setBrand(e.currentTarget.value)} />
        </div>
        {draft.barcode && <p class="brand">Barcode {draft.barcode}</p>}
        <h2>From the label, per 100 {unit}</h2>
        <Choice label="Label values are per" options={['g', 'ml'] as const} value={unit} name={(u) => `Per 100 ${u}`} onPick={setUnit} />
        <div class="grid">
          {NUTRIENT_KEYS.map((k) => (
            <NumberField key={k} id={`f-${k}`} label={LABEL[k]} unit={k === 'kcal' ? 'kcal' : 'g'} value={values[k]} error={errors[k]}
              onInput={(v) => setValues((o) => ({ ...o, [k]: v }))} />
          ))}
        </div>
        <NumberField id="f-serving" label={draft.piece ? `One ${draft.piece} (optional)` : 'One serving (optional)'} unit={unit} value={serving} onInput={setServing} error={errors.serving} />
        {odd && <p class="notice">These don't add up. Check you've used kcal, not kJ, and the per 100 {unit} column. Alcohol is the exception.</p>}
        {errors.form && <p class="error" role="alert">{errors.form}</p>}
        <button class="primary wide" type="submit">Save food</button>
      </form>
      {draft.source === 'mine' && draft.id && !screen.entry && !builder() && <button class="danger wide" onClick={remove}>Remove from your foods</button>}
    </Page>
  )
}
