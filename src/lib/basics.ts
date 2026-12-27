import type { Food, Unit } from './types'

/** [id, name, kcal, protein, carbs, fat, 'ml' when measured per 100 ml] */
type Row = [string, string, number, number, number, number, Unit?]

let loading: Promise<Food[]> | undefined
export function loadBasics(): Promise<Food[]> {
  loading ??= Promise.all([import('../data/basics.json'), import('../data/pieces')]).then(([m, { PIECES }]) =>
    (m.default as unknown as Row[]).map(([id, name, kcal, protein, carbs, fat, unit = 'g']) => ({
      id: `basics:${id}`, name, unit, source: 'basics' as const, per100: { kcal, protein, carbs, fat },
      ...(PIECES[id] && { piece: PIECES[id][0], serving: PIECES[id][1] }),
    })),
  )
  return loading
}

/** Basics saved before they could be counted: adds what one weighs. */
export function withPieces<T extends Food>(saved: T[], basics: Food[]): T[] {
  const byId = new Map(basics.filter((f) => f.piece).map((f) => [f.id, f]))
  return saved.map((f) => {
    const now = f.piece ? undefined : byId.get(f.id)
    return now ? { ...f, piece: now.piece, serving: now.serving } : f
  })
}
