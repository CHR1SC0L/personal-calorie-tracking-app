import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { MACROS, NUTRIENT_KEYS, type Nutrients } from '../lib/types'
import { round1 } from '../lib/nutrition'
import { back } from './nav'

export const LABEL: Record<keyof Nutrients, string> = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }
export const kcal = (n: number) => Math.round(n).toLocaleString('en-GB')
export const grams = (n: number) => (n < 10 ? round1(n) : Math.round(n)).toLocaleString('en-GB')

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.5 9v6M16 9v6',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.25 3.25 0 100 6.5 3.25 3.25 0 000-6.5z',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01',
  torch: 'M13 3L6 13.5h5L10 21l8-11h-5.5z',
  paste: 'M9 5H6v15h12V5h-3M9 3.5h6v3H9zM9 11h6M9 15h4',
  food: 'M7 3v18M4 3v5a3 3 0 006 0V3M18 21V3c-3 1.5-4 5-4 10h4',
  scale: 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8 10a5.5 5.5 0 018 0M12 13l1.5-4',
  dumbbell: 'M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10',
  bin: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
}
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

export function Page({ title, actions, children }: { title: string; actions?: ComponentChildren; children: ComponentChildren }) {
  useEffect(() => scrollTo(0, 0), [])
  return (
    <main class="page">
      <header class="bar">
        <button class="round" onClick={back} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
        {actions && <div class="actions">{actions}</div>}
      </header>
      {children}
    </main>
  )
}

/** Eaten against target. `rest` replaces the "left" line under each one. */
export function Macros({ eaten, target, rest }: { eaten: Nutrients; target: Nutrients; rest?: string }) {
  return (
    <section class="macros" aria-label="Macros">
      {MACROS.map((k) => {
        const left = Math.round(target[k]) - Math.round(eaten[k])
        const part = target[k] ? Math.min(eaten[k] / target[k], 1) : 0
        return (
          <div class={k} key={k} style={{ '--part': part }}>
            <h2>{LABEL[k]}</h2>
            <p class="amount"><strong>{Math.round(eaten[k])}</strong> of {Math.round(target[k])} g</p>
            <div class="track"><i style={{ transform: `scaleX(${part})` }} /></div>
            <p class="rest">{rest ?? `${Math.abs(left)} g ${left < 0 ? 'over' : 'left'}`}</p>
          </div>
        )
      })}
    </section>
  )
}

export function NutrientTable({ values }: { values: Nutrients }) {
  return (
    <dl class="nutrients">
      {NUTRIENT_KEYS.map((k) => (
        <div class={k} key={k}>
          <dt>{LABEL[k]}</dt>
          <dd>{k === 'kcal' ? kcal(values[k]) : `${grams(values[k])} g`}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Choice<T extends string>(p: { label: string; options: readonly T[]; value: T; name?: (o: T) => string; onPick: (o: T) => void }) {
  return (
    <div class="choice" role="group" aria-label={p.label}>
      {p.options.map((o) => (
        <button type="button" key={o} aria-pressed={o === p.value} onClick={() => p.onPick(o)}>
          {p.name ? p.name(o) : o}
        </button>
      ))}
    </div>
  )
}

export function NumberField(p: { id: string; label: string; unit?: string; value: string; onInput: (v: string) => void; error?: string; placeholder?: string }) {
  return (
    <div class="field">
      <label for={p.id}>{p.label}</label>
      <div class="with-unit">
        <input
          id={p.id}
          inputMode="decimal"
          autocomplete="off"
          placeholder={p.placeholder}
          value={p.value}
          aria-invalid={!!p.error}
          aria-describedby={p.error ? `${p.id}-error` : undefined}
          onInput={(e) => p.onInput(e.currentTarget.value)}
        />
        {p.unit && <span>{p.unit}</span>}
      </div>
      {p.error && <p class="error" id={`${p.id}-error`}>{p.error}</p>}
    </div>
  )
}

export function DateField(p: { id: string; label: string; value: string; max: string; onInput: (v: string) => void }) {
  return (
    <div class="field">
      <label for={p.id}>{p.label}</label>
      <input id={p.id} type="date" value={p.value} max={p.max} onInput={(e) => p.onInput(e.currentTarget.value)} />
    </div>
  )
}

interface ToastData { text: string; undo?: () => void }
let show: (t: ToastData) => void = () => {}
export const toast = (text: string, undo?: () => void) => show({ text, undo })

export function Toasts() {
  const [t, set] = useState<ToastData | null>(null)
  show = set
  useEffect(() => {
    if (!t) return
    const timer = setTimeout(() => set(null), t.undo ? 7000 : 2500)
    return () => clearTimeout(timer)
  }, [t])
  return (
    <div class="toast" role="status">
      {t && (
        <p>
          {t.text}
          {t.undo && <button onClick={() => { t.undo!(); set(null) }}>Undo</button>}
        </p>
      )}
    </div>
  )
}
