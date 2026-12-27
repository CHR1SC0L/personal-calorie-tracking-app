import { isProfile } from './allowance'
import type { Everything } from './db'
import { isDayKey } from './dates'
import type { Lift, Weight } from './progress'
import { MACROS, MEALS, NUTRIENT_KEYS, type Entry, type Food, type Nutrients } from './types'

const FORMAT = 'macro-tracker-backup'

export function toBackup(data: Everything): string {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), ...data }, null, 1)
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const isStr = (v: unknown): v is string => typeof v === 'string' && v !== ''
const optional = (v: unknown, check: (v: unknown) => boolean) => v === undefined || check(v)

function isNutrients(v: any): v is Nutrients {
  return !!v && typeof v === 'object' && NUTRIENT_KEYS.every((k) => isNum(v[k]))
}

function isFood(v: any): v is Food {
  return (
    !!v && typeof v === 'object' && isStr(v.id) && isStr(v.name) && (v.unit === 'g' || v.unit === 'ml') &&
    ['off', 'basics', 'mine'].includes(v.source) && isNutrients(v.per100) &&
    optional(v.brand, isStr) && optional(v.barcode, isStr) && optional(v.serving, isNum) && optional(v.piece, isStr) && optional(v.pack, isStr) && optional(v.replaces, isStr) &&
    optional(v.whole, (w) => w === true) && optional(v.unknown, (u) => Array.isArray(u) && u.every((k) => MACROS.includes(k))) &&
    optional(v.parts, (p) => Array.isArray(p) && p.every((x) => !!x && typeof x === 'object' && isFood(x.food) && isNum(x.amount))) &&
    optional(v.lastUsed, isNum) && optional(v.lastAmount, isNum)
  )
}

function isEntry(v: any): v is Entry {
  return (
    !!v && typeof v === 'object' && isStr(v.id) && isDayKey(v.day) && MEALS.includes(v.meal) &&
    isFood(v.food) && isNum(v.amount) && isNum(v.at)
  )
}

function isWeight(v: any): v is Weight {
  return !!v && typeof v === 'object' && isDayKey(v.day) && isNum(v.kg)
}

function isLift(v: any): v is Lift {
  return !!v && typeof v === 'object' && isStr(v.id) && isStr(v.name) && isDayKey(v.day) && isNum(v.kg) && isNum(v.reps) && optional(v.sets, isNum) && isNum(v.at)
}

/** Throws when the file isn't a whole, valid backup. */
export function fromBackup(text: string): Everything {
  let d: any
  try {
    d = JSON.parse(text)
  } catch {
    throw new Error('not a backup')
  }
  if (d?.format !== FORMAT || d.version !== 1) throw new Error('not a backup')
  if (!Array.isArray(d.entries) || !d.entries.every(isEntry)) throw new Error('damaged')
  if (!Array.isArray(d.foods) || !d.foods.every(isFood)) throw new Error('damaged')
  if (!optional(d.targets, isNutrients)) throw new Error('damaged')
  if (!optional(d.profile, isProfile)) throw new Error('damaged')
  // Backups from before weights and lifts existed don't have these.
  const { weights = [], lifts = [] } = d
  if (!Array.isArray(weights) || !weights.every(isWeight)) throw new Error('damaged')
  if (!Array.isArray(lifts) || !lifts.every(isLift)) throw new Error('damaged')
  return { entries: d.entries, foods: d.foods, targets: d.targets, profile: d.profile, weights, lifts }
}
