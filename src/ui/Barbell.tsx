import { useEffect, useRef, useState } from 'preact/hooks'
import { dayLabel, shiftDay } from '../lib/dates'
import { entriesBetween } from '../lib/db'
import { energySplit, total } from '../lib/nutrition'
import { perSide } from '../lib/progress'
import type { Nutrients } from '../lib/types'
import { kcal, LABEL } from './bits'

/** The bar comes in from the left edge of the screen. Plates go on after the shoulder. */
const START = 30
const MID = 68

function Bar({ end }: { end: number }) {
  return (
    <>
      <rect class="steel" x="-10" y={MID - 7} width={end + 10} height="14" rx="7" />
      <rect class="steel" x="14" y={MID - 21} width="13" height="42" rx="4" />
    </>
  )
}

/** Today's calories as plates, one for each macro, with a marker at the target. */
export function LoadedBar({ eaten, target }: { eaten: Nutrients; target: number }) {
  const parts = energySplit(eaten)
  const over = eaten.kcal > target
  const room = over ? 344 : 306
  const px = (n: number) => (n / Math.max(eaten.kcal, target, 1)) * room
  let x = START
  const plates = (['protein', 'carbs', 'fat', 'other'] as const).flatMap((k) => {
    const w = px(parts[k])
    if (w < 1) return []
    const plate = { k, x, w: Math.max(w - 3, 1) }
    x += w
    return [plate]
  })
  const mark = START + px(target)
  return (
    <svg class="loaded" viewBox="0 0 390 152" aria-hidden="true">
      <Bar end={382} />
      {plates.map((p, i) => (
        <g key={p.k} class={`plate ${p.k}`} style={{ animationDelay: `${i * 90}ms` }}>
          <rect x={p.x} y={MID - 58} width={p.w} height="116" rx={Math.min(11, p.w / 2)} />
          {p.w > 40 && <path d={`M${p.x + 7} ${MID - 44}v88M${p.x + p.w - 7} ${MID - 44}v88`} />}
          {p.w > 20 && p.k !== 'other' && <text transform={`translate(${p.x + p.w / 2 + 5} ${MID}) rotate(-90)`} text-anchor="middle">{LABEL[p.k]}</text>}
        </g>
      ))}
      <rect class="mark" x={mark - 2} y="2" width="4" height="132" rx="2" />
      <text class="mark-label" x={Math.min(mark, 384)} y="149" text-anchor={mark > 340 ? 'end' : 'middle'}>{kcal(target)}</text>
    </svg>
  )
}

/** A strip of days to flick through, each ringed by how much of the target was eaten. */
export function DayStrip(p: { day: string; today: string; target: number; onDay: (d: string) => void }) {
  const [eaten, setEaten] = useState<Record<string, number>>({})
  const box = useRef<HTMLDivElement>(null)
  // A day opened from further back stretches the strip to reach it.
  const first = [shiftDay(p.today, -27), shiftDay(p.day, -3)].sort()[0]
  const last = [shiftDay(p.today, 1), p.day].sort()[1]
  const days: string[] = []
  for (let d = first; d <= last; d = shiftDay(d, 1)) days.push(d)

  useEffect(() => {
    let live = true
    const load = () => entriesBetween(first, last).then((all) => {
      const by: Record<string, number> = {}
      for (const e of all) by[e.day] = (by[e.day] ?? 0) + total([e]).kcal
      if (live) setEaten(by)
    }, () => {})
    void load()
    addEventListener('entries-changed', load)
    return () => {
      live = false
      removeEventListener('entries-changed', load)
    }
  }, [first, last])

  useEffect(() => {
    const now = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (now) box.current!.scrollLeft = now.offsetLeft - (box.current!.clientWidth - now.offsetWidth) / 2
  }, [p.day, first])

  return (
    <div class="strip" ref={box} role="group" aria-label="Pick a day">
      {days.map((d) => {
        const date = new Date(`${d}T12:00:00`)
        const n = eaten[d] ?? 0
        return (
          <button key={d} aria-current={d === p.day ? 'date' : undefined} aria-label={`${dayLabel(d, p.today)}, ${n ? `${kcal(n)} kcal` : 'nothing logged'}`} onClick={() => p.onDay(d)}>
            <span>{date.toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>
            <b style={{ '--part': p.target ? Math.min(n / p.target, 1) : 0 }}>{date.getDate()}</b>
          </button>
        )
      })}
    </div>
  )
}

const HEIGHT: Record<number, number> = { 25: 116, 20: 116, 15: 116, 10: 116, 5: 74, 2.5: 60, 1.25: 48 }
const WIDTH: Record<number, number> = { 25: 40, 20: 34, 15: 30, 10: 24, 5: 18, 2.5: 14, 1.25: 11 }
const ON_A_BAR = /bench press|squat|deadlift|overhead press|military press|barbell|hip thrust/i
const NOT_ON_A_BAR = /dumbbell|\bdb\b|machine|smith|goblet|split|cable|kettlebell|hack/i

/** What to load for a lift, in competition plate colours. Nothing for lifts that don't use a bar. */
export function PlatesFor({ name, kg }: { name: string; kg: number }) {
  if (kg <= 20 || !ON_A_BAR.test(name) || NOT_ON_A_BAR.test(name)) return null
  const { plates, left } = perSide(kg)
  if (!plates.length || left) return null
  let x = START
  const drawn = plates.map((p) => {
    const at = x
    x += WIDTH[p] + 3
    return { p, at }
  })
  // A very heavy lift needs a wider picture.
  const wide = Math.max(390, x + 60)
  return (
    <figure class="load">
      <svg class="loaded" viewBox={`0 0 ${wide} 136`} aria-hidden="true">
        <Bar end={Math.max(x + 44, 260)} />
        {drawn.map(({ p, at }, i) => (
          <g key={i} class={`plate kg${String(p).replace('.', '-')}`} style={{ animationDelay: `${i * 90}ms` }}>
            <rect x={at} y={MID - HEIGHT[p] / 2} width={WIDTH[p]} height={HEIGHT[p]} rx="6" />
            {p >= 5 && <text transform={`translate(${at + WIDTH[p] / 2 + 5} ${MID}) rotate(-90)`} text-anchor="middle">{p}</text>}
          </g>
        ))}
      </svg>
      <figcaption>Each side of a 20 kg bar: {plates.join(' + ')}</figcaption>
    </figure>
  )
}
