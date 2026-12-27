import { useEffect, useState } from 'preact/hooks'
import type { Estimate } from '../lib/estimate'
import type { Entry, Food, FoodDraft, Meal, Part, SavedFood } from '../lib/types'

export type Screen =
  | { s: 'today' }
  | { s: 'add'; meal: Meal; memo?: { text: string; found: { text: string; foods: FoodDraft[] } | null } }
  | { s: 'scan'; meal: Meal; code?: string }
  | { s: 'photo'; meal: Meal }
  | { s: 'food'; meal: Meal; food: Food | SavedFood; entry?: Entry; part?: number }
  | { s: 'form'; meal: Meal; draft: FoodDraft; note?: string; entry?: Entry; part?: number }
  | { s: 'quick'; meal: Meal; name?: string; estimate?: Estimate; food?: Food; entry?: Entry }
  | { s: 'builder'; meal: Meal; name: string; parts: Part[]; food?: Food; entry?: Entry }
  | { s: 'settings' }
  | { s: 'calculator' }
  | { s: 'week' }
  | { s: 'meals' }
  | { s: 'weight' }
  | { s: 'lifts' }
  | { s: 'lift'; name: string }

// The phone's own back button and swipe work because each screen is a history step.
let stack: Screen[] = [{ s: 'today' }]
let at = 0
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

addEventListener('popstate', (e) => {
  const wanted = (e.state as { at?: number } | null)?.at ?? 0
  // A step from before a reload, or one already finished with: go to the start instead.
  if (wanted >= stack.length) return history.go(-wanted)
  at = wanted
  // Back on a tab means done, so "forward" can't reopen a deleted entry.
  if (at === 0) stack = stack.slice(0, 1)
  changed()
})

const leftover = (history.state as { at?: number } | null)?.at ?? 0
if (leftover > 0) history.go(-leftover)
else history.replaceState({ at: 0 }, '')

export function go(screen: Screen) {
  stack = [...stack.slice(0, at + 1), screen]
  at++
  history.pushState({ at }, '')
  changed()
}

/** Switches section. Only offered on the section screens themselves, so nothing is above them. */
export function tab(screen: Extract<Screen, { s: 'today' | 'weight' | 'lifts' }>) {
  stack = [screen]
  at = 0
  scrollTo(0, 0)
  changed()
}

export function swap(screen: Screen) {
  stack[at] = screen
  changed()
}

/** After correcting a food: puts the new version on the food screen underneath, if there is one. */
export function finishForm(screen: Screen) {
  if (stack[at - 1]?.s !== 'food') return swap(screen)
  stack[at - 1] = screen
  history.back()
}

const builderAt = () => stack.slice(0, at).map((x) => x.s).lastIndexOf('builder')

/** The meal being created underneath this screen. If there is one, foods picked here go into it, not the log. */
export function builder(): Extract<Screen, { s: 'builder' }> | undefined {
  return stack[builderAt()] as Extract<Screen, { s: 'builder' }> | undefined
}

export function toBuilder() {
  history.go(builderAt() - at)
}

export const back = () => history.back()

export function home() {
  if (at > 0) history.go(-at)
}

export function useScreen(): { screen: Screen; key: string } {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  const screen = stack[at]
  return { screen, key: `${at}-${screen.s}` }
}
