import { Icon } from './bits'
import { useLook } from './look'
import { go, tab, type Screen } from './nav'
import { mealNow } from './Today'

const TABS = [['today', 'Food', 'food'], ['weight', 'Weight', 'scale'], ['lifts', 'PRs', 'dumbbell']] as const

export function Tabs({ now }: { now: Screen['s'] }) {
  const barbell = useLook() === 'barbell'
  const scan = () => {
    tab({ s: 'today' }) // so that Back, and adding the food, both end up on Food
    go({ s: 'scan', meal: mealNow() })
  }
  return (
    <>
    <nav class="tabs" aria-label="Sections">
      {TABS.map(([s, name, icon]) => (
        <button key={s} aria-current={s === now ? 'page' : undefined} onClick={() => tab({ s })}><Icon name={icon} />{name}</button>
      ))}
    </nav>
    {barbell && <button class="fab" aria-label="Scan barcode" onClick={scan}><Icon name="scan" /></button>}
    </>
  )
}
