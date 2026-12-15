import { expect, test } from 'vitest'
import { needed, optimizeSlots } from './bossPlan'

test('스킬 세팅: 나쁜 스킬 빼고 좋은 스킬 앞으로', () => {
  // 앞 칸일수록 가중치 큼. 9는 해로움, 5는 좋음
  const total = (s: number[]) => 100 + s.reduce((t, id, i) => t + (id === 9 ? -10 : id) * (12 - i), 0)
  const r = optimizeSlots(total, [1, 9, 2], [1, 2, 5, 9], 3)
  expect(r.slots[0]).toBe(5) // 좋은 스킬이 맨 앞, 나쁜 스킬(9)은 빠짐
  expect(r.slots).not.toContain(9)
  expect(r.moves[0].gain).toBeGreaterThan(1)
})

test('필요량: 단조 함수에서 최소값', () => {
  expect(needed(d => 100 + d, 150, 1000)).toBe(50)
  expect(needed(d => 100 + d, 90, 1000)).toBe(0)
  expect(needed(d => 100 + d, 5000, 1000)).toBeNull()
})
