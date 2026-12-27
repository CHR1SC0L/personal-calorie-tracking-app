import { describe, expect, it } from 'vitest'
import { pastMeals, week } from '../src/lib/history'
import type { Entry, Meal } from '../src/lib/types'

let n = 0
const entry = (day: string, name: string, amount = 100, meal: Meal = 'Breakfast'): Entry => ({
  id: String(++n), day, meal, amount, at: n,
  food: { id: name, name, unit: 'g', source: 'mine', per100: { kcal: 200, protein: 10, carbs: 20, fat: 5 } },
})

describe('last 7 days', () => {
  it('averages only the days that were logged', () => {
    const w = week([entry('2026-12-20', 'a', 500), entry('2026-12-26', 'a', 900), entry('2026-12-26', 'b', 100), entry('2026-12-19', 'old', 5000), entry('2026-12-27', 'today', 5000)], '2026-12-26')
    expect(w.days.map((d) => d.day)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'])
    expect(w.logged).toBe(2)
    expect(w.days[0].eaten?.kcal).toBe(1000)
    expect(w.days[1].eaten).toBeNull()
    expect(w.average.kcal).toBe(1500)
    expect(w.average.protein).toBe(75)
  })
  it('copes with nothing logged', () => {
    expect(week([], '2026-12-26')).toMatchObject({ logged: 0, average: { kcal: 0 } })
  })
})

describe('meals to copy', () => {
  it('lists recent ones first, without repeats, for that meal only', () => {
    const list = [
      entry('2026-12-22', 'eggs'), entry('2026-12-23', 'oats', 50), entry('2026-12-23', 'milk', 200),
      entry('2026-12-24', 'milk', 200), entry('2026-12-24', 'oats', 50), entry('2026-12-25', 'oats', 80), entry('2026-12-25', 'curry', 300, 'Dinner'),
    ]
    const got = pastMeals(list, 'Breakfast')
    expect(got.map((m) => [m.day, m.entries.map((e) => e.food.name)])).toEqual([
      ['2026-12-25', ['oats']], ['2026-12-24', ['milk', 'oats']], ['2026-12-22', ['eggs']],
    ])
    expect(pastMeals(list, 'Breakfast', 1)).toHaveLength(1)
    expect(pastMeals(list, 'Lunch')).toEqual([])
  })
})
