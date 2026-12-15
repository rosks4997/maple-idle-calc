import { expect, test } from 'vitest'
import { LV, addExp, expTo, levelDays } from './leveling'

test('남는 경험치는 다음 레벨로, 목표까지 합', () => {
  const a = LV.levels[111]!, b = LV.levels[112]!
  expect(expTo(111, 50, 113)).toBeCloseTo(a / 2 + b, -3)
  const r = addExp(111, 50, a / 2 + b / 4)
  expect(r.level).toBe(113 - 1 + 0) // 112레벨
  expect(r.pct).toBeCloseTo(25, 6)
  expect(levelDays(111, 0, 112, a / 2)[0].days).toBeCloseTo(2, 9)
  expect(LV.stages['32-1'][0]).toBe(1423467890)
})
