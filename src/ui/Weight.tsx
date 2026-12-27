import { useEffect, useRef, useState } from 'preact/hooks'
import { kgToStone, LIMITS, stoneToKg, type Profile } from '../lib/allowance'
import { dayLabel, isDayKey, shiftDay } from '../lib/dates'
import { deleteWeight, getProfile, getUnits, saveWeight, setUnits, weights, type Units } from '../lib/db'
import { parseNumber, round1 } from '../lib/nutrition'
import { changeSince, type Weight } from '../lib/progress'
import { Choice, DateField, Icon, NumberField, toast } from './bits'
import { LineChart } from './LineChart'
import { go } from './nav'

const LB = 0.45359237
const stone = (kg: number) => {
  const [st, lb] = kgToStone(kg)
  return `${st} st ${lb} lb`
}
const RANGES = { 30: '1 month', 90: '3 months', 0: 'All' } as const
type Range = keyof typeof RANGES

export function WeightScreen({ today }: { today: string }) {
  const [list, setList] = useState<Weight[] | null>(null)
  const [profile, setProfile] = useState<Profile>()
  const [units, pickUnits] = useState<Units>('metric')
  const [day, setDay] = useState(today)
  const [big, setBig] = useState('')
  const [small, setSmall] = useState('')
  const [range, setRange] = useState<Range>(90)
  const [error, setError] = useState('')
  const saving = useRef(false)

  const load = () => weights().then(setList, () => setError("Your weights couldn't be opened. Close the app fully and open it again."))
  useEffect(() => {
    void load()
    void getProfile().then(setProfile, () => {})
    void getUnits().then(pickUnits, () => {})
  }, [])

  const metric = units === 'metric'
  const show = (kg: number) => (metric ? `${round1(kg)} kg` : stone(kg))
  const showChange = (kg: number) => (metric ? `${round1(Math.abs(kg))} kg` : `${round1(Math.abs(kg) / LB)} lb`)

  const swap = (to: Units) => {
    pickUnits(to)
    setBig('')
    setSmall('')
    setError('')
    void setUnits(to).catch(() => {})
  }

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    const a = parseNumber(big)
    const b = small.trim() ? parseNumber(small) : 0
    const kg = a === null || b === null ? null : metric ? a : stoneToKg(a, b)
    if (kg === null) return setError('Enter your weight.')
    if (kg < LIMITS.kg[0] || kg > LIMITS.kg[1]) return setError(`That comes to ${round1(kg)} kg. Check the number.`)
    if (!isDayKey(day) || day > today) return setError('Pick today or an earlier day.')
    saving.current = true
    try {
      const before = list?.find((w) => w.day === day)
      await saveWeight({ day, kg: Math.round(kg * 100) / 100 })
      toast(before ? `${dayLabel(day, today)} updated` : 'Weight saved')
      setBig('')
      setSmall('')
      setDay(today)
      setError('')
      ;(document.activeElement as HTMLElement | null)?.blur()
      await load()
    } catch {
      setError("That didn't save. Your phone may be out of space.")
    }
    saving.current = false
  }

  const remove = async (w: Weight) => {
    try {
      await deleteWeight(w.day)
      await load()
      toast('Weight deleted', () => void saveWeight(w).then(load))
    } catch {
      setError("That didn't delete. Try again.")
    }
  }

  const all = list ?? []
  const last = all[all.length - 1]
  const inRange = range === 0 ? all : all.filter((w) => w.day > shiftDay(today, -range))
  const change = changeSince(all, 30)
  const stale = profile && last && Math.abs(last.kg - profile.kg) >= 2

  return (
    <main class="root">
      <header class="bar"><h1>Weight</h1></header>

      <section class="sticker" aria-label="Latest weight">
        {last ? (
          <>
            {metric
              ? <p class="left"><strong>{round1(last.kg)}</strong> <span>kg</span></p>
              : <p class="left"><strong>{kgToStone(last.kg)[0]}</strong> <span>st</span> <strong>{kgToStone(last.kg)[1]}</strong> <span>lb</span></p>}
            <p class="of">
              {dayLabel(last.day, today)}
              {change && (Math.abs(change.kg) < 0.05 ? `. Same as ${dayLabel(change.from, today)}` : `. ${change.kg < 0 ? 'Down' : 'Up'} ${showChange(change.kg)} since ${dayLabel(change.from, today)}`)}
            </p>
          </>
        ) : (
          <p class="first">{list ? 'Add your first weigh-in below.' : ''}</p>
        )}
      </section>

      <form onSubmit={save} noValidate>
        {metric ? (
          <div class="grid">
            <NumberField id="w-kg" label="Weight" unit="kg" value={big} onInput={(v) => { setBig(v); setError('') }} />
            <DateField id="w-day" label="Day" value={day} max={today} onInput={(v) => { setDay(v); setError('') }} />
          </div>
        ) : (
          <>
            <div class="grid">
              <NumberField id="w-st" label="Stone" unit="st" value={big} onInput={(v) => { setBig(v); setError('') }} />
              <NumberField id="w-lb" label="Pounds" unit="lb" value={small} onInput={(v) => { setSmall(v); setError('') }} />
            </div>
            <DateField id="w-day" label="Day" value={day} max={today} onInput={(v) => { setDay(v); setError('') }} />
          </>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <button class="primary wide" type="submit">Save weight</button>
      </form>

      {stale && (
        <p class="notice">Your food targets were worked out at {show(profile.kg)}. <button class="link" onClick={() => go({ s: 'calculator' })}>Work them out again</button></p>
      )}

      {all.length > 1 && (
        <section class="block" aria-label="Weight over time">
          <Choice label="Show" options={['30', '90', '0'] as const} value={String(range) as '30'} name={(r) => RANGES[Number(r) as Range]} onPick={(r) => setRange(Number(r) as Range)} />
          {inRange.length > 1
            ? <LineChart key={`${range}${units}`} label="Weight over time" points={inRange.map((w) => ({ day: w.day, value: metric ? w.kg : w.kg / LB }))}
                format={(v) => show(metric ? v : v * LB)} axis={(v) => (metric ? String(v) : `${Math.floor(v / 14)}st ${round1(v % 14)}`)} />
            : <p class="empty">Two weigh-ins in this time will draw a line.</p>}
        </section>
      )}

      {all.length > 0 && (
        <section class="results" aria-label="All weigh-ins">
          <header><h2>Weigh-ins</h2></header>
          <ul class="rows log">
            {[...all].reverse().map((w) => (
              <li key={w.day}>
                <span class="name">{dayLabel(w.day, today)}</span>
                <span class="value">{show(w.kg)}</span>
                <button class="round" aria-label={`Delete ${dayLabel(w.day, today)}, ${show(w.kg)}`} onClick={() => void remove(w)}><Icon name="bin" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section class="block">
        <Choice label="Units" options={['metric', 'imperial'] as const} value={units} name={(u) => (u === 'metric' ? 'Kilograms' : 'Stone and pounds')} onPick={swap} />
      </section>
    </main>
  )
}
