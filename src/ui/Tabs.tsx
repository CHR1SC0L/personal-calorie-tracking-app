import { Icon } from './bits'
import { useLook } from './look'
import { go, tab, type Screen } from './nav'
import { scannerOn } from './Scanner'
import { mealNow } from './Today'

const TABS = [['today', 'Food', 'food'], ['weight', 'Weight', 'scale'], ['lifts', 'PRs', 'dumbbell']] as const

export function Tabs({ now }: { now: Screen['s'] }) {
  const barbell = useLook() === 'barbell'
  const open = (screen: Screen) => {
    tab({ s: 'today' }) // so that Back, and adding the food, both end up on Food
    go(screen)
  }
  return (
    <>
    <nav class="tabs" aria-label="Sections">
      {TABS.map(([s, name, icon]) => (
        <button key={s} aria-current={s === now ? 'page' : undefined} onClick={() => tab({ s })}><Icon name={icon} />{name}</button>
      ))}
    </nav>
    {barbell && <button class="fab" aria-label="Scan barcode" onClick={() => open({ s: 'scan', meal: mealNow() })}><Icon name="scan" /></button>}
    {barbell && scannerOn() && <button class="fab photo" aria-label="Scan a photo of your food" onClick={() => open({ s: 'photo', meal: mealNow() })}><Icon name="camera" /></button>}
    </>
  )
}
