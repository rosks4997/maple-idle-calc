import { describe, expect, it } from 'vitest'
import type { Scroll, ScrollData } from './scrollJourney'
import { RESET, finishFixed, solveScrolls } from './scrollOptimizer'

const data: ScrollData = {
  rules: { slotBonus: Array(10).fill(0), membershipBonus: 0, guildBonus: [0], guildLevelRequired: 0, save: {}, load: {} },
  scrolls: [],
}
const scroll = (id: number, baseP: number): Scroll => ({
  id, name: `${id}`, icon: '', kind: 'trace', grade: '', viewLevel: null, requireLevel: null, baseP, onlySlots: [], costs: {}, effects: {},
})

describe('solveScrolls', () => {
  it('확정 성공이면 목표만큼만 쓰고 초기화 없음', () => {
    const s = solveScrolls({ data, candidates: [{ scroll: scroll(1, 1), cost: 10, outcomes: [{ units: 1, p: 1 }] }], resetCost: 50, target: 3 })!
    expect(s.cost).toBeCloseTo(30)
    expect(s.expect(() => 0, 1)).toBeCloseTo(0) // 초기화 횟수
  })

  it('10칸 모두 성공해야 하면 실패 즉시 초기화, 기대 비용은 해석해와 같음', () => {
    const p = 0.5, c = 1, r = 2
    const s = solveScrolls({ data, candidates: [{ scroll: scroll(1, p), cost: c, outcomes: [{ units: 1, p: 1 }] }], resetCost: r, target: 10 })!
    // 한 번의 도전: 실패까지 기대 사용 수 = Σ_{j<10} p^j, 성공 확률 p^10
    const uses = (1 - p ** 10) / (1 - p)
    const exact = (uses * c + (1 - p ** 10) * r) / p ** 10
    expect(s.cost).toBeCloseTo(exact, 3)
    expect(s.actionAt(1, 0)).toBe(RESET)
  })

  it('강제 규칙을 걸면 최적보다 싸질 수 없음', () => {
    const cands = [
      { scroll: scroll(1, 0.7), cost: 10, outcomes: [{ units: 1, p: 1 }] },
      { scroll: scroll(2, 0.15), cost: 18, outcomes: [{ units: 4, p: 1 }] },
    ]
    const best = solveScrolls({ data, candidates: cands, resetCost: 1, target: 12 })!
    const forced = solveScrolls({ data, candidates: cands, resetCost: 1, target: 12, force: i => (i < 5 ? [1] : undefined) })!
    expect(forced.cost).toBeGreaterThanOrEqual(best.cost - 1e-6)
  })
})

describe('finishFixed', () => {
  it('남은 칸 기대 가치 = Σ p·가치, 비용은 전부 사용', () => {
    const c = { scroll: { ...scroll(1, 0.5), costs: { MAGIC_SCROLL: 10 } }, cost: 10, outcomes: [{ units: 2, p: 1 }] }
    const r = finishFixed(data, Array(10).fill(c), 7, 4)
    expect(r.mean).toBeCloseTo(4 + 3 * 0.5 * 2)
    expect(r.costs.MAGIC_SCROLL).toBe(30)
    expect(r.atLeast(10)).toBeCloseTo(0.125)
  })
})

describe('riskAt', () => {
  it('모두 성공해야 하는 목표: 남은 칸 전부 성공 못 하면 초기화', () => {
    const s = solveScrolls({ data, candidates: [{ scroll: scroll(1, 0.5), cost: 1, outcomes: [{ units: 1, p: 1 }] }], resetCost: 1, target: 10 })!
    expect(s.riskAt(8, 8)).toBeCloseTo(0.75) // 남은 2칸 모두 성공 확률 0.25
    expect(s.riskAt(0, 0)).toBeCloseTo(1 - 0.5 ** 10)
  })
})
