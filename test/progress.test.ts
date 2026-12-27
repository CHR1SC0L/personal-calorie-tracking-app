import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { describe, expect, it } from 'vitest'
import { fromBackup, toBackup } from '../src/lib/backup'
import { best, changeSince, exercises, history, perSide, ticks, type Lift } from '../src/lib/progress'

const lift = (day: string, kg: number, reps: number, name = 'Bench press', at = 0): Lift => ({ id: `${name}${day}${kg}${reps}${at}`, name, day, kg, reps, at })

describe('personal records', () => {
  const sets = [lift('2026-12-01', 80, 5), lift('2026-12-08', 85, 3), lift('2026-12-15', 82.5, 5), lift('2026-12-22', 85, 4)]
  it('heavier wins, then more reps at the same weight', () => {
    expect(best(sets)).toMatchObject({ kg: 85, reps: 4 })
    expect(best([])).toBeUndefined()
  })
  it('marks each set that was a record when it was done, newest first', () => {
    expect(history(sets).map((s) => [s.day, s.record])).toEqual([
      ['2026-12-22', true], ['2026-12-15', false], ['2026-12-08', true], ['2026-12-01', true],
    ])
  })
  it('works it out by date, even when an old set is added late', () => {
    expect(history([...sets, lift('2026-11-01', 90, 1, 'Bench press', 9)]).filter((s) => s.record)).toHaveLength(1)
  })
  it('groups the same exercise whatever its capitals, most recent first', () => {
    const g = exercises([...sets, lift('2026-12-23', 60, 5, 'Squat'), lift('2026-12-24', 90, 1, 'bench  Press')])
    expect(g.map((e) => [e.name, e.best.kg])).toEqual([['Bench press', 90], ['Squat', 60]])
  })
  it('counts more sets as better only at the same weight and reps', () => {
    const l = [{ ...lift('2026-12-01', 30, 10), id: 'a' }, { ...lift('2026-12-02', 30, 10), id: 'b', sets: 3 }, { ...lift('2026-12-03', 30, 9), id: 'c', sets: 5 }]
    expect(history(l).map((x) => [x.id, x.record])).toEqual([['c', false], ['b', true], ['a', true]])
    expect(best([...l, lift('2026-12-04', 32, 6)])!.kg).toBe(32)
  })
  it('works out the plates for each side', () => {
    expect(perSide(90)).toEqual({ plates: [25, 10], left: 0 })
    expect(perSide(142.5)).toEqual({ plates: [25, 25, 10, 1.25], left: 0 })
    expect(perSide(61).left).toBe(0.5)
    expect(perSide(15).plates).toEqual([])
  })
  it('counts reps for bodyweight exercises', () => {
    expect(best([lift('2026-12-01', 0, 8, 'Pull-up'), lift('2026-12-02', 0, 11, 'Pull-up')])!.reps).toBe(11)
  })
})

describe('bodyweight', () => {
  it('compares with the last weigh-in at least that long ago, else the first', () => {
    const w = [{ day: '2026-11-01', kg: 82 }, { day: '2026-11-25', kg: 81 }, { day: '2026-12-27', kg: 80 }]
    expect(changeSince(w, 30)).toEqual({ from: '2026-11-25', kg: -1 })
    expect(changeSince(w.slice(1), 90)).toEqual({ from: '2026-11-25', kg: -1 })
    expect(changeSince(w.slice(2), 30)).toBeUndefined()
  })
  it('picks tidy axis steps', () => {
    expect(ticks(79.6, 82.6)).toEqual([80, 81, 82])
    for (let span = 1; span < 300; span += 0.7) expect(ticks(75.3, 75.3 + span).length, String(span)).toBeGreaterThan(1)
    expect(ticks(60, 100).length).toBeLessThanOrEqual(5)
    expect(ticks(80, 80).length).toBeGreaterThan(0)
  })
})

describe('storage upgrade', () => {
  it('keeps the food log from the first version, then stores weights and lifts', async () => {
    const food = { id: 'off:1', name: 'Oats', unit: 'g', source: 'off', per100: { kcal: 370, protein: 11, carbs: 60, fat: 8 } }
    const old = await openDB('macro-tracker', 1, {
      upgrade(d) {
        d.createObjectStore('entries', { keyPath: 'id' }).createIndex('day', 'day')
        d.createObjectStore('foods', { keyPath: 'id' }).createIndex('barcode', 'barcode')
        d.createObjectStore('settings')
      },
    })
    await old.put('entries', { id: 'e', day: '2026-12-27', meal: 'Lunch', food, amount: 50, at: 1 })
    await old.put('settings', { kcal: 2200, protein: 160, carbs: 200, fat: 60 }, 'targets')
    old.close()

    const db = await import('../src/lib/db')
    expect(await db.entriesFor('2026-12-27')).toHaveLength(1)
    expect((await db.getTargets())?.kcal).toBe(2200)

    await db.saveWeight({ day: '2026-12-27', kg: 80 })
    await db.saveWeight({ day: '2026-12-27', kg: 79.5 })
    await db.saveWeight({ day: '2026-12-01', kg: 81 })
    expect(await db.weights()).toEqual([{ day: '2026-12-01', kg: 81 }, { day: '2026-12-27', kg: 79.5 }])
    await db.saveLift({ ...lift('2026-12-27', 100, 5), sets: 3 })

    const all = await db.readEverything()
    const back = fromBackup(toBackup(all))
    expect(back.weights).toEqual(all.weights)
    expect(back.lifts).toEqual(all.lifts)
  })
  it('still opens older backups, and refuses broken weights', () => {
    const older = JSON.stringify({ format: 'macro-tracker-backup', version: 1, entries: [], foods: [] })
    expect(fromBackup(older)).toMatchObject({ weights: [], lifts: [] })
    expect(() => fromBackup(JSON.stringify({ ...JSON.parse(older), weights: [{ day: 'x', kg: 1 }] }))).toThrow('damaged')
    expect(() => fromBackup(JSON.stringify({ ...JSON.parse(older), lifts: [{ id: 'a' }] }))).toThrow('damaged')
  })
})
