import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PIECES } from '../src/data/pieces'
import { loadBasics, withPieces } from '../src/lib/basics'
import { fromBackup, toBackup } from '../src/lib/backup'
import { normaliseBarcode } from '../src/lib/barcode'
import { dayLabel, isDayKey, shiftDay } from '../src/lib/dates'
import * as db from '../src/lib/db'
import { match } from '../src/lib/match'
import { amountText, energySplit, isComplete, looksWrong, mealFrom, parseNumber, pieces, plural, scale, total } from '../src/lib/nutrition'
import { lookup, OffError, search, searchQuery, toDraft } from '../src/lib/off'
import type { Entry, Food } from '../src/lib/types'

const oats: Food = {
  id: 'off:1', name: 'Oats', barcode: '5000000000001', unit: 'g', source: 'off',
  per100: { kcal: 370, protein: 11, carbs: 60, fat: 8 },
}
const entry = (o: Partial<Entry> = {}): Entry => ({
  id: 'e1', day: '2026-12-27', meal: 'Breakfast', food: oats, amount: 50, at: 1, ...o,
})

describe('nutrition', () => {
  it('scales per-100 values and totals them', () => {
    expect(scale(oats.per100, 50)).toEqual({ kcal: 185, protein: 5.5, carbs: 30, fat: 4 })
    expect(total([entry(), entry({ amount: 100 })]).kcal).toBe(555)
    expect(total([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 })
  })
  it('flags labels that cannot be right', () => {
    expect(looksWrong(oats.per100)).toBe(false)
    expect(looksWrong({ kcal: 1548, protein: 11, carbs: 60, fat: 8 })).toBe(true) // kJ typed as kcal
    expect(looksWrong({ kcal: 100, protein: 60, carbs: 60, fat: 0 })).toBe(true)
    expect(looksWrong({ kcal: 0, protein: 0, carbs: 0, fat: 0 })).toBe(false)
    expect(looksWrong({ kcal: 899, protein: 0, carbs: 0, fat: 99.9 })).toBe(false) // oil
  })
  it('handles whole meals', () => {
    const meal = { whole: true as const, unit: 'g' as const }
    expect(amountText(meal, 100)).toBe('1 portion')
    expect(amountText(meal, 50)).toBe('0.5 portions')
    expect(amountText(oats, 150)).toBe('150 g')
    expect(looksWrong({ kcal: 1200, protein: 60, carbs: 120, fat: 50 }, true)).toBe(false)
    expect(looksWrong({ kcal: 5000, protein: 60, carbs: 120, fat: 50 }, true)).toBe(true) // kJ off the menu
  })
  it('splits calories by macro, always adding up', () => {
    const add = (s: ReturnType<typeof energySplit>) => s.protein + s.carbs + s.fat + s.other
    const normal = energySplit({ kcal: 500, protein: 40, carbs: 50, fat: 15 }) // macros come to 495
    expect(normal.other).toBe(0)
    expect(add(normal)).toBeCloseTo(500)
    const beer = energySplit({ kcal: 200, protein: 2, carbs: 15, fat: 0 })
    expect(beer.other).toBeCloseTo(132)
    expect(add(beer)).toBeCloseTo(200)
    expect(add(energySplit({ kcal: 300, protein: 0, carbs: 0, fat: 0 }))).toBe(300)
    expect(add(energySplit({ kcal: 0, protein: 0, carbs: 0, fat: 0 }))).toBe(0)
  })
  it('adds foods up into one meal', () => {
    const milk = { ...oats, id: 'm', name: 'Milk', unit: 'ml' as const, per100: { kcal: 50, protein: 3.5, carbs: 5, fat: 1.8 } }
    const whey = { ...oats, id: 'w', name: 'Whey', per100: { kcal: 400, protein: 80, carbs: 6, fat: 7 }, unknown: ['fat' as const] }
    const shake = mealFrom('mine:1', 'Shake', [{ food: whey, amount: 25 }, { food: milk, amount: 300 }])
    expect(shake.per100.kcal).toBeCloseTo(250)
    expect(shake.per100.protein).toBeCloseTo(30.5)
    expect(shake).toMatchObject({ whole: true, unknown: ['fat'] })
    expect(amountText(shake, 100)).toBe('1 portion')
  })
  it('reads typed numbers', () => {
    expect(parseNumber('12,5')).toBe(12.5)
    expect(parseNumber(' 40 ')).toBe(40)
    for (const bad of ['', '-1', '1e3', 'abc', '1.2.3', '.']) expect(parseNumber(bad)).toBeNull()
  })
})

describe('dates', () => {
  it('moves across months, years and clock changes', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31')
    expect(shiftDay('2026-03-29', 1)).toBe('2026-03-30')
    expect(dayLabel('2026-12-26', '2026-12-27')).toBe('Yesterday')
    expect(dayLabel('2025-12-20', '2026-12-27')).toBe('20 Dec 2025')
    expect(isDayKey('2026-02-30')).toBe(false)
  })
})

describe('barcodes', () => {
  it('checks the check digit and pads UPC-A', () => {
    expect(normaliseBarcode('3017624010701')).toBe('3017624010701')
    expect(normaliseBarcode('3017624010702')).toBeNull()
    expect(normaliseBarcode('036000291452')).toBe('0036000291452')
    expect(normaliseBarcode('96385074')).toBe('96385074')
    expect(normaliseBarcode('hello')).toBeNull()
  })
})

describe('Open Food Facts', () => {
  afterEach(() => vi.unstubAllGlobals())
  const reply = (status: number, body: unknown) => vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }))

  it('reads a product', () => {
    const d = toDraft({
      code: '1', product_name: 'Nutella', brands: 'Ferrero,Nutella', serving_quantity: '15', serving_size: '15 g',
      nutriments: { 'energy-kcal_100g': 539, energy_100g: 2255, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 },
    })!
    expect(d).toMatchObject({ name: 'Nutella', brand: 'Ferrero', serving: 15, unit: 'g' })
    expect(d.per100).toEqual({ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9 })
    expect(isComplete(d)).toBe(true)
  })
  it('converts kJ and leaves missing values unknown', () => {
    const d = toDraft({ code: '1', product_name: 'X', quantity: '1 L', nutriments: { energy_100g: 418.4, fat_100g: 0 } })!
    expect(d.per100).toEqual({ kcal: 100, protein: null, carbs: null, fat: 0 })
    expect(d.unit).toBe('ml')
    expect(isComplete(d)).toBe(false)
  })
  it('tells not found apart from busy and broken', async () => {
    vi.stubGlobal('fetch', reply(404, { status: 0 }))
    expect(await lookup('3017624010701')).toBeNull()
    vi.stubGlobal('fetch', reply(503, {}))
    await expect(lookup('3017624010701')).rejects.toMatchObject({ kind: 'busy' })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('x') }))
    await expect(lookup('3017624010701')).rejects.toBeInstanceOf(OffError)
  })
  it('tries typed words as the brand', () => {
    const q = searchQuery('My Protein impact whey')
    expect(q).toContain('(my protein impact whey)')
    expect(q).toContain('(brands:("xx:my-protein" OR "xx:myprotein") AND ((impact whey) OR (impact whey*)))')
    expect(searchQuery('whey myprotein')).toContain('(brands:("xx:myprotein") AND (whey))')
    expect(searchQuery('mypro')).toContain('(mypro*) OR')
    expect(searchQuery('my pro')).toContain('(brands:xx\\:my-pro*)')
    expect(searchQuery('my')).not.toContain('*')
    expect(searchQuery("Sainsbury's")).toContain('"xx:sainsbury-s"')
    expect(searchQuery('beans OR (x) AND')).not.toMatch(/beans OR|x\) AND\)/)
    expect(searchQuery(' "": ')).toBe('')
  })
  it('hides repeats and keeps UK results when the wider search fails', async () => {
    const hit = (code: string, name: string) => ({ code, product_name: name, nutriments: { 'energy-kcal_100g': 400, proteins_100g: 80, carbohydrates_100g: 5, fat_100g: 6 } })
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1 ? new Response(JSON.stringify({ hits: [hit('1', 'Whey'), hit('2', 'whey'), hit('3', 'Clear whey')] })) : new Response('', { status: 503 }))))
    expect((await search('whey')).map((f) => f.id)).toEqual(['off:1', 'off:3'])
  })
  it('searches UK first, then everywhere, without query syntax', async () => {
    const f = vi.fn(async (url: string) => {
      const q = new URL(url).searchParams.get('q')!
      return new Response(JSON.stringify({ hits: q.includes('united-kingdom') ? [] : [{ code: '9', product_name: { en: 'Beans' }, brands: ['Heinz'] }] }))
    })
    vi.stubGlobal('fetch', f)
    const r = await search('heinz: "beans" (x)')
    expect(r[0]).toMatchObject({ name: 'Beans', brand: 'Heinz' })
    expect(new URL(f.mock.calls[1][0]).searchParams.get('q')).toBe(searchQuery('heinz beans x'))
  })
})

describe('search results from the live service', () => {
  it('cleans brand tags and puts usable foods first', async () => {
    const hits = [
      { code: '4943369057406', brands: ['xx:Waitrose'], quantity: '420g', product_name: 'Baked Beans' },
      { code: '5000157026071', brands: ['xx:heinz'], quantity: '415 g', product_name: 'Baked Beans', nutriments: { 'energy-kcal_100g': 81, fat_100g: 0.4, carbohydrates_100g: 15.5, proteins_100g: 4.8 } },
    ]
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ hits }))))
    const r = await search('beans')
    vi.unstubAllGlobals()
    expect(r.map((f) => f.brand)).toEqual(['Heinz', 'Waitrose'])
    expect(r[0].pack).toBe('415 g')
    expect(toDraft({ code: '1', brands: ['xx:sainsbury-s'] })?.brand).toBe("Sainsbury's")
  })
})

describe('built-in basics', () => {
  it('has sane published values and finds everyday foods', async () => {
    const all = await loadBasics()
    expect(all.length).toBeGreaterThan(2700)
    for (const f of all) {
      expect(isComplete(f), f.name).toBe(true)
      expect(f.per100.kcal, f.name).toBeLessThanOrEqual(905)
    }
    expect(match(all, 'banana')[0]).toMatchObject({ name: 'Bananas, flesh only', per100: { kcal: 81, protein: 1.2, carbs: 20.3, fat: 0.1 } })
    for (const q of ['chicken breast', 'semi skimmed milk', 'boiled egg', 'basmati rice', 'porridge oats', 'olive oil', 'potatoes', 'cheddar'])
      expect(match(all, q).length, q).toBeGreaterThan(0)
    expect(match(all, 'eggs')[0].name).toMatch(/^Eggs, chicken, whole/)
    expect(match(all, 'milk')[0].name).toMatch(/skimmed|whole/)
  })
})

describe('foods you count', () => {
  it('knows what one weighs, for real basics only', async () => {
    const all = await loadBasics()
    const ids = new Set(all.map((f) => f.id))
    for (const [id, [name, grams]] of Object.entries(PIECES)) {
      expect(ids.has(`basics:${id}`), `${id} ${name}`).toBe(true)
      expect(grams, name).toBeGreaterThan(2)
      expect(grams, name).toBeLessThan(300)
    }
    const egg = all.find((f) => /whole, poached/.test(f.name))!
    expect(egg).toMatchObject({ piece: 'egg', serving: 50 })
    expect(scale(egg.per100, egg.serving!).kcal).toBeCloseTo(74.5)
    expect(all.find((f) => /^Chicken, breast/.test(f.name))!.piece).toBeUndefined()
    // Saved before this existed.
    const { piece: _p, serving: _s, ...old } = egg
    expect(withPieces([{ ...old, lastAmount: 100 }, oats], all)).toEqual([{ ...egg, lastAmount: 100 }, oats])
  })
  it('says how many, unless it was weighed', () => {
    const egg = { unit: 'g' as const, piece: 'egg', serving: 50 }
    expect([50, 100, 25, 125, 130].map((n) => amountText(egg, n))).toEqual(['1 egg', '2 eggs', '0.5 egg', '2.5 eggs', '130 g'])
    expect(amountText({ ...egg, piece: 'strawberry', serving: 12 }, 150)).toBe('150 g')
    expect(pieces({ piece: 'biscuit', serving: 14.7 }, 3 * 14.7)).toBe(3)
    expect(pieces({ serving: 50 }, 100)).toBeNull()
    expect(['tomato', 'peach', 'strawberry', 'egg white'].map((p) => plural(p, 2))).toEqual(['tomatoes', 'peaches', 'strawberries', 'egg whites'])
  })
})

describe('storage', () => {
  it('keeps history when a food is corrected, and prefers the correction', async () => {
    await db.saveEntry(entry())
    const mine: Food = { ...oats, id: 'mine:1', source: 'mine', per100: { ...oats.per100, kcal: 380 } }
    await db.saveMyFood(mine, oats.id)
    expect((await db.entriesFor('2026-12-27'))[0].food.per100.kcal).toBe(370)
    expect((await db.foodByBarcode(oats.barcode!))?.id).toBe('mine:1')
    expect(await db.savedFoods()).toHaveLength(1)
  })
  it('round-trips a backup and refuses bad files', async () => {
    const all = await db.readEverything()
    expect(fromBackup(toBackup(all)).entries).toEqual(all.entries)
    expect(() => fromBackup('nope')).toThrow('not a backup')
    expect(() => fromBackup('{"a":1}')).toThrow('not a backup')
    const eatenOut = { ...all, entries: [entry({ food: { ...oats, source: 'mine', whole: true, unknown: ['fat'] } })] }
    expect(fromBackup(toBackup(eatenOut)).entries).toEqual(eatenOut.entries)
    expect(() => fromBackup(toBackup({ ...eatenOut, entries: [entry({ food: { ...oats, unknown: ['x'] as never } })] }))).toThrow('damaged')
    const made = { ...all, foods: [mealFrom('mine:1', 'Shake', [{ food: oats, amount: 40 }])] }
    expect(fromBackup(toBackup(made)).foods).toEqual(made.foods)
    expect(() => fromBackup(toBackup({ ...made, foods: [{ ...made.foods[0], parts: [{ amount: 1 }] as never }] }))).toThrow('damaged')
    const bad = JSON.parse(toBackup(all))
    bad.entries.push({ id: 'z' })
    expect(() => fromBackup(JSON.stringify(bad))).toThrow('damaged')
  })
  it('merges without removing anything', async () => {
    await db.mergeEverything({ entries: [entry({ id: 'e2', at: 2 })], foods: [], targets: undefined })
    expect((await db.entriesFor('2026-12-27')).map((e) => e.id)).toEqual(['e1', 'e2'])
  })
})

describe('match', () => {
  it('needs every word and puts plain names first', () => {
    const foods = ['Bread, banana', 'Bananas, raw', 'Milkshake, banana flavour', 'Apples, raw'].map((name) => ({ name }))
    expect(match(foods, 'banan')[0].name).toBe('Bananas, raw')
    expect(match(foods, 'raw app').map((f) => f.name)).toEqual(['Apples, raw'])
    expect(match(foods, '  ')).toEqual([])
  })
  it('ignores apostrophes and plurals', () => {
    const foods = [{ name: 'Granola', brand: "Sainsbury's" }, { name: 'Avocado, average' }]
    expect(match(foods, 'sainsburys granola')).toHaveLength(1)
    expect(match(foods, 'sainsbury’s')).toHaveLength(1)
    expect(match(foods, 'avocados')).toHaveLength(1)
  })
})
