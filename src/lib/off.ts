import { isComplete, KJ_PER_KCAL, round1 } from './nutrition'
import type { FoodDraft, Unit } from './types'

const FIELDS =
  'code,product_name,product_name_en,generic_name,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,product_quantity_unit,nutriments'
const TIMEOUT_MS = 12_000

export type OffProduct = Record<string, unknown>
export type OffErrorKind = 'offline' | 'busy' | 'failed'

export class OffError extends Error {
  constructor(readonly kind: OffErrorKind) {
    super(kind)
  }
}

async function getJson(url: string): Promise<{ status: number; body: any }> {
  let res: Response
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit' })
  } catch {
    throw new OffError(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'failed')
  }
  if (res.status === 429 || res.status === 503) throw new OffError('busy')
  if (!res.ok && res.status !== 404) throw new OffError('failed')
  try {
    return { status: res.status, body: await res.json() }
  } catch {
    if (res.status === 404) return { status: 404, body: null }
    throw new OffError('failed')
  }
}

/** Null when Open Food Facts doesn't have the barcode. */
export async function lookup(barcode: string): Promise<FoodDraft | null> {
  const { body } = await getJson(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}&lc=en&app_name=macro-tracker`,
  )
  if (!body?.product || body.status === 0) return null
  return toDraft({ ...body.product, code: barcode })
}

/**
 * The service looks for every word in the product name, so "myprotein impact whey" misses
 * products called "Impact Whey" by Myprotein. This also tries the first or last words as the brand,
 * and treats the last word as possibly half typed.
 */
export function searchQuery(text: string): string {
  // Keep words only, so punctuation can't be read as query syntax.
  const words = text.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}%.\s]/gu, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 8)
  if (!words.length) return ''
  const options = [`(${words.join(' ')})`]
  const half = words[words.length - 1].length >= 3
  if (half) options.push(`(${words.join(' ')}*)`)
  const byBrand = (brand: string[], rest: string[]) => {
    const names = new Set([brand.join('-'), brand.join('')])
    const last = brand[brand.length - 1]
    // Sainsbury's is stored as sainsbury-s.
    if (last.length > 3 && last.endsWith('s')) names.add([...brand.slice(0, -1), last.slice(0, -1), 's'].join('-'))
    const tags = [...names].map((n) => `"xx:${n}"`).join(' OR ')
    if (!rest.length) options.push(`(brands:(${tags}))`)
    else if (rest[rest.length - 1] !== words[words.length - 1] || !half) options.push(`(brands:(${tags}) AND (${rest.join(' ')}))`)
    else options.push(`(brands:(${tags}) AND ((${rest.join(' ')}) OR (${rest.join(' ')}*)))`)
  }
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    byBrand(words.slice(0, n), words.slice(n))
    if (n < words.length) byBrand(words.slice(-n), words.slice(0, -n))
  }
  if (half) for (const n of new Set([words.join('-'), words.join('')])) options.push(`(brands:xx\\:${n}*)`)
  return `(${options.join(' OR ')})`
}

const ENOUGH = 3

export async function search(text: string): Promise<FoodDraft[]> {
  const query = searchQuery(text)
  if (!query) return []
  const run = async (q: string) => {
    const params = new URLSearchParams({ q, langs: 'en', page_size: '50', fields: FIELDS })
    const { body } = await getJson(`https://search.openfoodfacts.org/search?${params}`)
    if (!Array.isArray(body?.hits)) throw new OffError('failed')
    return (body.hits as OffProduct[]).map(toDraft).filter((f): f is FoodDraft => f !== null && f.name !== '')
  }
  const found = await run(`${query} AND countries:"en:united-kingdom"`)
  // Few UK matches: add the rest of the world, but keep the UK ones if that fails.
  if (found.length < ENOUGH) found.push(...(await run(query).catch((e) => { if (found.length) return []; throw e })))

  const seen = new Set<string>()
  const foods = found.filter((f) => {
    const same = JSON.stringify([f.name.toLowerCase(), f.brand?.toLowerCase(), f.per100])
    if (seen.has(f.id) || seen.has(same)) return false
    seen.add(f.id).add(same)
    return true
  })
  // Many hits have no nutrition values; put the usable ones first.
  return [...foods.filter(isComplete), ...foods.filter((f) => !isComplete(f))]
}

function str(v: unknown): string {
  if (Array.isArray(v)) return str(v[0])
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return str(o.en ?? o.main ?? Object.values(o)[0])
  }
  return typeof v === 'string' ? v.trim() : ''
}

function num(v: unknown): number | null {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Search results give brands as tags such as `xx:heinz`. */
function brandOf(v: unknown): string | undefined {
  const first = str(v).split(',')[0].trim()
  const tag = /^[a-z]{2}:(.+)$/.exec(first)
  if (!tag) return first || undefined
  const words = tag[1].replace(/-s(?=-|$)/g, "'s").replace(/-/g, ' ')
  return words === words.toLowerCase() ? words.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : words
}

function unitOf(p: OffProduct): Unit {
  for (const f of ['serving_quantity_unit', 'product_quantity_unit']) {
    const u = str(p[f]).toLowerCase()
    if (u === 'ml') return 'ml'
    if (u === 'g') return 'g'
  }
  return /\d\s*(ml|cl|l|litres?)\b/i.test(`${str(p.quantity)} ${str(p.serving_size)}`) ? 'ml' : 'g'
}

export function toDraft(p: OffProduct): FoodDraft | null {
  const code = String(p.code ?? '')
  if (!code) return null
  const n = (p.nutriments ?? {}) as Record<string, unknown>
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']) // plain `energy` is always kJ
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / KJ_PER_KCAL)
  const serving = num(p.serving_quantity)
  const r = (v: number | null) => (v === null ? null : round1(v))
  return {
    id: `off:${code}`,
    barcode: code,
    name: str(p.product_name_en) || str(p.product_name) || str(p.generic_name),
    brand: brandOf(p.brands),
    pack: str(p.quantity) || undefined,
    unit: unitOf(p),
    serving: serving && serving > 0 ? round1(serving) : undefined,
    source: 'off',
    per100: {
      kcal: r(kcal),
      protein: r(num(n['proteins_100g'])),
      carbs: r(num(n['carbohydrates_100g'])),
      fat: r(num(n['fat_100g'])),
    },
  }
}
