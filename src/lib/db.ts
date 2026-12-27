import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Profile } from './allowance'
import type { Entry, Food, Nutrients, SavedFood } from './types'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry; indexes: { day: string } }
  foods: { key: string; value: SavedFood; indexes: { barcode: string } }
  settings: { key: string; value: unknown }
}

let opening: Promise<IDBPDatabase<Schema>> | undefined
function db() {
  opening ??= openDB<Schema>('macro-tracker', 1, {
    upgrade(d) {
      d.createObjectStore('entries', { keyPath: 'id' }).createIndex('day', 'day')
      d.createObjectStore('foods', { keyPath: 'id' }).createIndex('barcode', 'barcode')
      d.createObjectStore('settings')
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

export interface Everything {
  entries: Entry[]
  foods: SavedFood[]
  targets?: Nutrients
  profile?: Profile
}

export async function readEverything(): Promise<Everything> {
  const d = await db()
  return { entries: await d.getAll('entries'), foods: await d.getAll('foods'), targets: await getTargets(), profile: await getProfile() }
}

/** Adds to what's there. Matching ids are overwritten; nothing is removed. All or nothing. */
export async function mergeEverything(data: Everything): Promise<void> {
  const tx = (await db()).transaction(['entries', 'foods', 'settings'], 'readwrite')
  for (const e of data.entries) tx.objectStore('entries').put(e)
  for (const f of data.foods) tx.objectStore('foods').put(f)
  if (data.targets) tx.objectStore('settings').put(data.targets, 'targets')
  if (data.profile) tx.objectStore('settings').put(data.profile, 'profile')
  await tx.done
}
