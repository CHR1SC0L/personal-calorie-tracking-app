import { render } from 'preact'
import '@fontsource-variable/archivo/wdth.css'
import './style.css'
import './barbell.css'
import { App } from './ui/App'

render(<App />, document.getElementById('app')!)

// Ask the browser not to clear the log when storage runs low.
void navigator.storage?.persist?.()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
}
