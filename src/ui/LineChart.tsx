import { useMemo, useState } from 'preact/hooks'
import { dayLabel } from '../lib/dates'
import { ticks } from '../lib/progress'

const W = 360
const H = 180
const PAD = { left: 8, right: 14, top: 12, bottom: 24 }
const time = (day: string) => Date.parse(`${day}T12:00:00Z`)

/** One line over time. Touch or drag to read a day; the list under it has every value. */
export function LineChart(p: { points: { day: string; value: number }[]; format: (v: number) => string; axis: (v: number) => string; label: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const { xs, ys, marks, wide } = useMemo(() => {
    const values = p.points.map((d) => d.value)
    const spread = Math.max(...values) - Math.min(...values)
    const room = Math.max(spread * 0.12, 0.4)
    const lo = Math.min(...values) - room
    const hi = Math.max(...values) + room
    const labels = ticks(lo, hi)
    const wide = Math.max(...labels.map((t) => p.axis(t).length)) * 7 + 8
    const t0 = time(p.points[0].day)
    const t1 = time(p.points[p.points.length - 1].day)
    const x = (day: string) => PAD.left + wide + (t1 === t0 ? 0.5 : (time(day) - t0) / (t1 - t0)) * (W - PAD.left - wide - PAD.right)
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom)
    return { xs: p.points.map((d) => x(d.day)), ys: values.map(y), marks: labels.map((t) => ({ t, y: y(t) })), wide }
  }, [p.points])

  const last = p.points.length - 1
  const at = picked !== null && picked <= last ? picked : last
  const shown = p.points[at]

  const pick = (e: PointerEvent & { currentTarget: SVGSVGElement }) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * W
    setPicked(xs.reduce((near, v, i) => (Math.abs(v - x) < Math.abs(xs[near] - x) ? i : near), 0))
  }
  const step = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!by) return
    e.preventDefault()
    setPicked(Math.min(Math.max(at + by, 0), last))
  }

  return (
    <figure class="chart">
      <figcaption aria-live="polite"><strong>{p.format(shown.value)}</strong> {dayLabel(shown.day)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={p.label} tabIndex={0} onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setPicked(null)} onKeyDown={step} onBlur={() => setPicked(null)}>
        {marks.map((m) => (
          <g key={m.t}>
            <line class="gridline" x1={PAD.left + wide} x2={W} y1={m.y} y2={m.y} />
            <text x={PAD.left + wide - 8} y={m.y + 4} text-anchor="end">{p.axis(m.t)}</text>
          </g>
        ))}
        {picked !== null && <line class="cross" x1={xs[at]} x2={xs[at]} y1={PAD.top} y2={H - PAD.bottom} />}
        <polyline points={xs.map((x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ')} />
        {xs.length <= 20 && xs.map((x, i) => <circle class="dot" key={i} cx={x} cy={ys[i]} r="2.5" />)}
        <circle class="now" cx={xs[at]} cy={ys[at]} r="6" />
        <text x={PAD.left + wide} y={H - 5}>{dayLabel(p.points[0].day)}</text>
        {last > 0 && <text x={W} y={H - 5} text-anchor="end">{dayLabel(p.points[last].day)}</text>}
      </svg>
    </figure>
  )
}
