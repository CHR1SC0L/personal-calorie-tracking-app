import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defaultClientConditions, defineConfig, type Plugin } from 'vite'

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: mediastream:",
  "connect-src 'self' https://world.openfoodfacts.org https://search.openfoodfacts.org https://raw.githubusercontent.com",
].join('; ')

/** Adds the content policy, and writes a service worker that knows every built file. */
function offline(): Plugin {
  let out = 'dist'
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => void (out = c.build.outDir),
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
    closeBundle() {
      const files = (readdirSync(out, { recursive: true, withFileTypes: true }) as import('node:fs').Dirent[])
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/'))
        .sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      const template = readFileSync('src/sw.js', 'utf8')
      writeFileSync(
        join(out, 'sw.js'),
        template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)),
      )
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  worker: { format: 'es' },
  // The photo scanner brings its own small engine, so leave out the full 13 MB one.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
})
