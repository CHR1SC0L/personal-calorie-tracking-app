import { DISH_HOLD, PLATE_HOLD, foodsIn, isDish, mainFirst, newBeside, withAmounts, type Found, type ScanFood, type Seen, type Sized } from '../vendor/nutrilens/index.js'
import type { Estimate } from './estimate'
import { MACROS } from './types'

/** [id, name, usual grams, then per 100 g: kcal, protein, all carbohydrate, fat, fibre] */
export type ScanRow = [string, string, number, number, number, number, number, number]

/** Guesses less likely than this aren't worth offering. */
const WORTH_OFFERING = 0.03

export function plateReader(rows: ScanRow[]) {
  const table = new Map(rows.map((r) => [r[0], r]))
  const foodById = (id: string): ScanFood | null => {
    const r = table.get(id)
    return r ? { name: r[1], prior: { servingG: r[2] }, per100g: { kcal: r[3], protein: r[4], carbs: r[5], fat: r[6] } } : null
  }

  const add = (items: Sized[]): Estimate => {
    const values = { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    for (const { id, grams } of items) {
      const [, , , kcal, protein, carbs, fat, fibre] = table.get(id)!
      values.kcal += (kcal * grams) / 100
      values.protein += (protein * grams) / 100
      // American tables count fibre as carbohydrate. UK labels don't.
      values.carbs += (Math.max(0, carbs - fibre) * grams) / 100
      values.fat += (fat * grams) / 100
    }
    for (const k of ['kcal', ...MACROS] as const) values[k] = Math.round(values[k])
    const names = items.map((i) => table.get(i.id)![1])
    return { name: names.join(', ').slice(0, 80), values, saw: items.map((i, n) => `${names[n]} ${Math.round(i.grams)} g`).join(', ') }
  }
  const size = (items: Found[], seen: Seen['seen']) => withAmounts(items, seen, foodById, { hold: items.length > 1 ? PLATE_HOLD : DISH_HOLD })

  /** What a photo adds up to, with the next likeliest dishes. Null when there's no food in it. `around` looks for side dishes. */
  return async (result: Seen, around: (dish: string) => Promise<Found[]>): Promise<Estimate | null> => {
    let items = foodsIn(result, foodById)
    if (!result.isFood || !items.length) return null
    const dish = isDish(items)
    if (dish) {
      const sides = newBeside(items, await around(foodById(items[0].id)!.name), foodById)
      if (sides.length) items = size([...items, ...sides], result.seen)
    }
    const [first, ...sides] = items
    const others: Estimate[] = []
    const names = new Set([foodById(first.id)!.name.toLowerCase()])
    for (const guess of mainFirst(result.top)) {
      const name = foodById(guess.id)?.name.toLowerCase()
      if (!name || names.has(name) || guess.prob < WORTH_OFFERING || others.length === 4) continue
      // A plate of plain foods might be one dish instead. Swapping a single food on it would be a guess too far.
      if (!dish && sides.length && guess.id.startsWith('cam:')) continue
      names.add(name)
      others.push(add(size([guess, ...(dish ? newBeside([guess], sides, foodById) : [])], result.seen)))
    }
    return { ...add(items), others }
  }
}
