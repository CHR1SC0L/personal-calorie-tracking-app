import { useEffect, useRef, useState } from 'preact/hooks'
import { dayKey } from '../lib/dates'
import { Add } from './Add'
import { Toasts } from './bits'
import { Calculator } from './Calculator'
import { FoodForm } from './FoodForm'
import { FoodScreen } from './FoodScreen'
import { LiftScreen, LiftsScreen } from './Lifts'
import { useScreen } from './nav'
import { MealBuilder } from './MealBuilder'
import { MealsScreen } from './Meals'
import { PhotoScan } from './PhotoScan'
import { QuickAdd } from './QuickAdd'
import { Scan } from './Scan'
import { Settings } from './Settings'
import { Tabs } from './Tabs'
import { Today } from './Today'
import { WeekScreen } from './Week'
import { WeightScreen } from './Weight'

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
      case 'add': return <Add key={key} screen={screen} day={day} today={today} />
      case 'scan': return <Scan key={key} screen={screen} />
      case 'photo': return <PhotoScan key={key} screen={screen} />
      case 'food': return <FoodScreen key={`${key}-${screen.food.id}`} screen={screen} day={day} today={today} />
      case 'form': return <FoodForm key={key} screen={screen} />
      case 'quick': return <QuickAdd key={key} screen={screen} day={day} today={today} />
      case 'builder': return <MealBuilder key={key} screen={screen} />
      case 'calculator': return <Calculator key={key} />
      case 'week': return <WeekScreen key={key} today={today} onDay={setDay} />
      case 'meals': return <MealsScreen key={key} />
      case 'weight': return <WeightScreen today={today} />
      case 'lifts': return <LiftsScreen today={today} />
      case 'lift': return <LiftScreen key={key} screen={screen} today={today} />
      case 'settings': return <Settings key={key} />
    }
  }
  const section = screen.s === 'today' || screen.s === 'weight' || screen.s === 'lifts'
  return <>{view()}{section && <Tabs now={screen.s} />}<Toasts /></>
}
