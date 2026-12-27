import { useEffect, useState } from 'preact/hooks'
import { dayLabel, shiftDay } from '../lib/dates'
import { entriesBetween, getTargets, getUnits, weights, type Units } from '../lib/db'
import { week } from '../lib/history'
import { REFERENCE_INTAKE, round1 } from '../lib/nutrition'
import type { Weight } from '../lib/progress'
import { MACROS, type Entry, type Nutrients } from '../lib/types'
import { grams, Icon, kcal, LABEL, Page } from './bits'
import { home } from './nav'

const W = 360
const H = 176
const TOP = 10
const BASE = H - 24
const PLOT = W - 52 // room on the right for the target's label
const BAR = 24
const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })
/** For the middle of a sentence: "yesterday", but still "Sat 26 Dec". */
const mid = (day: string, today: string) => dayLabel(day, today).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())

function Bars({ days, target, today }: { days: { day: string; eaten: Nutrients | null }[]; target: number; today: string }) {
  const lastLogged = days.map((d) => !!d.eaten).lastIndexOf(true)
  const [picked, setPicked] = useState(lastLogged)
  const top = Math.max(target, ...days.map((d) => d.eaten?.kcal ?? 0), 1) * 1.05
  const y = (v: number) => BASE - (v / top) * (BASE - TOP)
  const slot = PLOT / days.length
  const shown = days[picked]
  return (
    <figure class="chart">
      <figcaption aria-live="polite"><strong>{shown.eaten ? `${kcal(shown.eaten.kcal)} kcal` : 'Not logged'}</strong> {dayLabel(shown.day, today)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Calories each day against your target. The list below has every value.">
        {days.map((d, i) => {
          const x = i * slot + (slot - BAR) / 2
          const h = d.eaten ? BASE - y(d.eaten.kcal) : 0
          const r = Math.min(4, h)
          return (
            <g key={d.day} onClick={() => setPicked(i)} onPointerEnter={() => setPicked(i)}>
              <rect class="hit" x={i * slot} y="0" width={slot} height={H} />
              {h > 0 && <path class={i === picked ? 'column on' : 'column'} d={`M${x} ${BASE}v${r - h}q0 ${-r} ${r} ${-r}h${BAR - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />}
              <text x={i * slot + slot / 2} y={H - 6} text-anchor="middle">{weekday(d.day)}</text>
            </g>
          )
        })}
        <line class="base" x1="0" x2={PLOT} y1={BASE} y2={BASE} />
        <line class="target" x1="0" x2={PLOT} y1={y(target)} y2={y(target)} />
        <text x={PLOT + 6} y={y(target) - 1}>Target</text>
        <text x={PLOT + 6} y={y(target) + 13}>{kcal(target)}</text>
      </svg>
    </figure>
  )
}

/** Seven finished days at a time. Today is left out, because half a day would drag the average down. */
export function WeekScreen({ today, onDay }: { today: string; onDay: (d: string) => void }) {
  const [end, setEnd] = useState(shiftDay(today, -1))
  const [data, setData] = useState<{ end: string; entries: Entry[]; targets?: Nutrients; weighed: Weight[]; units: Units } | null>(null)
  const [failed, setFailed] = useState(false)
  const start = shiftDay(end, -6)

  useEffect(() => {
    let live = true
    Promise.all([entriesBetween(start, end), getTargets(), weights(), getUnits()]).then(
      ([entries, targets, weighed, units]) => live && setData({ end, entries, targets, weighed, units }),
      () => live && setFailed(true),
    )
    return () => { live = false }
  }, [end])

  const ready = data?.end === end ? data : null
  const { days, logged, average } = week(ready?.entries ?? [], end)
  const target = data?.targets ?? REFERENCE_INTAKE
  const gap = Math.round(average.kcal) - Math.round(target.kcal)

  // One day past the end, so weighing in on the same morning each week always gives two.
  const weighed = ready?.weighed.filter((w) => w.day >= start && w.day <= shiftDay(end, 1)) ?? []
  const moved = weighed.length > 1 ? weighed[weighed.length - 1].kg - weighed[0].kg : null
  const size = moved === null ? '' : data?.units === 'imperial' ? `${round1(Math.abs(moved) / 0.45359237)} lb` : `${round1(Math.abs(moved))} kg`

  return (
    <Page title={end === shiftDay(today, -1) ? 'Last 7 days' : '7 days'}>
      <div class="weeks">
        <button class="round" aria-label="Earlier 7 days" onClick={() => setEnd(shiftDay(end, -7))}><Icon name="back" /></button>
        <p aria-live="polite">{dayLabel(start, today)} to {mid(end, today)}</p>
        <button class="round" aria-label="Later 7 days" disabled={end >= shiftDay(today, -1)} onClick={() => setEnd(shiftDay(end, 7))}><Icon name="next" /></button>
      </div>
      {failed && <p class="notice">Your log couldn't be opened. Close the app fully and open it again.</p>}
      {ready && !logged && <p class="empty">Nothing was logged on these days. Today isn't counted until it's over.</p>}
      {ready && logged > 0 && (
        <>
          <section class="sticker" aria-label="Average calories">
            <p class="left"><strong>{kcal(average.kcal)}</strong> <span>kcal a day</span></p>
            <p class="of">
              {gap === 0 ? 'Right on' : `${kcal(Math.abs(gap))} ${gap < 0 ? 'under' : 'over'}`} your {kcal(target.kcal)} target. {logged === 7 ? 'All 7 days logged.' : `Average of the ${logged === 1 ? 'one day' : `${logged} days`} you logged.`}
            </p>
          </section>
          <section class="macros" aria-label="Average macros">
            {MACROS.map((k) => (
              <div class={k} key={k}>
                <h2>{LABEL[k]}</h2>
                <p class="amount"><strong>{Math.round(average[k])}</strong> of {Math.round(target[k])} g</p>
                <div class="track"><i style={{ transform: `scaleX(${target[k] ? Math.min(average[k] / target[k], 1) : 0})` }} /></div>
                <p class="rest">a day</p>
              </div>
            ))}
          </section>
          {ready.entries.some((e) => e.food.unknown?.length) && <p class="notice">Some macros weren't entered on these days, so the real averages are higher.</p>}
          <Bars key={end} days={days} target={target.kcal} today={today} />
        </>
      )}
      {ready && (
        <section class="block">
          <h2>Weight</h2>
          <p>
            {moved === null
              ? 'Weigh in at least twice in these 7 days to see the change here.'
              : Math.abs(moved) < 0.05
                ? `No change from ${mid(weighed[0].day, today)} to ${mid(weighed[weighed.length - 1].day, today)}.`
                : `${moved < 0 ? 'Down' : 'Up'} ${size} from ${mid(weighed[0].day, today)} to ${mid(weighed[weighed.length - 1].day, today)}.`}
          </p>
        </section>
      )}
      {ready && logged > 0 && (
        <section class="results" aria-label="Each day">
          <header><h2>Each day</h2><span>kcal</span></header>
          <ul class="rows">
            {[...days].reverse().map((d) => (
              <li key={d.day}>
                <button onClick={() => { onDay(d.day); home() }}>
                  <span class="name">{dayLabel(d.day, today)}</span>
                  <span class="value">{d.eaten ? kcal(d.eaten.kcal) : ''}</span>
                  <span class="sub">{d.eaten ? `${grams(d.eaten.protein)} g protein, ${grams(d.eaten.carbs)} g carbs, ${grams(d.eaten.fat)} g fat` : 'Not logged'}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  )
}
