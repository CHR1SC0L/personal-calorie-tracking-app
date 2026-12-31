import { describe, expect, it } from 'vitest'
import { agreement, sharpenBars } from '../src/lib/bars'

const picture = (width: number, height: number, at: (x: number) => number[]) => {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([...at(i % width), 255], i * 4)
  return { data, width, height } as ImageData
}
const reds = (p: ImageData) => Array.from({ length: p.width }, (_, x) => p.data[x * 4])

describe('sharpenBars', () => {
  it('pulls blurred bars and gaps apart, and leaves flat areas alone', () => {
    const p = picture(20, 3, (x) => (x === 10 ? [120, 0, 0] : x > 5 && x < 15 ? [160, 0, 0] : [200, 0, 0]))
    sharpenBars(p)
    expect(reds(p)[10]).toBeLessThan(80)
    expect(reds(p)[0]).toBe(200)
    expect(p.data[3]).toBe(255)
  })
  it('makes pale blue bars dark and leaves white paper white', () => {
    const p = picture(40, 1, (x) => (x > 14 && x < 25 ? [72, 140, 188] : [222, 230, 228]))
    sharpenBars(p)
    expect(p.data[20 * 4 + 1]).toBe(72)
    expect(p.data[1]).toBe(222)
  })
})

describe('agreement', () => {
  it('waits for the third time', () => {
    const agreed = agreement()
    expect([agreed('a'), agreed('a'), agreed('a')]).toEqual([false, false, true])
  })
  it('needs a clear lead when it has read something else too', () => {
    const agreed = agreement()
    expect(['b', 'a', 'a', 'a', 'a'].map(agreed)).toEqual([false, false, false, false, true])
  })
})
