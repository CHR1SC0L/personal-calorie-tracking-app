import { describe, expect, it } from 'vitest'
import { fromBackup, toBackup } from '../src/lib/backup'
import { allowance, cmToFeet, feetToCm, isProfile, kgToStone, stoneToKg, type Profile } from '../src/lib/allowance'

const me: Profile = { sex: 'male', age: 30, kg: 80, cm: 180, activity: 'regular', goal: 'maintain' }

describe('allowance', () => {
  it('works out maintenance and gym protein', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 1780, times 1.55 = 2759
    const r = allowance(me)
    expect(r.maintenance).toBe(2760)
    expect(r.targets).toEqual({ kcal: 2760, protein: 144, carbs: 373, fat: 77 })
  })
  it('changes calories and protein with the goal', () => {
    const lose = allowance({ ...me, goal: 'lose' })
    expect(lose.targets).toMatchObject({ kcal: 2260, protein: 160 })
    expect(allowance({ ...me, goal: 'build' }).targets).toMatchObject({ kcal: 3010, protein: 144 })
  })
  it('uses the other constant for women', () => {
    expect(allowance({ ...me, sex: 'female', activity: 'none' }).maintenance).toBe(1940) // 1614 * 1.2 = 1936.8
  })
  it('macros always come back to the calories', () => {
    for (const sex of ['male', 'female'] as const)
      for (const activity of ['none', 'light', 'regular', 'heavy'] as const)
        for (const goal of ['lose', 'maintain', 'build'] as const)
          for (const lifts of [true, false])
          for (const [kg, cm, age] of [[45, 150, 80], [60, 165, 25], [120, 175, 40], [200, 170, 60]]) {
            const { targets: t } = allowance({ sex, activity, goal, kg, cm, age, lifts })
            expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThan(10)
            expect(t.carbs).toBeGreaterThan(0)
          }
  })
  it('never sets a cut below the floor, and says so', () => {
    const r = allowance({ sex: 'female', age: 60, kg: 50, cm: 155, activity: 'none', goal: 'lose' })
    expect(r.targets.kcal).toBe(1200)
    expect(r.note).toBe('floor')
  })
  it("won't set a cut for someone underweight", () => {
    const r = allowance({ ...me, kg: 55, goal: 'lose' })
    expect(r.targets.kcal).toBe(r.maintenance)
    expect(r.note).toBe('underweight')
  })
  it('caps protein at the weight for a BMI of 30', () => {
    expect(allowance({ ...me, kg: 150 }).targets.protein).toBe(175) // 97.2 kg * 1.8
  })
  it("gives everyday protein to someone who doesn't lift", () => {
    // 10*70 + 6.25*163 - 5*60 - 161 = 1257.75, times 1.375 = 1729
    const mum: Profile = { sex: 'female', age: 60, kg: 70, cm: 163, activity: 'light', goal: 'maintain', lifts: false }
    expect(allowance(mum).targets).toEqual({ kcal: 1730, protein: 70, carbs: 232, fat: 58 })
    expect(allowance({ ...mum, goal: 'lose' }).targets).toMatchObject({ kcal: 1230, protein: 70 })
    expect(allowance({ ...mum, lifts: true }).targets.protein).toBe(126)
    expect(allowance({ ...mum, kg: 110 }).targets.protein).toBe(80) // 79.7 kg is a BMI of 30
  })
  it('leaves details saved before the question as they were', () => {
    expect(allowance({ ...me, lifts: true })).toEqual(allowance(me))
    expect(isProfile(me)).toBe(true)
    expect(isProfile({ ...me, lifts: false })).toBe(true)
    expect(isProfile({ ...me, lifts: null })).toBe(false)
  })
  it('converts stone and feet both ways', () => {
    expect(stoneToKg(12, 8)).toBeCloseTo(79.83, 1)
    expect(kgToStone(stoneToKg(12, 8))).toEqual([12, 8])
    expect(kgToStone(stoneToKg(12, 13.98))).toEqual([13, 0])
    expect(cmToFeet(feetToCm(5, 11))).toEqual([5, 11])
  })
  it('goes through a backup, and bad details are refused', () => {
    const data = { entries: [], foods: [], profile: me }
    expect(fromBackup(toBackup(data)).profile).toEqual(me)
    expect(() => fromBackup(toBackup({ ...data, profile: { ...me, goal: 'x' } as never }))).toThrow('damaged')
    expect(fromBackup(toBackup({ entries: [], foods: [] })).profile).toBeUndefined()
  })
})
