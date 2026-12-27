import { describe, expect, it } from 'vitest'
import { CLAUDE_MESSAGE, readEstimate } from '../src/lib/estimate'

const values = (t: string) => readEstimate(t)?.values

describe('readEstimate', () => {
  it('reads the layout it asks for, ignoring the sentence under it', () => {
    expect(readEstimate('```\nMeal: Chicken katsu curry\nCalories: 1080\nProtein: 42\nCarbs: 130\nFat: 38\n```\nI assumed 300 g of cooked rice.')).toEqual({
      name: 'Chicken katsu curry', values: { kcal: 1080, protein: 42, carbs: 130, fat: 38 },
    })
  })
  it('copes with bold, bullets, units, ranges and thousands', () => {
    expect(readEstimate('Here you go!\r\n- **Meal:** Burger & chips\r\n- **Calories:** ~1,150 kcal\r\n- **Protein**: 40-50g\r\n- **Carbohydrates (g):** 95.4 g\r\n- **Fat:** 60 to 70 g (22 g saturated)')).toEqual({
      name: 'Burger & chips', values: { kcal: 1150, protein: 45, carbs: 95, fat: 65 },
    })
    expect(values('Calories: 1,100–1,300 kcal')?.kcal).toBe(1200)
  })
  it('never reads kilojoules as calories', () => {
    expect(values('Energy: 3,264 kJ / 780 kcal')?.kcal).toBe(780)
    expect(readEstimate('Energy: 3264 kJ')).toBeNull()
    expect(readEstimate('Energy: 3,000-3,300 kJ')).toBeNull()
  })
  it('leaves a missing macro unknown, not zero', () => {
    expect(values('Calories: 500\nProtein: not sure\nFat: 0')).toEqual({ kcal: 500, protein: null, carbs: null, fat: 0 })
  })
  it('refuses anything without calories, including the message itself', () => {
    for (const t of ['', 'milk, eggs, bread', 'https://example.com/780', CLAUDE_MESSAGE]) expect(readEstimate(t)).toBeNull()
  })
})
