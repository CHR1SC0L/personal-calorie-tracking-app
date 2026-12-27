import { shiftDay } from './dates'

/** One weigh-in a day. */
export interface Weight {
  day: string
  kg: number
}

export interface Lift {
  id: string
  name: string
  day: string
  /** Added weight. 0 means bodyweight only. */
  kg: number
  reps: number
  /** How many sets of those reps. Missing means one. */
  sets?: number
  at: number
}

export interface Exercise {
  name: string
  best: Lift
  lifts: Lift[]
}

const inOrder = (a: Lift, b: Lift) => a.day.localeCompare(b.day) || a.at - b.at
/** Heavier wins, then more reps, then more sets. */
export const beats = (a: Lift, b: Lift) => (a.kg - b.kg || a.reps - b.reps || (a.sets ?? 1) - (b.sets ?? 1)) > 0

/** Plates for each side of a 20 kg bar, heaviest first. `left` is what plates can't make up. */
export function perSide(kg: number): { plates: number[]; left: number } {
  let left = Math.max(0, (kg - 20) / 2)
  const plates: number[] = []
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) {
    while (left >= p - 1e-9) {
      plates.push(p)
      left -= p
    }
  }
  return { plates, left: Math.round(left * 100) / 100 }
}

export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/** The one nothing else beats. */
export function best(lifts: Lift[]): Lift | undefined {
  return [...lifts].sort(inOrder).reduce<Lift | undefined>((top, l) => (!top || beats(l, top) ? l : top), undefined)
}

/** Newest first. `record` is true when the set beat everything before it. */
export function history(lifts: Lift[]): (Lift & { record: boolean })[] {
  let top: Lift | undefined
  return [...lifts]
    .sort(inOrder)
    .map((l) => {
      const record = !top || beats(l, top)
      if (record) top = l
      return { ...l, record }
    })
    .reverse()
}

export function exercises(lifts: Lift[]): Exercise[] {
  const groups = new Map<string, Lift[]>()
  for (const l of [...lifts].sort(inOrder)) {
    const key = nameKey(l.name)
    groups.set(key, [...(groups.get(key) ?? []), l])
  }
  return [...groups.values()]
    .map((g) => ({ name: g[0].name, best: best(g)!, lifts: g }))
    .sort((a, b) => inOrder(b.lifts[b.lifts.length - 1], a.lifts[a.lifts.length - 1]))
}

/** Change up to the latest weigh-in. Expects weights oldest first. */
export function changeSince(weights: Weight[], days: number): { from: string; kg: number } | undefined {
  const last = weights[weights.length - 1]
  if (weights.length < 2) return undefined
  const cutoff = shiftDay(last.day, -days)
  const from = weights.filter((w) => w.day <= cutoff).pop() ?? weights[0]
  return { from: from.day, kg: last.kg - from.kg }
}

/** Two to five round numbers for a chart's axis. */
export function ticks(min: number, max: number): number[] {
  const at = (step: number) => {
    const out: number[] = []
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 10) / 10)
    return out
  }
  const out = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].map(at).find((t) => t.length <= 5) ?? []
  return out.length ? out : [Math.round(min * 10) / 10]
}
