import { shiftDay } from './dates'
import { scale, total } from './nutrition'
import type { Entry, Meal, Nutrients } from './types'

export interface Week {
  /** Oldest first. `eaten` is null when nothing was logged. */
  days: { day: string; eaten: Nutrients | null }[]
  logged: number
  /** Per logged day. An empty day is more likely forgotten than fasted. */
  average: Nutrients
}

/** The seven days up to and including `end`. */
export function week(entries: Entry[], end: string): Week {
  const days = [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const day = shiftDay(end, -back)
    const mine = entries.filter((e) => e.day === day)
    return { day, eaten: mine.length ? total(mine) : null }
  })
  const first = days[0].day
  const logged = days.filter((d) => d.eaten).length
  const sum = total(entries.filter((e) => e.day >= first && e.day <= end))
  return { days, logged, average: logged ? scale(sum, 100 / logged) : sum }
}

export interface PastMeal {
  day: string
  entries: Entry[]
}

/** The latest different versions of a meal, newest first. */
export function pastMeals(entries: Entry[], meal: Meal, limit = 3): PastMeal[] {
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) if (e.meal === meal) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e])
  const seen = new Set<string>()
  const out: PastMeal[] = []
  for (const day of [...byDay.keys()].sort().reverse()) {
    const list = byDay.get(day)!.sort((a, b) => a.at - b.at)
    const same = list.map((e) => `${e.food.id}:${e.amount}`).sort().join('|')
    if (seen.has(same)) continue
    seen.add(same)
    out.push({ day, entries: list })
    if (out.length === limit) break
  }
  return out
}
