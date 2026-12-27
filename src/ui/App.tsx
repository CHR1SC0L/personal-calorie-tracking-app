import { useEffect, useRef, useState } from 'preact/hooks'
import { dayKey } from '../lib/dates'
import { Add } from './Add'
import { Toasts } from './bits'
import { Calculator } from './Calculator'
import { FoodForm } from './FoodForm'
import { FoodScreen } from './FoodScreen'
import { useScreen } from './nav'
import { Scan } from './Scan'
import { Settings } from './Settings'
import { Today } from './Today'

export function App() {
  const { screen, key } = useScreen()
  const [today, setToday] = useState(dayKey())
  const [day, setDay] = useState(today)
  const todayRef = useRef(today)

  // Left open past midnight: move "today" on, unless a past day is being looked at.
  useEffect(() => {
    const check = () => {
      const now = dayKey()
      const was = todayRef.current
      if (now === was) return
      todayRef.current = now
      setToday(now)
      setDay((d) => (d === was ? now : d))
    }
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const view = () => {
    switch (screen.s) {
      case 'today': return <Today day={day} today={today} onDay={setDay} />
      case 'add': return <Add key={key} screen={screen} />
      case 'scan': return <Scan key={key} screen={screen} />
      case 'food': return <FoodScreen key={`${key}-${screen.food.id}`} screen={screen} day={day} today={today} />
      case 'form': return <FoodForm key={key} screen={screen} />
      case 'calculator': return <Calculator key={key} />
      case 'settings': return <Settings key={key} />
    }
  }
  return <>{view()}<Toasts /></>
}
