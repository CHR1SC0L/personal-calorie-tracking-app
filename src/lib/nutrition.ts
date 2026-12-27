import { MACROS, NUTRIENT_KEYS, type Entry, type Food, type FoodDraft, type Nutrients, type Part } from './types'

export const KJ_PER_KCAL = 4.184

/** Reference intakes for an average adult, as printed on UK food packs. */
export const REFERENCE_INTAKE: Nutrients = { kcal: 2000, protein: 50, carbs: 260, fat: 70 }

export function scale(per100: Nutrients, amount: number): Nutrients {
  const f = amount / 100
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
  }
}

export function total(entries: Pick<Entry, 'food' | 'amount'>[]): Nutrients {
  const sum: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  for (const e of entries) {
    const n = scale(e.food.per100, e.amount)
    for (const k of NUTRIENT_KEYS) sum[k] += n[k]
  }
  return sum
}

/** Where the calories came from. Adds up to `kcal`; `other` is alcohol, or macros nobody entered. */
export function energySplit(n: Nutrients): { protein: number; carbs: number; fat: number; other: number } {
  const from = { protein: n.protein * 4, carbs: n.carbs * 4, fat: n.fat * 9 }
  const sum = from.protein + from.carbs + from.fat
  const rest = n.kcal - sum
  // Labels are rounded, so a small gap means nothing.
  const other = rest > n.kcal * 0.05 ? rest : 0
  const f = sum ? (n.kcal - other) / sum : 0
  return { protein: from.protein * f, carbs: from.carbs * f, fat: from.fat * f, other }
}

/** One item made from several foods. An amount of 100 is the whole thing. */
export function mealFrom(id: string, name: string, parts: Part[]): Food {
  const unknown = MACROS.filter((k) => parts.some((p) => p.food.unknown?.includes(k)))
  return { id, name, unit: 'g', source: 'mine', whole: true, per100: total(parts), parts, ...(unknown.length ? { unknown } : {}) }
}

export function isComplete(food: FoodDraft): food is Food {
  return NUTRIENT_KEYS.every((k) => food.per100[k] !== null)
}

/** True when label values can't be right, or the calories don't match the macros. */
export function looksWrong(n: Nutrients, whole = false): boolean {
  if (!whole && (n.protein + n.carbs + n.fat > 105 || n.kcal > 905)) return true
  const fromMacros = n.protein * 4 + n.carbs * 4 + n.fat * 9
  const gap = Math.abs(fromMacros - n.kcal)
  return gap > 40 && gap > 0.25 * Math.max(fromMacros, n.kcal)
}

/** Reads what someone typed. Accepts a decimal comma. Null when it isn't a number of zero or more. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return Number(t)
}

/** How many eggs, slices and so on an amount is. Null if it isn't counted, or was weighed instead. */
export function pieces(food: Pick<Food, 'piece' | 'serving'>, amount: number): number | null {
  if (!food.piece || !food.serving) return null
  const n = Math.round((amount / food.serving) * 100) / 100
  // A few halves, quarters or thirds are counted. Anything else came off the scales.
  const part = Math.round((n % 1) * 100)
  return n > 0 && Math.abs(n * food.serving - amount) < 0.01 * food.serving && (!part || (n < 5 && [25, 33, 50, 67, 75].includes(part))) ? n : null
}

export function plural(name: string, n: number): string {
  if (n <= 1) return name
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`
  return name + (/(ch|sh|s|x|ato)$/.test(name) ? 'es' : 's')
}

/** "150 g", "2 eggs", or "1 portion" for a meal logged as a whole. */
export function amountText(food: Pick<Food, 'whole' | 'unit' | 'piece' | 'serving'>, amount: number): string {
  const count = pieces(food, amount)
  if (count !== null) return `${count} ${plural(food.piece!, count)}`
  if (!food.whole) return `${(amount < 10 ? round1(amount) : Math.round(amount)).toLocaleString('en-GB')} ${food.unit}`
  const n = Math.round(amount) / 100
  return `${n} ${n === 1 ? 'portion' : 'portions'}`
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}
