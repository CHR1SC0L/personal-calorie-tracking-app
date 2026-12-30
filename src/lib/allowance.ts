import type { Nutrients } from './types'

export const SEXES = ['male', 'female'] as const
export const ACTIVITIES = ['none', 'light', 'regular', 'heavy'] as const
export const GOALS = ['lose', 'maintain', 'build'] as const

export interface Profile {
  sex: (typeof SEXES)[number]
  age: number
  kg: number
  cm: number
  activity: (typeof ACTIVITIES)[number]
  goal: (typeof GOALS)[number]
  /** Missing from details saved before this was asked, when everyone was treated as lifting. */
  lifts?: boolean
}

/** What the inputs may be. The formula was made from adults, so it isn't used for under-18s. */
export const LIMITS = { age: [18, 100], kg: [35, 300], cm: [120, 230] } as const

/** Conventional multipliers from resting to whole-day energy. */
const ACTIVITY_FACTOR = { none: 1.2, light: 1.375, regular: 1.55, heavy: 1.725 }
const GOAL_KCAL = { lose: -500, maintain: 0, build: 250 }
/** Grams per kg. Within the ISSN's 1.4-2.0 for people who train, at the top end when cutting. */
const PROTEIN_PER_KG = { lose: 2, maintain: 1.8, build: 1.8 }
/** For anyone else: above the UK's 0.75 minimum, and enough for the 1.0-1.2 advised past 65. */
const EVERYDAY_PROTEIN_PER_KG = 1
/** UK advice is up to 35% from fat and about half from carbs. Lifters get less fat, to fit the protein in. */
const FAT_SHARE = { lifter: 0.25, everyday: 0.3 }
const FLOOR = { male: 1500, female: 1200 }

export interface Allowance {
  maintenance: number
  targets: Nutrients
  note?: 'floor' | 'underweight'
}

const to10 = (n: number) => Math.round(n / 10) * 10

/** Mifflin-St Jeor resting energy, times activity, plus or minus the goal. */
export function allowance(p: Profile): Allowance {
  const resting = 10 * p.kg + 6.25 * p.cm - 5 * p.age + (p.sex === 'male' ? 5 : -161)
  const whole = resting * ACTIVITY_FACTOR[p.activity]
  const m2 = (p.cm / 100) ** 2
  const maintenance = to10(whole)

  let kcal = to10(whole + GOAL_KCAL[p.goal])
  let note: Allowance['note']
  if (p.goal === 'lose') {
    if (p.kg / m2 < 18.5) {
      kcal = maintenance
      note = 'underweight'
    } else if (kcal < FLOOR[p.sex]) {
      kcal = FLOOR[p.sex]
      note = 'floor'
    }
  }

  // Body fat doesn't need feeding protein, so stop counting weight past a BMI of 30.
  const protein = Math.round(Math.min(p.kg, 30 * m2) * (p.lifts === false ? EVERYDAY_PROTEIN_PER_KG : PROTEIN_PER_KG[p.goal]))
  const fat = Math.round((kcal * FAT_SHARE[p.lifts === false ? 'everyday' : 'lifter']) / 9)
  const carbs = Math.round((kcal - protein * 4 - fat * 9) / 4)
  return { maintenance, targets: { kcal, protein, carbs, fat }, note }
}

const KG_PER_LB = 0.45359237
const CM_PER_INCH = 2.54

export const stoneToKg = (st: number, lb: number) => (st * 14 + lb) * KG_PER_LB
export const feetToCm = (ft: number, inches: number) => (ft * 12 + inches) * CM_PER_INCH

export function kgToStone(kg: number): [number, number] {
  const lb = Math.round((kg / KG_PER_LB) * 10) / 10
  const st = Math.floor(lb / 14)
  const rest = Math.round((lb - st * 14) * 10) / 10
  return [st, rest]
}

export function cmToFeet(cm: number): [number, number] {
  const inches = Math.round((cm / CM_PER_INCH) * 10) / 10
  const ft = Math.floor(inches / 12)
  return [ft, Math.round((inches - ft * 12) * 10) / 10]
}

export function isProfile(v: any): v is Profile {
  const within = (n: unknown, [min, max]: readonly [number, number]) => typeof n === 'number' && n >= min && n <= max
  return (
    !!v && typeof v === 'object' && SEXES.includes(v.sex) && ACTIVITIES.includes(v.activity) && GOALS.includes(v.goal) &&
    (v.lifts === undefined || typeof v.lifts === 'boolean') &&
    within(v.age, LIMITS.age) && within(v.kg, LIMITS.kg) && within(v.cm, LIMITS.cm)
  )
}
