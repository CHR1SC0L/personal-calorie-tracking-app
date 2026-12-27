const fold = (s: string) => s.normalize('NFD').replace(/[\p{M}'’]/gu, '').toLowerCase()
const split = (s: string) => fold(s).split(/[^a-z0-9%]+/).filter(Boolean)
const singular = (w: string) => (w.length > 4 && w.endsWith('oes') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)

/** Nudges for the built-in list: the everyday version of a food above the unusual one. */
const EVERYDAY = new Set(['average', 'basmati', 'beef', 'boiled', 'chicken', 'eating', 'farmed', 'grilled', 'raw', 'semi', 'skimmed', 'whole', 'pasteurised'])
const UNUSUAL = new Set(['duck', 'dried', 'goats', 'goose', 'homemade', 'lard', 'made', 'mincemeat', 'pies', 'pitta', 'powder', 'quail', 'sandwich', 'sheeps', 'uht', 'weighed', 'wild', 'yolk'])

/**
 * Ranks foods against typed text. Every typed word must start a word in the name or brand.
 * A food whose main name (before the first comma) is what was typed comes first.
 */
export function match<T extends { name: string; brand?: string }>(foods: T[], text: string, limit = 30): T[] {
  const wanted = split(text)
  if (!wanted.length) return []
  const starts = (x: string, w: string) => x.startsWith(w) || x === singular(w)
  const same = (x: string, w: string) => singular(x) === singular(w)
  const scored: { food: T; score: number }[] = []
  for (const food of foods) {
    const name = split(food.name)
    const all = food.brand ? [...name, ...split(food.brand)] : name
    if (!wanted.every((w) => all.some((x) => starts(x, w)))) continue
    const main = split(food.name.split(',')[0])
    let score = food.name.length
    if (main.every((x) => wanted.some((w) => same(x, w)))) score -= 300
    if (name[0] && starts(name[0], wanted[0])) score -= 200
    if (wanted.every((w) => all.some((x) => same(x, w)))) score -= 50
    for (const x of name) {
      if (wanted.some((w) => starts(x, w))) continue
      if (EVERYDAY.has(x)) score -= 25
      if (UNUSUAL.has(x)) score += 40
    }
    scored.push({ food, score })
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.food)
}
