import { useEffect, useState } from 'preact/hooks'
import { getMealDraft, savedFoods, type MealDraft } from '../lib/db'
import type { SavedFood } from '../lib/types'
import { Row } from './Add'
import { Page } from './bits'
import { go } from './nav'
import { mealNow } from './Today'

/** Meals made out of several foods: where they're created, changed and removed. */
export function MealsScreen() {
  const [meals, setMeals] = useState<SavedFood[]>()
  const [draft, setDraft] = useState<MealDraft>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    Promise.all([savedFoods(), getMealDraft()]).then(([foods, d]) => { setMeals(foods.filter((f) => f.parts)); setDraft(d) }, () => setFailed(true))
  }, [])

  return (
    <Page title="Your meals">
      {failed && <p class="notice" role="alert">Your meals couldn't be opened. Close the app fully and open it again.</p>}
      {meals && (
        <>
          {!meals.length && <p class="empty">Save foods you eat together, like protein powder and milk, and add them in one tap.</p>}
          <button class="secondary wide" onClick={() => go({ s: 'builder', meal: mealNow(), name: draft?.name ?? '', parts: draft?.parts ?? [] })}>
            {draft ? 'Finish creating your meal' : 'Create a meal'}
          </button>
          {meals.length > 0 && (
            <section class="results" aria-label="Your meals">
              <header><h2>Saved</h2><span>kcal each</span></header>
              <ul class="rows">{meals.map((f) => <Row key={f.id} food={f} basis={false} onPick={() => go({ s: 'food', meal: mealNow(), food: f })} />)}</ul>
            </section>
          )}
        </>
      )}
    </Page>
  )
}
