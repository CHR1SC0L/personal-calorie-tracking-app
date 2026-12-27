export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const
export type Meal = (typeof MEALS)[number]
export type Unit = 'g' | 'ml'

export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
}
export const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'fat'] as const

export interface FoodInfo {
  id: string
  name: string
  brand?: string
  barcode?: string
  unit: Unit
  /** Amount of one serving, in `unit`. */
  serving?: number
  source: 'off' | 'basics' | 'mine'
  /** Pack size as printed, to tell similar products apart. */
  pack?: string
  /** Id of the built-in food this one corrects. */
  replaces?: string
}

/** Nutrients are per 100 g or 100 ml. */
export interface Food extends FoodInfo {
  per100: Nutrients
}

/** A food whose label values may be missing (null means unknown, not zero). */
export interface FoodDraft extends FoodInfo {
  per100: { [K in keyof Nutrients]: number | null }
}

export interface SavedFood extends Food {
  lastUsed?: number
  lastAmount?: number
}

export interface Entry {
  id: string
  day: string
  meal: Meal
  food: Food
  amount: number
  at: number
}
