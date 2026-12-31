/**
 * Undoes some of the blur between upright bars, in place, so thin ones stand apart again.
 * Works on the red, as shop scanners do, because pale blue bars are darkest in it.
 */
export function sharpenBars({ data, width: w, height: h }: ImageData, reach = 4): void {
  const red = new Uint8Array(w * h)
  for (let i = 0; i < red.length; i++) red[i] = data[i * 4]
  const row = new Float32Array(w)
  for (let y = 0; y < h; y++) {
    const here = y * w
    const above = Math.max(0, y - 1) * w
    const below = Math.min(h - 1, y + 1) * w
    // Bars run up the picture, so averaging three rows removes speckle and keeps the bars.
    for (let x = 0; x < w; x++) row[x] = (red[above + x] + red[here + x] + red[below + x]) / 3
    for (let x = 0; x < w; x++) {
      const sides = row[Math.max(0, x - reach)] + row[Math.min(w - 1, x + reach)]
      const i = (here + x) * 4
      data[i] = data[i + 1] = data[i + 2] = row[x] + 0.7 * (2 * row[x] - sides) // clamped to 0-255
    }
  }
}

/** Trusts a number once it has been read three times more than any other. A blurry bar can pass the check digit by luck. */
export function agreement(): (code: string) => boolean {
  const seen = new Map<string, number>()
  return (code) => {
    const times = (seen.get(code) ?? 0) + 1
    seen.set(code, times)
    const others = [...seen].filter(([c]) => c !== code).map(([, n]) => n)
    return times - Math.max(0, ...others) >= 3
  }
}
