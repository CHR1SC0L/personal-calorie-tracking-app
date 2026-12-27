import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Profile } from './allowance'
import type { Lift, Weight } from './progress'
import type { Entry, Food, Nutrients, Part, SavedFood } from './types'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry; indexes: { day: string } }
  foods: { key: string; value: SavedFood; indexes: { barcode: string } }
  settings: { key: string; value: unknown }
  weights: { key: string; value: Weight }
  lifts: { key: string; value: Lift }
}

let opening: Promise<IDBPDatabase<Schema>> | undefined
function db() {
  opening ??= openDB<Schema>('macro-tracker', 2, {
    // Each step only adds to what's there, so an upgrade never touches the log.
    upgrade(d, from) {
      if (from < 1) {
        d.createObjectStore('entries', { keyPath: 'id' }).createIndex('day', 'day')
        d.createObjectStore('foods', { keyPath: 'id' }).createIndex('barcode', 'barcode')
        d.createObjectStore('settings')
      }
      if (from < 2) {
        d.createObjectStore('weights', { keyPath: 'day' })
        d.createObjectStore('lifts', { keyPath: 'id' })
      }
    },
    // Another window needs a newer version: let go so it can upgrade.
    blocking(_now, _wanted, e) {
      ;(e.target as IDBDatabase).close()
      opening = undefined
    },
    // iOS can drop the connection in the background; reopen on next use.
    terminated: () => (opening = undefined),
  }).catch((e) => {
    opening = undefined
    throw e
  })
  return opening
}

export async function entriesFor(day: string): Promise<Entry[]> {
  const list = await (await db()).getAllFromIndex('entries', 'day', day)
  return list.sort((a, b) => a.at - b.at)
}

/** Every entry from one day to another, both included. */
export async function entriesBetween(from: string, to: string): Promise<Entry[]> {
  return (await db()).getAllFromIndex('entries', 'day', IDBKeyRange.bound(from, to))
}

/** All or nothing, so a copied meal is never half there. */
export async function addEntries(list: Entry[]): Promise<void> {
  const tx = (await db()).transaction('entries', 'readwrite')
  for (const e of list) tx.store.put(e)
  await tx.done
}

export async function deleteEntries(list: Entry[]): Promise<void> {
  const tx = (await db()).transaction('entries', 'readwrite')
  for (const e of list) tx.store.delete(e.id)
  await tx.done
}

/** Saves the entry and remembers the food and amount for next time. */
export async function saveEntry(entry: Entry, remember = true): Promise<void> {
  const tx = (await db()).transaction(['entries', 'foods'], 'readwrite')
  tx.objectStore('entries').put(entry)
  if (remember) {
    tx.objectStore('foods').put({ ...entry.food, lastUsed: Date.now(), lastAmount: entry.amount })
  }
  await tx.done
}

export async function deleteEntry(id: string): Promise<void> {
  await (await db()).delete('entries', id)
}

export async function savedFoods(): Promise<SavedFood[]> {
  const list = await (await db()).getAll('foods')
  return list.sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0))
}

/** The user's own version of a barcode wins over a remembered online one. */
export async function foodByBarcode(barcode: string): Promise<SavedFood | undefined> {
  const list = await (await db()).getAllFromIndex('foods', 'barcode', barcode)
  return list.find((f) => f.source === 'mine') ?? list[0]
}

/** Saves a food the user typed in, replacing any other version of the same food. */
export async function saveMyFood(food: Food, replaces?: string): Promise<void> {
  const tx = (await db()).transaction('foods', 'readwrite')
  if (food.barcode) {
    for (const key of await tx.store.index('barcode').getAllKeys(food.barcode)) tx.store.delete(key)
  }
  if (replaces) tx.store.delete(replaces)
  tx.store.put({ ...food, lastUsed: Date.now() })
  await tx.done
}

/** Puts a food in the recent list without logging it. */
export async function rememberFood(food: Food, amount: number): Promise<void> {
  await (await db()).put('foods', { ...food, lastUsed: Date.now(), lastAmount: amount })
}

export interface MealDraft {
  name: string
  parts: Part[]
}

/** The meal being created, kept so that closing the app halfway doesn't lose it. */
export async function getMealDraft(): Promise<MealDraft | undefined> {
  return (await (await db()).get('settings', 'mealDraft')) as MealDraft | undefined
}

export async function setMealDraft(d: MealDraft | undefined): Promise<void> {
  if (d) await (await db()).put('settings', d, 'mealDraft')
  else await (await db()).delete('settings', 'mealDraft')
}

export async function deleteFood(id: string): Promise<void> {
  await (await db()).delete('foods', id)
}

export async function getTargets(): Promise<Nutrients | undefined> {
  return (await (await db()).get('settings', 'targets')) as Nutrients | undefined
}

export async function setTargets(t: Nutrients): Promise<void> {
  await (await db()).put('settings', t, 'targets')
}

export async function getProfile(): Promise<Profile | undefined> {
  return (await (await db()).get('settings', 'profile')) as Profile | undefined
}

/** Saves worked-out targets with the details they came from. */
export async function savePlan(profile: Profile, targets: Nutrients): Promise<void> {
  const tx = (await db()).transaction('settings', 'readwrite')
  tx.store.put(profile, 'profile')
  tx.store.put(targets, 'targets')
  await tx.done
}

export async function lastBackup(): Promise<number | undefined> {
  return (await (await db()).get('settings', 'lastBackup')) as number | undefined
}

export async function setLastBackup(at: number): Promise<void> {
  await (await db()).put('settings', at, 'lastBackup')
}

/** Oldest first. */
export async function weights(): Promise<Weight[]> {
  return (await db()).getAll('weights')
}

/** Replaces any weight already saved for that day. */
export async function saveWeight(w: Weight): Promise<void> {
  await (await db()).put('weights', w)
}

export async function deleteWeight(day: string): Promise<void> {
  await (await db()).delete('weights', day)
}

export async function lifts(): Promise<Lift[]> {
  return (await db()).getAll('lifts')
}

export async function saveLift(l: Lift): Promise<void> {
  await (await db()).put('lifts', l)
}

export async function deleteLift(id: string): Promise<void> {
  await (await db()).delete('lifts', id)
}

export type Units = 'metric' | 'imperial'

export async function getUnits(): Promise<Units> {
  return ((await (await db()).get('settings', 'units')) as Units | undefined) ?? 'metric'
}

export async function setUnits(u: Units): Promise<void> {
  await (await db()).put('settings', u, 'units')
}

export interface Everything {
  entries: Entry[]
  foods: SavedFood[]
  targets?: Nutrients
  profile?: Profile
  weights?: Weight[]
  lifts?: Lift[]
}

export async function readEverything(): Promise<Everything> {
  const d = await db()
  return {
    entries: await d.getAll('entries'), foods: await d.getAll('foods'), targets: await getTargets(), profile: await getProfile(),
    weights: await d.getAll('weights'), lifts: await d.getAll('lifts'),
  }
}

/** Adds to what's there. Matching ids are overwritten; nothing is removed. All or nothing. */
export async function mergeEverything(data: Everything): Promise<void> {
  const tx = (await db()).transaction(['entries', 'foods', 'settings', 'weights', 'lifts'], 'readwrite')
  for (const e of data.entries) tx.objectStore('entries').put(e)
  for (const f of data.foods) tx.objectStore('foods').put(f)
  if (data.targets) tx.objectStore('settings').put(data.targets, 'targets')
  if (data.profile) tx.objectStore('settings').put(data.profile, 'profile')
  for (const w of data.weights ?? []) tx.objectStore('weights').put(w)
  for (const l of data.lifts ?? []) tx.objectStore('lifts').put(l)
  await tx.done
}
