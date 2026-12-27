export interface RawImage { data: Uint8ClampedArray; width: number; height: number }
export interface Found { id: string; prob: number }
export interface Sized extends Found { grams: number }
export interface Seen {
  top: Found[]
  isFood: boolean
  plate: Found[] | null
  dish: Found | null
  beside: Found[]
  /** Calories, protein, carbohydrate and fat the whole photo looks like. */
  seen: number[] | null
}
export interface ScanFood { name: string; per100g: { kcal: number; protein: number; carbs: number; fat: number }; prior: { servingG?: number } }
type ById = (id: string) => ScanFood | null

export class ZeroShotFoodClassifier {
  static load(ort: unknown, model: Uint8Array, embeddings: { labels: string[]; matrix: Float32Array; dim: number; logitScale?: number }, opts?: { probe?: unknown }): Promise<ZeroShotFoodClassifier>
}
export class DishHead { constructor(meta: unknown, buffer: ArrayBuffer) }
export class PlateHead { constructor(meta: unknown, buffer: ArrayBuffer) }
export class CloseHead { constructor(meta: unknown, buffer: ArrayBuffer) }
export class FoodRecognizer {
  constructor(zeroShot: ZeroShotFoodClassifier, vocab: { id: string; name: string; nonFood?: boolean }[], dishes: DishHead, plate: PlateHead, close: CloseHead)
  recognize(img: RawImage, opts?: { whole?: boolean }): Promise<Seen>
  lookAround(img: RawImage, dish: string): Promise<Found[]>
}
export function unpackModel(bytes: Uint8Array): Promise<Uint8Array>
export const PLATE_HOLD: number
export const DISH_HOLD: number
export function foodsIn(result: Seen, foodById: ById): Sized[]
export function isDish(items: Found[]): boolean
export function mainFirst<T extends Found>(top: T[]): T[]
export function newBeside<T extends Found>(items: Found[], found: T[], foodById: ById): T[]
export function withAmounts(items: Found[], seen: number[] | null, foodById: ById, opts?: { hold?: number }): Sized[]
export function toRawImage(source: Blob, opts?: { fitSide?: number }): Promise<RawImage>
