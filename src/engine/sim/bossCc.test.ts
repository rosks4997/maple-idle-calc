import { expect, test } from 'vitest'
import { bossCc } from './bossCc'

test('보스가 거는 기절·빙결 (B05): 초기 쿨 중앙값 + 큐, 시전 중엔 다음 스킬 못 씀, 겹치면 합침', () => {
  const w = bossCc('32-15', 70000)
  expect(w[0]).toEqual([7500, 9500]) // 다른 액티브 시전이 끝난 뒤 시전 + 큐 1.2초, 2초
  expect(w.length).toBe(8)
  expect(w.every(([s, e], i) => e - s === 2000 && (i === 0 || s >= w[i - 1][1]))).toBe(true)
  expect(bossCc('20-10', 70000)).toEqual([]) // 기절 패턴 없는 보스
  expect(bossCc('32-15', 70000, 0, undefined, 700).every(([s, e]) => e - s === 700)).toBe(true) // 점프로 피함
  expect(bossCc('1-4', 30000, 1e9).map(([s, e]) => e - s)).toEqual([900, 900]) // 회피 상한 70%: 3초 기절의 30%만 기대값
})
