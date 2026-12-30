import { useEffect, useState } from 'preact/hooks'
import { dayLabel, shiftDay } from '../lib/dates'
import { entriesFor, getTargets } from '../lib/db'
import { amountText, REFERENCE_INTAKE, scale, total } from '../lib/nutrition'
import { MACROS, MEALS, type Entry, type Macro, type Meal, type Nutrients } from '../lib/types'
import { DayStrip, LoadedBar } from './Barbell'
import { Icon, kcal, LABEL, Macros } from './bits'
import { useLook } from './look'
import { go } from './nav'
import { scannerOn } from './Scanner'

/** Deterministic bar pattern, 95 units wide like a real EAN-13. */
const BARS = (() => {
  const bars: { x: number; w: number }[] = []
  const widths = [1, 1, 1, 2, 3, 1, 1, 2, 2, 1, 1, 3, 1, 1, 4, 1, 2, 1, 2, 2, 1, 3, 1, 1]
  let x = 0
  for (let i = 0; x < 95; i++) {
    const w = Math.min(widths[(i * 7) % widths.length], 95 - x)
    if (i % 2 === 0) bars.push({ x, w })
    x += w
  }
  return bars
})()

function Barcode({ part }: { part: number }) {
  const bars = BARS.map((b) => <rect key={b.x} x={b.x} y="0" width={b.w} height="10" />)
  return (
    <svg class="barcode" viewBox="0 0 95 10" preserveAspectRatio="none" aria-hidden="true">
      <clipPath id="eaten">
        <rect class="eaten" x="0" y="0" width="95" height="10" style={{ transform: `scaleX(${Math.min(part, 1)})` }} />
      </clipPath>
      <g opacity=".2">{bars}</g>
      <g clip-path="url(#eaten)">{bars}</g>
    </svg>
  )
}

export function mealNow(): Meal {
  const h = new Date().getHours()
  if (h >= 4 && h < 11) return 'Breakfast'
  if (h >= 11 && h < 15) return 'Lunch'
  if (h >= 17 && h < 21) return 'Dinner'
  return 'Snacks'
}

/** Calories, then "P 30g C 61g F 48g". A plus means some weren't entered, so there's more than that. */
function MealTotal({ list }: { list: Entry[] }) {
  const sum = total(list)
  const amount = (k: Macro) => {
    const g = `${Math.round(sum[k])}g`
    if (!list.some((e) => e.food.unknown?.includes(k))) return g
    return Math.round(sum[k]) ? `${g}+` : '?'
  }
  return (
    <span>
      {kcal(sum.kcal)} kcal
      <small>{MACROS.map((k) => <i key={k}>{LABEL[k][0]} {amount(k)}</i>)}</small>
    </span>
  )
}

export function Today({ day, today, onDay }: { day: string; today: string; onDay: (d: string) => void }) {
  const [data, setData] = useState<{ day: string; entries: Entry[]; targets?: Nutrients } | null>(null)
  const [failed, setFailed] = useState(false)
  const barbell = useLook() === 'barbell'

  useEffect(() => {
    let live = true
    const load = () =>
      Promise.all([entriesFor(day), getTargets()]).then(
        ([entries, targets]) => live && (setData({ day, entries, targets }), setFailed(false)),
        () => live && setFailed(true),
      )
    void load()
    addEventListener('entries-changed', load)
    return () => {
      live = false
      removeEventListener('entries-changed', load)
    }
  }, [day])

  const entries = data?.day === day ? data.entries : []
  const target = data?.targets ?? REFERENCE_INTAKE
  const eaten = total(entries)
  // Logged without some macros, so those totals are too low.
  const short = entries.filter((e) => e.food.unknown?.length)
  const left = Math.round(target.kcal) - Math.round(eaten.kcal)

  return (
    <main class="today">
      <header class="bar">
        {!barbell && <button class="round" aria-label="Previous day" onClick={() => onDay(shiftDay(day, -1))}><Icon name="back" /></button>}
        <h1 aria-live="polite">{dayLabel(day, today)}</h1>
        {!barbell && <button class="round" aria-label="Next day" onClick={() => onDay(shiftDay(day, 1))}><Icon name="next" /></button>}
        {day !== today && <button class="link" onClick={() => onDay(today)}>Go to today</button>}
        <button class="round end" aria-label="Settings" onClick={() => go({ s: 'settings' })}><Icon name="sliders" /></button>
      </header>
      {barbell && <DayStrip day={day} today={today} target={target.kcal} onDay={onDay} />}

      {failed && <p class="notice">Your log couldn't be opened. Close the app fully and open it again.</p>}

      <section class="sticker" aria-label="Calories">
        {barbell && <LoadedBar key={day} eaten={eaten} target={target.kcal} />}
        <p class="left"><strong>{kcal(Math.abs(left))}</strong> <span>kcal {left < 0 ? 'over' : 'left'}</span></p>
        {!barbell && <Barcode part={target.kcal ? eaten.kcal / target.kcal : 0} />}
        <p class="of">{kcal(eaten.kcal)} eaten of {kcal(target.kcal)}</p>
      </section>

      <Macros eaten={eaten} target={target} />

      {barbell && <button class="find" onClick={() => go({ s: 'add', meal: mealNow() })}><Icon name="search" />What did you eat?</button>}
      <button class="more" onClick={() => go({ s: 'week' })}>Last 7 days<Icon name="next" /></button>
      <button class="more" onClick={() => go({ s: 'meals' })}>Your meals<Icon name="next" /></button>

      {short.length > 0 && (
        <p class="notice">Some macros weren't entered for {short.length === 1 ? short[0].food.name : `${short.length} foods`}, so the real totals are higher.</p>
      )}

      {data && !data.targets && (
        <p class="notice">
          These targets are the standard adult amounts printed on UK packs. <button class="link" onClick={() => go({ s: 'calculator' })}>Work out yours</button>
        </p>
      )}

      <div class="meals">
      {MEALS.map((meal) => {
        const list = entries.filter((e) => e.meal === meal)
        return (
          <section class="meal" key={meal}>
            <header>
              <h2>{meal}</h2>
              {list.length > 0 && <MealTotal list={list} />}
              <button class="round" aria-label={`Add to ${meal}`} onClick={() => go({ s: 'add', meal })}><Icon name="plus" /></button>
            </header>
            {list.length > 0 && (
              <ul class="rows">
                {list.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => go({ s: 'food', meal: e.meal, food: e.food, entry: e })}>
                      <span class="name">{e.food.name}</span>
                      <span class="value">{kcal(scale(e.food.per100, e.amount).kcal)}</span>
                      <span class="sub">{amountText(e.food, e.amount)}{e.food.brand ? `, ${e.food.brand}` : ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
      </div>

      {!barbell && <nav class="dock">
        <button class="primary" onClick={() => go({ s: 'scan', meal: mealNow() })}><Icon name="scan" />Scan barcode</button>
        <button class="secondary" onClick={() => go({ s: 'add', meal: mealNow() })}><Icon name="search" />Search</button>
        {scannerOn() && <button class="secondary" aria-label="Scan a photo of your food" onClick={() => go({ s: 'photo', meal: mealNow() })}><Icon name="camera" /></button>}
      </nav>}
    </main>
  )
}
