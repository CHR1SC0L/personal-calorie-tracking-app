import type { Food, Unit } from './types'

/** [id, name, kcal, protein, carbs, fat, 'ml' when measured per 100 ml] */
type Row = [string, string, number, number, number, number, Unit?]

let loading: Promise<Food[]> | undefined
export function loadBasics(): Promise<Food[]> {
  loading ??= import('../data/basics.json').then((m) =>
    (m.default as unknown as Row[]).map(([id, name, kcal, protein, carbs, fat, unit = 'g']) => ({
      id: `basics:${id}`, name, unit, source: 'basics' as const, per100: { kcal, protein, carbs, fat },
    })),
  )
  return loading
}
