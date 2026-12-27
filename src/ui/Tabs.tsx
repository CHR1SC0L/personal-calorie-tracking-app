import { Icon } from './bits'
import { tab, type Screen } from './nav'

const TABS = [['today', 'Food', 'food'], ['weight', 'Weight', 'scale'], ['lifts', 'PRs', 'dumbbell']] as const

export function Tabs({ now }: { now: Screen['s'] }) {
  return (
    <nav class="tabs" aria-label="Sections">
      {TABS.map(([s, name, icon]) => (
        <button key={s} aria-current={s === now ? 'page' : undefined} onClick={() => tab({ s })}><Icon name={icon} />{name}</button>
      ))}
    </nav>
  )
}
