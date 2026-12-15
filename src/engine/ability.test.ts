import { describe, expect, it } from 'vitest'
import { analyzeAbility, thresholdPlans } from './ability'

// 가치 = 수치. 0(70%), 1(20%), 5(10%)
const outs = [{ key: 'a', value: 0, p: 0.7 }, { key: 'a', value: 1, p: 0.2 }, { key: 'a', value: 5, p: 0.1 }]

describe('analyzeAbility', () => {
  const r = analyzeAbility(outs, (_, v) => v, [{ key: 'a', value: 5 }, { key: 'a', value: 1 }, null])
  it('평균, 줄별 더 좋게 나올 확률', () => {
    expect(r.mean).toBeCloseTo(0.7)
    expect(r.lines[0]!.pBetter).toBeCloseTo(0)
    expect(r.lines[1]!.pBetter).toBeCloseTo(0.1)
    expect(r.lines[2]).toBeNull()
  })
})

describe('thresholdPlans', () => {
  const o = outs.map(x => ({ worth: x.value, p: x.p }))
  it('한 줄만 남으면 기대 비용 = 회당 비용 / q', () => {
    // 줄 [5, 0], 상위 10% 기준 = 5 → 0번 잠금, 1줄 남음. 1줄 잠금 비용 30
    const [p] = thresholdPlans(o, [5, 0], [20, 30], [0.1])
    expect(p.lock).toEqual([0])
    expect(p.cost).toBeCloseTo(30 / 0.1)
    expect(p.tries).toBeCloseTo(10)
    expect(p.gain).toBeCloseTo(5)
  })
  it('두 줄 남으면 이항 전이: 둘 다 0에서 시작', () => {
    const [p] = thresholdPlans(o, [0, 0], [20, 30], [0.1])
    // E1 = 30/0.1 = 300, E2 = (20 + 2·0.1·0.9·E1) / (1 − 0.81)
    expect(p.cost).toBeCloseTo((20 + 0.18 * 300) / 0.19)
    expect(p.gain).toBeCloseTo(10)
  })
})
