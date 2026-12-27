import * as ort from 'onnxruntime-web/wasm'
import foods from '../data/scan-foods.json'
import { CloseHead, DishHead, FoodRecognizer, PlateHead, ZeroShotFoodClassifier, unpackModel, type RawImage } from '../vendor/nutrilens/index.js'
import engineUrl from '../vendor/nutrilens/ort-wasm-simd-threaded.mjs?url'
import { plateReader, type ScanRow } from './plate'
import type { ScanFiles } from './scan'

/** Reads one photo, away from the screen so the app stays smooth. */
async function read(files: ScanFiles, photo: RawImage) {
  const json = (name: string) => JSON.parse(new TextDecoder().decode(files[name]))
  const floats = (name: string) => new Float32Array(files[name])

  ort.env.wasm.numThreads = 1 // more need headers GitHub Pages can't send
  ort.env.wasm.wasmBinary = files['ort-wasm-simd-threaded.wasm']
  ort.env.wasm.wasmPaths = { mjs: new URL(engineUrl, import.meta.url).href }

  const probe = json('probe.json')
  const [weights, count] = [floats('probe.bin'), probe.classes.length]
  const labels = json('label-embeddings.json')
  const vocab = json('vocabulary.json')
  const model = await unpackModel(new Uint8Array(files['model.bin']))
  const names = await ZeroShotFoodClassifier.load(ort, model, { labels: vocab.map((v: { id: string }) => v.id), matrix: floats('label-embeddings.bin'), dim: labels.dim, logitScale: labels.logitScale }, {
    probe: {
      classes: probe.classes,
      weights: weights.subarray(0, count * probe.dim),
      bias: weights.subarray(count * probe.dim),
      index: new Map(probe.classes.map((c: string, i: number) => [c, i])),
      trusted: probe.trusted ? new Set(probe.trusted) : null,
      trustedWhole: probe.trustedWhole ? new Set(probe.trustedWhole) : null,
    },
  })
  const head = <T>(Head: new (meta: unknown, buffer: ArrayBuffer) => T, name: string) => new Head(json(`${name}.json`), files[`${name}.bin`])
  const camera = new FoodRecognizer(names, vocab, head(DishHead, 'dishes'), head(PlateHead, 'plate'), head(CloseHead, 'close'))
  return plateReader(foods as unknown as ScanRow[])(await camera.recognize(photo, { whole: true }), (dish) => camera.lookAround(photo, dish))
}

self.onmessage = (e: MessageEvent<{ files: ScanFiles; photo: RawImage }>) => {
  read(e.data.files, e.data.photo).then((estimate) => self.postMessage({ estimate }), (error) => self.postMessage({ error: String(error) }))
}
