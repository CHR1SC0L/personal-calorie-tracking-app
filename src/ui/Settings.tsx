import { useEffect, useRef, useState } from 'preact/hooks'
import { fromBackup, toBackup } from '../lib/backup'
import { dayKey } from '../lib/dates'
import { getTargets, lastBackup, mergeEverything, readEverything, setLastBackup, setTargets, type Everything } from '../lib/db'
import { parseNumber, REFERENCE_INTAKE } from '../lib/nutrition'
import { NUTRIENT_KEYS, type Nutrients } from '../lib/types'
import { kcal, LABEL, NumberField, Page, toast } from './bits'
import { go, home } from './nav'

type Texts = Record<keyof Nutrients, string>
const texts = (n: Nutrients) => Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, String(n[k])])) as Texts

export function Settings() {
  const [values, setValues] = useState<Texts | null>(null)
  const [errors, setErrors] = useState<Partial<Texts>>({})
  const [backedUp, setBackedUp] = useState<number>()
  const [pending, setPending] = useState<Everything | null>(null)
  const [message, setMessage] = useState('')
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void getTargets().then((t) => setValues(texts(t ?? REFERENCE_INTAKE)), () => setValues(texts(REFERENCE_INTAKE)))
    void lastBackup().then(setBackedUp, () => {})
  }, [])

  if (!values) return <Page title="Targets and backup">{null}</Page>
  const n = (k: keyof Nutrients) => parseNumber(values[k])
  const fromMacros = (n('protein') ?? 0) * 4 + (n('carbs') ?? 0) * 4 + (n('fat') ?? 0) * 9

  const save = async (e: Event) => {
    e.preventDefault()
    const found: Partial<Texts> = {}
    for (const k of NUTRIENT_KEYS) if (n(k) === null || (k === 'kcal' && n(k) === 0)) found[k] = 'Enter a number.'
    setErrors(found)
    if (Object.keys(found).length) return
    try {
      await setTargets(Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, n(k)])) as unknown as Nutrients)
      toast('Targets saved')
      home()
    } catch {
      setMessage("That didn't save. Your phone may be out of space.")
    }
  }

  const exportAll = async () => {
    setMessage('')
    try {
      const name = `macros-${dayKey()}.json`
      const blob = new File([toBackup(await readEverything())], name, { type: 'application/json' })
      // Some phones say they can share this file, then refuse. Download it instead.
      const shared = navigator.canShare?.({ files: [blob] })
        ? await navigator.share({ files: [blob] }).then(() => true, (e: Error) => {
            if (e.name === 'AbortError') throw e
            return false
          })
        : false
      if (!shared) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
      }
      await setLastBackup(Date.now())
      setBackedUp(Date.now())
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage("The backup couldn't be saved. Try again.")
    }
  }

  const choose = async (f: File | undefined) => {
    setMessage('')
    setPending(null)
    if (!f) return
    try {
      setPending(fromBackup(await f.text()))
    } catch (e) {
      setMessage((e as Error).message === 'damaged'
        ? 'That backup is damaged, so nothing was changed.'
        : "That file isn't a backup from this app. Nothing was changed.")
    }
    if (file.current) file.current.value = ''
  }

  const restore = async () => {
    try {
      await mergeEverything(pending!)
      toast('Backup restored')
      home()
    } catch {
      setMessage("The backup couldn't be restored. Nothing was changed.")
    }
  }

  return (
    <Page title="Targets and backup">
      <form onSubmit={save} noValidate>
        <h2>Daily targets</h2>
        <button type="button" class="secondary wide" onClick={() => go({ s: 'calculator' })}>Work them out for me</button>
        <div class="grid">
          {NUTRIENT_KEYS.map((k) => (
            <NumberField key={k} id={`t-${k}`} label={LABEL[k]} unit={k === 'kcal' ? 'kcal' : 'g'} value={values[k]} error={errors[k]}
              onInput={(v) => setValues({ ...values, [k]: v })} />
          ))}
        </div>
        <p class="hint">Those macros come to {kcal(fromMacros)} kcal.</p>
        <button class="primary wide" type="submit">Save targets</button>
      </form>

      <section class="block">
        <h2>Backup</h2>
        <p class="hint">
          Your food log, weights and PRs are only on this phone. {backedUp ? `Last backup: ${new Date(backedUp).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.` : "You haven't backed up yet."}
        </p>
        <button class="secondary wide" onClick={exportAll}>Save a backup</button>
        <button class="secondary wide" onClick={() => file.current?.click()}>Restore a backup</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => void choose(e.currentTarget.files?.[0])} />
        {pending && (
          <div class="notice">
            <p>This adds {pending.entries.length} logged and {pending.foods.length} saved foods, {pending.weights?.length ?? 0} weigh-ins and {pending.lifts?.length ?? 0} lifts{pending.targets ? ', and replaces your targets' : ''}. Nothing gets deleted, but matching entries go back to how they were in the backup.</p>
            <button class="primary wide" onClick={restore}>Restore</button>
          </div>
        )}
        {message && <p class="notice" role="alert">{message}</p>}
      </section>

      <p class="source">Packaged food data comes from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> under the Open Database Licence. People add it by hand, so check anything that looks off. Basics come from the UK Composition of Foods Integrated Dataset 2021, © Crown copyright, used under the Open Government Licence v3.0.</p>
    </Page>
  )
}
