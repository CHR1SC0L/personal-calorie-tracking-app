import source from '../data/scan-files.json'
import { toRawImage } from '../vendor/nutrilens/index.js'
import type { Estimate } from './estimate'

// The scanner is NutriLens (github.com/thejusdutt/nutrilens). Its model isn't ours to pass on, so the phone gets it
// from there, once, when the scanner is switched on. After that it works offline and photos stay on the phone.
const CACHE = `scan-${source.commit.slice(0, 7)}`
const FILES = Object.entries(source.files) as [string, [path: string, bytes: number, sha256: string]][]
const urlOf = (path: string) => `https://raw.githubusercontent.com/thejusdutt/nutrilens/${source.commit}/${path}`
const TOTAL = FILES.reduce((n, [, [, bytes]]) => n + bytes, 0)

export const SCAN_SIZE = `${Math.round(TOTAL / 1e6)} MB`
export type ScanFiles = Record<string, ArrayBuffer>

async function fetchFile(path: string, sha256: string, onBytes: (n: number) => void, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(urlOf(path), { signal, cache: 'no-store' })
  if (!res.ok || !res.body) throw new Error(`${path}: ${res.status}`)
  const reader = res.body.getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value)
    onBytes(r.value.length)
  }
  const file = new Blob(parts)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
  if (Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') !== sha256) throw new Error(`${path} isn't the file we expected`)
  return file
}

/** Saves whatever isn't on the phone yet. `onProgress` gets 0 to 1. */
export async function downloadScanner(onProgress: (part: number) => void, signal?: AbortSignal): Promise<void> {
  const cache = await caches.open(CACHE)
  let done = 0
  for (const [, [path, bytes, sha256]] of FILES) {
    const before = done
    if (!(await cache.match(urlOf(path)))) {
      const file = await fetchFile(path, sha256, (n) => onProgress(Math.min(1, (done += n) / TOTAL)), signal)
      await cache.put(urlOf(path), new Response(file))
    }
    onProgress((done = before + bytes) / TOTAL)
  }
  await dropScanners(CACHE)
}

/** Deletes the scanner, or only older versions of it. */
export async function dropScanners(keep?: string): Promise<void> {
  for (const name of await caches.keys()) if (name.startsWith('scan-') && name !== keep) await caches.delete(name)
}

/** The scanner isn't all on the phone and couldn't be downloaded. */
export class ScannerMissing extends Error {}

/** What's in the photo. Null when it can't see any food. */
export async function scanPhoto(photo: Blob, onProgress: (part: number) => void, signal: AbortSignal): Promise<Estimate | null> {
  await downloadScanner(onProgress, signal).catch((e) => { throw new ScannerMissing(String(e)) })
  const image = await toRawImage(photo, { fitSide: 1280 })
  const cache = await caches.open(CACHE)
  const files: ScanFiles = {}
  for (const [name, [path]] of FILES) files[name] = await (await cache.match(urlOf(path)))!.arrayBuffer()
  signal.throwIfAborted()

  // A fresh worker each time, so the memory it needs is handed straight back.
  const worker = new Worker(new URL('./scan-worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
      worker.onerror = (e) => reject(new Error(e.message || "The scanner didn't start"))
      worker.onmessage = ({ data }) => ('error' in data ? reject(new Error(data.error)) : resolve(data.estimate))
      worker.postMessage({ files, photo: image }, [...Object.values(files), image.data.buffer as ArrayBuffer])
    })
  } finally {
    worker.terminate()
  }
}
