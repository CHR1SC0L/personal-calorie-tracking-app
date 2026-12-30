import { useEffect, useRef, useState } from 'preact/hooks'
import { ACTIVITIES, allowance, cmToFeet, feetToCm, GOALS, isProfile, kgToStone, LIMITS, SEXES, stoneToKg, type Profile } from '../lib/allowance'
import { getProfile, getUnits, savePlan, setUnits as rememberUnits, weights } from '../lib/db'
import { parseNumber, round1 } from '../lib/nutrition'
import { Choice, kcal, NumberField, NutrientTable, Page, toast } from './bits'
import { home } from './nav'

const SEX = { male: 'Male', female: 'Female' }
const GOAL = {
  lifter: { lose: 'Lose fat', maintain: 'Maintain', build: 'Build muscle' },
  everyday: { lose: 'Lose weight', maintain: 'Maintain', build: 'Gain weight' },
}
const LIFTER = {
  none: ['Hardly any exercise', 'Desk job, no training'],
  light: ['Gym 1 to 2 times a week', 'Mostly sitting otherwise'],
  regular: ['Gym 3 to 5 times a week', 'Or a job on your feet with some training'],
  heavy: ['Gym 6 or more times a week', 'Or a physical job plus training'],
} as const
const EVERYDAY = {
  none: ['Mostly sitting', 'Little or no exercise'],
  light: ['Lightly active', 'Walks, housework or gardening most days'],
  regular: ['Active', 'Proper exercise 3 to 5 times a week, or a job on your feet'],
  heavy: ['Very active', 'Hard exercise most days, or a physical job'],
} as const

type Box = 'age' | 'kg' | 'cm' | 'st' | 'lb' | 'ft' | 'in'
const EMPTY: Record<Box, string> = { age: '', kg: '', cm: '', st: '', lb: '', ft: '', in: '' }

/** Shows a weight and height in both sets of units. */
function sizes(kg: number | null, cm: number | null): Partial<Record<Box, string>> {
  const [st, lb] = kg === null ? ['', ''] : kgToStone(kg)
  const [ft, inches] = cm === null ? ['', ''] : cmToFeet(cm)
  return {
    kg: kg === null ? '' : String(round1(kg)), st: String(st), lb: String(lb),
    cm: cm === null ? '' : String(round1(cm)), ft: String(ft), in: String(inches),
  }
}

export function Calculator() {
  const [ready, setReady] = useState(false)
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric')
  const [box, setBox] = useState(EMPTY)
  // Exact sizes. The boxes show them rounded, so swapping units doesn't shift them.
  const [kg, setKg] = useState<number | null>(null)
  const [cm, setCm] = useState<number | null>(null)
  const [sex, setSex] = useState<Profile['sex'] | ''>('')
  const [activity, setActivity] = useState<Profile['activity'] | ''>('')
  const [lifts, setLifts] = useState<boolean | null>(null)
  const [goal, setGoal] = useState<Profile['goal']>('maintain')
  const [error, setError] = useState('')
  const saving = useRef(false)

  useEffect(() => {
    void Promise.all([getProfile(), weights(), getUnits()]).then(([p, logged, u]) => {
      // The latest weigh-in beats the weight typed here last time.
      const kgNow = logged[logged.length - 1]?.kg ?? p?.kg ?? null
      setUnits(u)
      setKg(kgNow)
      setBox({ ...EMPTY, ...sizes(kgNow, p?.cm ?? null), age: p ? String(p.age) : '' })
      if (p) {
        setCm(p.cm)
        setSex(p.sex)
        setActivity(p.activity)
        setGoal(p.goal)
        setLifts(p.lifts ?? p.activity !== 'none')
      }
    }, () => {}).then(() => setReady(true))
  }, [])
  if (!ready) return <Page title="Work out my targets">{null}</Page>

  const type = (b: Box) => (v: string) => {
    const next = { ...box, [b]: v }
    setBox(next)
    setError('')
    // The smaller unit can be left empty: 6 ft is 6 ft 0 in.
    const small = (s: string) => (s.trim() ? parseNumber(s) : 0)
    const pair = (big: string, little: string, to: (a: number, b: number) => number) => {
      const x = parseNumber(big)
      const y = small(little)
      return x === null || y === null ? null : to(x, y)
    }
    if (b === 'kg') setKg(parseNumber(v))
    if (b === 'cm') setCm(parseNumber(v))
    if (b === 'st' || b === 'lb') setKg(pair(next.st, next.lb, stoneToKg))
    if (b === 'ft' || b === 'in') setCm(pair(next.ft, next.in, feetToCm))
  }

  const swap = (to: 'metric' | 'imperial') => {
    if (to === units) return
    setUnits(to)
    void rememberUnits(to).catch(() => {})
    setBox({ ...box, ...sizes(kg, cm) })
  }

  const age = parseNumber(box.age)
  const outside = (n: number | null, [min, max]: readonly [number, number]) => n !== null && (n < min || n > max)
  // Wait until typing looks finished: two digits of age, and a size that isn't just the first digits of a bigger one.
  const ageError = box.age.trim().length >= 2 && outside(age, LIMITS.age)
    ? age! < 18 ? 'This only works for adults. Under 18, ask a GP or dietitian.' : 'Check your age.'
    : undefined
  const profile = { sex, age, kg, cm, activity, goal, lifts }
  const kind = lifts === false ? 'everyday' : 'lifter'
  const labels = lifts === false ? EVERYDAY : LIFTER
  const result = isProfile(profile) ? allowance(profile) : null

  const missing = () => {
    if (lifts === null) return 'Say whether you lift weights.'
    if (!sex) return 'Pick male or female.'
    if (age === null) return 'Enter your age.'
    if (outside(age, LIMITS.age)) return ageError ?? 'Check your age.'
    if (kg === null) return 'Enter your weight.'
    if (outside(kg, LIMITS.kg)) return 'Check your weight.'
    if (cm === null) return 'Enter your height.'
    if (outside(cm, LIMITS.cm)) return 'Check your height.'
    return 'Pick how active you are.'
  }

  const save = async (e: Event) => {
    e.preventDefault()
    if (saving.current) return
    if (!result || !isProfile(profile)) return setError(missing())
    saving.current = true
    try {
      await savePlan(profile, result.targets)
      toast('Targets saved')
      home()
    } catch {
      saving.current = false
      setError("That didn't save. Your phone may be out of space.")
    }
  }

  return (
    <Page title="Work out my targets">
      <form onSubmit={save} noValidate>
        <h2>Do you lift weights?</h2>
        <Choice label="Do you lift weights?" options={['yes', 'no'] as const} value={(lifts === null ? '' : lifts ? 'yes' : 'no') as 'yes'} name={(v) => (v === 'yes' ? 'Yes' : 'No')} onPick={(v) => { setLifts(v === 'yes'); setError('') }} />

        <h2>Your goal</h2>
        <Choice label="Your goal" options={GOALS} value={goal} name={(g) => GOAL[kind][g]} onPick={setGoal} />

        <h2>About you</h2>
        <Choice label="Sex, used by the formula" options={SEXES} value={sex as Profile['sex']} name={(s) => SEX[s]} onPick={(s) => { setSex(s); setError('') }} />
        <Choice label="Units" options={['metric', 'imperial'] as const} value={units} name={(u) => (u === 'metric' ? 'kg and cm' : 'Stone and feet')} onPick={swap} />
        <NumberField id="c-age" label="Age" unit="years" value={box.age} onInput={type('age')} error={ageError} />
        {units === 'metric' ? (
          <div class="grid">
            <NumberField id="c-kg" label="Weight" unit="kg" value={box.kg} onInput={type('kg')} />
            <NumberField id="c-cm" label="Height" unit="cm" value={box.cm} onInput={type('cm')} />
          </div>
        ) : (
          <div class="grid">
            <NumberField id="c-st" label="Weight, stone" unit="st" value={box.st} onInput={type('st')} />
            <NumberField id="c-lb" label="Weight, pounds" unit="lb" value={box.lb} onInput={type('lb')} />
            <NumberField id="c-ft" label="Height, feet" unit="ft" value={box.ft} onInput={type('ft')} />
            <NumberField id="c-in" label="Height, inches" unit="in" value={box.in} onInput={type('in')} />
          </div>
        )}

        <h2>How active you are</h2>
        <div class="options" role="group" aria-label="How active you are">
          {ACTIVITIES.map((a) => (
            <button type="button" key={a} aria-pressed={a === activity} onClick={() => { setActivity(a); setError('') }}>
              <strong>{labels[a][0]}</strong>
              <span>{labels[a][1]}</span>
            </button>
          ))}
        </div>

        {result && (
          <section class="block" aria-label="Your targets">
            <h2>Your daily targets</h2>
            <NutrientTable values={result.targets} />
            <p class="hint">
              You burn roughly {kcal(result.maintenance)} kcal a day.{' '}
              {result.note === 'underweight'
                ? "Your weight is already low for your height, so this keeps you at maintenance. Talk to a GP before trying to lose more."
                : result.note === 'floor'
                  ? `A full 500 kcal cut would be too low, so this stops at ${kcal(result.targets.kcal)}.`
                  : goal === 'lose' ? 'This takes 500 off.' : goal === 'build' ? `This adds 250 to ${lifts ? 'grow on' : 'gain slowly'}.` : 'This matches it.'}{' '}
              {lifts ? `Protein is set for lifting${goal === 'lose' ? ', and higher to protect muscle while you cut' : ''}.` : 'Protein is set for everyday health, not training.'}
            </p>
            <p class="hint">It's an estimate. Give it 2 to 3 weeks, and if your weight isn't doing what you want, change calories by 100 to 200. Don't use it if you're pregnant, breastfeeding, have kidney disease or are on a diet set by a doctor.</p>
          </section>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <button class="primary wide" type="submit">Use these targets</button>
      </form>
    </Page>
  )
}
