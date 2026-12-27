import { useEffect, useRef, useState } from 'preact/hooks'
import { dayLabel, isDayKey } from '../lib/dates'
import { deleteLift, lifts, saveLift } from '../lib/db'
import { parseNumber } from '../lib/nutrition'
import { beats, exercises, history, nameKey, type Exercise, type Lift } from '../lib/progress'
import { DateField, Icon, NumberField, Page, toast } from './bits'
import { PlatesFor } from './Barbell'
import { LineChart } from './LineChart'
import { useLook } from './look'
import { go, type Screen } from './nav'

const COMMON = ['Bench press', 'Dumbbell press', 'Squat', 'Deadlift', 'Overhead press', 'Barbell row', 'Pull-up']
const num = (n: number) => String(Math.round(n * 100) / 100)
const reps = (n: number) => `${n} ${n === 1 ? 'rep' : 'reps'}`
type Work = Pick<Lift, 'kg' | 'reps' | 'sets'>
const work = (l: Work) => ((l.sets ?? 1) > 1 ? `${l.sets} sets of ${l.reps}` : reps(l.reps))
const liftText = (l: Work) => `${l.kg ? `${num(l.kg)} kg` : 'Bodyweight'} for ${work(l)}`
const short = (l: Work) => {
  const many = (l.sets ?? 1) > 1 ? `${l.sets} × ${l.reps}` : ''
  return l.kg ? (many ? `${num(l.kg)} kg, ${many}` : `${num(l.kg)} kg × ${l.reps}`) : many || reps(l.reps)
}

function useLifts() {
  const [list, setList] = useState<Lift[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => lifts().then(setList, () => setFailed(true))
  useEffect(() => void load(), [])
  return { list, failed, load }
}

/** Saves one lift. With `name` it's for that exercise; without, it asks which. */
function LiftForm({ name, known, today, onSaved }: { name?: string; known: Exercise[]; today: string; onSaved: () => Promise<void> }) {
  const [who, setWho] = useState('')
  const [kg, setKg] = useState('')
  const [sets, setSets] = useState('')
  const [count, setCount] = useState('')
  const [day, setDay] = useState(today)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const clear = <T,>(set: (v: T) => void) => (v: T) => { set(v); setError('') }

  const taken = new Set(known.map((e) => nameKey(e.name)))
  const ideas = [...known.map((e) => e.name), ...COMMON.filter((c) => !taken.has(nameKey(c)))].filter((i) => nameKey(i) !== nameKey(who) && nameKey(i).includes(nameKey(who))).slice(0, 7)

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    const typed = (name ?? who).trim().replace(/\s+/g, ' ')
    const weight = kg.trim() ? parseNumber(kg) : 0
    const n = parseNumber(count)
    const m = sets.trim() ? parseNumber(sets) : 1
    if (!typed) return setError('Name the exercise.')
    if (weight === null || weight > 1000) return setError('Check the weight. Leave it empty for bodyweight.')
    if (m === null || m < 1 || m > 100 || !Number.isInteger(m)) return setError('Enter how many sets, as a whole number.')
    if (n === null || n < 1 || n > 1000 || !Number.isInteger(n)) return setError('Enter how many reps, as a whole number.')
    if (!isDayKey(day) || day > today) return setError('Pick today or an earlier day.')
    saving.current = true
    try {
      const existing = known.find((x) => nameKey(x.name) === nameKey(typed))
      const lift: Lift = { id: crypto.randomUUID(), name: existing?.name ?? typed, day, kg: Math.round(weight * 100) / 100, reps: n, ...(m > 1 ? { sets: m } : {}), at: Date.now() }
      await saveLift(lift)
      const record = history([...(existing?.lifts ?? []), lift]).find((l) => l.id === lift.id)!.record
      const top = !existing || beats(lift, existing.best)
      toast(!existing ? `${lift.name} added` : record && top ? `New PR: ${liftText(lift)}` : `Saved. Your PR is still ${liftText(existing.best)}`)
      setWho('')
      setKg('')
      setSets('')
      setCount('')
      setDay(today)
      ;(document.activeElement as HTMLElement | null)?.blur()
      await onSaved()
    } catch {
      setError("That didn't save. Your phone may be out of space.")
    }
    saving.current = false
  }

  return (
    <form onSubmit={save} noValidate>
      {!name && (
        <div class="field">
          <label for="l-name">Exercise</label>
          <input id="l-name" value={who} autocomplete="off" autocapitalize="sentences" onInput={(e) => clear(setWho)(e.currentTarget.value)} />
          {ideas.length > 0 && <div class="chips">{ideas.map((i) => <button type="button" key={i} onClick={() => clear(setWho)(i)}>{i}</button>)}</div>}
        </div>
      )}
      <div class="grid three">
        <NumberField id="l-kg" label="Weight" unit="kg" value={kg} onInput={clear(setKg)} />
        <NumberField id="l-sets" label="Sets" placeholder="1" value={sets} onInput={clear(setSets)} />
        <NumberField id="l-reps" label="Reps" value={count} onInput={clear(setCount)} />
      </div>
      <p class="hint">For dumbbells, use the weight of one.</p>
      <DateField id="l-day" label="Day" value={day} max={today} onInput={clear(setDay)} />
      {error && <p class="error" role="alert">{error}</p>}
      <button class="primary wide" type="submit">Save lift</button>
    </form>
  )
}

const FAILED = "Your lifts couldn't be opened. Close the app fully and open it again."

export function LiftsScreen({ today }: { today: string }) {
  const { list, failed, load } = useLifts()
  const all = exercises(list ?? [])
  return (
    <main class="root">
      <header class="bar"><h1>PRs</h1></header>
      {failed && <p class="notice">{FAILED}</p>}
      {all.length > 0 ? (
        <ul class="rows prs">
          {all.map((e) => (
            <li key={e.name}>
              <button onClick={() => go({ s: 'lift', name: e.name })}>
                <span class="name">{e.name}</span>
                <span class="value">{e.best.kg ? `${num(e.best.kg)} kg` : reps(e.best.reps)}</span>
                <span class="sub">{e.best.kg ? work(e.best) : (e.best.sets ?? 1) > 1 ? `Bodyweight, ${e.best.sets} sets` : 'Bodyweight'}, {dayLabel(e.best.day, today)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        list && <p class="empty">Save your best lifts here. The heaviest is your PR. At the same weight, more reps beats it, then more sets.</p>
      )}
      <section class={all.length ? 'block' : ''}>
        <h2>Add a lift</h2>
        {list && <LiftForm known={all} today={today} onSaved={load} />}
      </section>
    </main>
  )
}

export function LiftScreen({ screen, today }: { screen: Extract<Screen, { s: 'lift' }>; today: string }) {
  const { list, failed, load } = useLifts()
  const all = exercises(list ?? [])
  const barbell = useLook() === 'barbell'
  const mine = all.find((e) => nameKey(e.name) === nameKey(screen.name))

  const remove = async (l: Lift) => {
    try {
      await deleteLift(l.id)
      await load()
      toast('Lift deleted', () => void saveLift(l).then(load))
    } catch {
      toast("That didn't delete. Try again.")
    }
  }

  // The heaviest lift of each day.
  const days = new Map<string, number>()
  for (const l of mine?.lifts ?? []) days.set(l.day, Math.max(days.get(l.day) ?? 0, l.kg))
  const points = [...days].map(([day, value]) => ({ day, value }))

  return (
    <Page title={screen.name}>
      {failed && <p class="notice">{FAILED}</p>}
      {mine && (
        <section class="sticker" aria-label="Personal record">
          {barbell && <PlatesFor key={mine.best.kg} name={mine.name} kg={mine.best.kg} />}
          <p class="left"><strong>{num(mine.best.kg || mine.best.reps)}</strong> <span>{mine.best.kg ? `kg for ${work(mine.best)}` : `reps${(mine.best.sets ?? 1) > 1 ? ` for ${mine.best.sets} sets` : ''}, bodyweight`}</span></p>
          <p class="of">PR set {dayLabel(mine.best.day, today) === 'Today' ? 'today' : dayLabel(mine.best.day, today) === 'Yesterday' ? 'yesterday' : `on ${dayLabel(mine.best.day, today)}`}</p>
        </section>
      )}
      {list && <LiftForm name={screen.name} known={all} today={today} onSaved={load} />}
      {points.length > 1 && points.some((p) => p.value > 0) && (
        <section class="block" aria-label="Heaviest each day">
          <h2>Heaviest each day</h2>
          <LineChart label={`${screen.name}, heaviest each day`} points={points} format={(v) => `${num(v)} kg`} axis={(v) => String(v)} />
        </section>
      )}
      {mine && (
        <section class="results" aria-label="History">
          <header><h2>History</h2></header>
          <ul class="rows log">
            {history(mine.lifts).map((l) => (
              <li key={l.id}>
                <span class="name">{dayLabel(l.day, today)}{l.record && <b class="badge">PR</b>}</span>
                <span class="value">{short(l)}</span>
                <button class="round" aria-label={`Delete ${liftText(l)}, ${dayLabel(l.day, today)}`} onClick={() => void remove(l)}><Icon name="bin" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  )
}
