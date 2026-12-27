import type { Nutrients } from './types'

/** What Claude or the photo scanner made of a photo. Null means it didn't give a number. */
export interface Estimate {
  name: string
  values: { [K in keyof Nutrients]: number | null }
  /** From the scanner: the foods and amounts it's going by. */
  saw?: string
  /** From the scanner: what else it might be. */
  others?: Estimate[]
}

export const CLAUDE_MESSAGE = `I'll send photos of meals in this chat. For each one, estimate the whole meal as served. Start your reply with a code block laid out exactly like this:

Meal: a short, specific name
Calories: number in kcal
Protein: number in g
Carbs: number in g, without fibre, as on UK labels
Fat: number in g

Give one number per line, not a range. If there are several dishes, add them together. Count the oil, butter and sauce it was probably made with. If I tell you the size or how it was cooked, use that.

Under the block, say in one sentence what you assumed.`

const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?|\.\d+`
const AMOUNT = new RegExp(`(${NUMBER})(?:\\s*(?:kcal|g)?\\s*(?:-|–|—|to)\\s*(${NUMBER}))?\\s*(kcal|kj)?`, 'gi')
const toNumber = (t: string) => Number(/,\d{3}(?!\d)/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.'))

/** The first amount in the text, or the middle of a range. Skips kilojoules. */
function amount(text: string): number | null {
  for (const [, from, to, unit] of text.matchAll(AMOUNT)) {
    if (unit?.toLowerCase() === 'kj') continue
    return Math.round(to ? (toNumber(from) + toNumber(to)) / 2 : toNumber(from))
  }
  return null
}

const KEYS: [keyof Nutrients, RegExp][] = [['kcal', /^(calories|energy|kcal)$/], ['protein', /^protein$/], ['carbs', /^(carbs|carbohydrates?)$/], ['fat', /^(total )?fat$/]]

/** Reads a copied reply. Null when there are no calories in it, so it can't be one. */
export function readEstimate(text: string): Estimate | null {
  const found: Estimate = { name: '', values: { kcal: null, protein: null, carbs: null, fat: null } }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*_`#>|]/g, ' ').replace(/^[\s•-]+/, '')
    const [, label, rest] = /^([a-z ]+?)\s*(?:\([^)]*\))?\s*:\s*(.+)$/i.exec(line) ?? []
    if (!label) continue
    const l = label.toLowerCase()
    if (!found.name && /^(meal|name|dish)$/.test(l)) found.name = rest.trim().replace(/\s+/g, ' ').slice(0, 80)
    const key = KEYS.find(([, r]) => r.test(l))?.[0]
    if (key) found.values[key] ??= amount(rest)
  }
  return found.values.kcal === null ? null : found
}
