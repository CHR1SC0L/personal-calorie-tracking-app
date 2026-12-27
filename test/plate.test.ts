import { describe, expect, it } from 'vitest'
import foods from '../src/data/scan-foods.json'
import { plateReader, type ScanRow } from '../src/lib/plate'
import type { Seen } from '../src/vendor/nutrilens/index.js'

const rows = foods as unknown as ScanRow[]
const read = plateReader(rows)
const nothing = async () => []
const seen = (s: Partial<Seen>): Seen => ({ top: [], isFood: true, plate: null, dish: null, beside: [], seen: null, ...s })
const row = (id: string) => rows.find((r) => r[0] === id)!

describe('photo scanner', () => {
  it('has sensible numbers for every food it can name', () => {
    expect(new Set(rows.map((r) => r[0])).size).toBe(rows.length)
    for (const [id, name, grams, kcal, protein, carbs, fat] of rows) {
      expect(name, id).toBeTruthy()
      expect(grams, id).toBeGreaterThan(0)
      expect(kcal, id).toBeLessThanOrEqual(902)
      expect(protein + carbs + fat, id).toBeLessThanOrEqual(101)
    }
  })
  it('turns a dish into calories and macros, with fibre left out of the carbs', async () => {
    const [, name, grams, kcal, , carbs, , fibre] = row('chicken-curry')
    const e = (await read(seen({ top: [{ id: 'chicken-curry', prob: 0.8 }, { id: 'butter-chicken', prob: 0.1 }, { id: 'pizza', prob: 0.01 }] }), nothing))!
    expect(e.name).toBe(name)
    expect(e.values.kcal).toBe(Math.round((kcal * grams) / 100))
    expect(e.values.carbs).toBe(Math.round(((carbs - fibre) * grams) / 100))
    expect(e.saw).toBe(`${name} ${grams} g`)
    expect(e.others!.map((o) => o.name)).toEqual(['Butter chicken'])
  })
  it('adds side dishes, and keeps them when another dish is picked', async () => {
    const e = (await read(seen({ top: [{ id: 'chicken-curry', prob: 0.6 }, { id: 'butter-chicken', prob: 0.3 }] }), async () => [{ id: 'cam:white-rice', prob: 0.9 }]))!
    expect(e.name).toBe('Chicken curry, White rice')
    expect(e.others![0].name).toBe('Butter chicken, White rice')
  })
  it('sizes a plate by how much it looks like', async () => {
    const plate = [{ id: 'cam:toast', prob: 0.9 }, { id: 'cam:fried-egg', prob: 0.9 }]
    const at = async (kcal: number) => (await read(seen({ top: plate, plate, seen: [kcal, 15, 25, 15] }), nothing))!.values.kcal!
    expect(await at(500)).toBeGreaterThan(await at(200))
  })
  it("says so when there's no food", async () => {
    expect(await read(seen({ isFood: false, top: [{ id: 'pizza', prob: 0.5 }] }), nothing)).toBeNull()
    expect(await read(seen({}), nothing)).toBeNull()
  })
})
