import { useEffect, useState } from 'preact/hooks'

export const LOOKS = ['sticker', 'barbell'] as const
export type Look = (typeof LOOKS)[number]

const dark = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

// Kept outside the database so it's known before the first thing is drawn.
let look: Look = 'sticker'
try {
  if (localStorage.getItem('look') === 'barbell') look = 'barbell'
} catch { /* storage is blocked: use the first look */ }

function apply() {
  document.documentElement.dataset.look = look
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look === 'sticker' ? '#ffd400' : dark.matches ? '#0c2c31' : '#dff0ea')
}
apply()
dark.addEventListener('change', apply)

export function setLook(to: Look) {
  look = to
  apply()
  try {
    localStorage.setItem('look', to)
  } catch { /* it still changes until the app is closed */ }
  listeners.forEach((l) => l())
}

export function useLook(): Look {
  const [, tick] = useState(0)
  useEffect(() => {
    const l = () => tick((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return look
}
