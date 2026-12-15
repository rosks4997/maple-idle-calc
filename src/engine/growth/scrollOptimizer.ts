// 주문서 강화 최적 전략: 상태 = (사용한 칸 수, 누적 가치). 매 칸마다 "어떤 주문서를 쓸지 / 초기화할지"를 골라
// 목표 가치까지의 기대 비용을 최소화한다. 초기화하면 처음 상태로 돌아가므로 기대 비용 C가 자기 자신을 포함한다
// (갱신 방정식). C를 이분 탐색으로 푼다: C = sweep(C).
import { successChance, type Scroll, type ScrollData } from './scrollJourney'

export interface Candidate {
  scroll: Scroll
  /** 최적화에 쓰는 1장 비용 (흔적 환산) */
  cost: number
  /** 성공 시 가치(단위 정수)와 그 확률. 보통 하나, 알쏭달쏭처럼 수치가 갈리면 여러 개 */
  outcomes: { units: number; p: number }[]
}

export interface SolveInput {
  data: ScrollData
  candidates: Candidate[]
  resetCost: number
  target: number // 목표 누적 가치 (단위)
  guildLevel?: number
  membership?: boolean
  /** 강제 규칙: 'reset'이면 초기화만, 배열이면 그 후보 인덱스만 허용 (흔한 방식 비교용) */
  force?: (slot: number, units: number) => 'reset' | number[] | undefined
}

export const RESET = -1

export interface Solution {
  /** 처음부터 목표까지 기대 비용 (흔적 환산) */
  cost: number
  slots: number
  target: number
  /** 상태별 기대 남은 비용 / 최적 행동 (후보 인덱스, RESET) */
  costAt: (slot: number, units: number) => number
  actionAt: (slot: number, units: number) => number
  /** 정책을 따를 때 목표까지 기대 합계. per(k) = 후보 k 1회 사용 시 더할 값, reset = 초기화 1회 값 */
  expect: (per: (k: number) => number, reset: number) => number
  /** 이 상태의 장비가 목표 전에 초기화될 확률 (이번 장비 한정) */
  riskAt: (slot: number, units: number) => number
}

export function solveScrolls(inp: SolveInput): Solution | null {
  const n = inp.data.rules.slotBonus.length
  const T = inp.target
  const W = T + 1
  const K = inp.candidates.length
  // p[i*K+k] = 칸 i+1에서 후보 k 성공 확률, 못 쓰면 NaN
  const p = new Float64Array(n * K).fill(NaN)
  for (let i = 0; i < n; i++) inp.candidates.forEach((c, k) => {
    try { p[i * K + k] = successChance(inp.data, c.scroll, i + 1, inp.guildLevel ?? 0, inp.membership ?? false) } catch { /* 칸 제한 */ }
  })
  const E = new Float64Array((n + 1) * W)
  const act = new Int32Array((n + 1) * W)
  const at = (i: number, a: number) => i * W + Math.min(a, T)

  const sweep = (C: number) => {
    for (let a = 0; a < T; a++) { E[at(n, a)] = inp.resetCost + C; act[at(n, a)] = RESET }
    for (let i = n; i >= 0; i--) { E[at(i, T)] = 0; act[at(i, T)] = RESET }
    for (let i = n - 1; i >= 0; i--) {
      for (let a = 0; a < T; a++) {
        const rule = inp.force?.(i, a)
        const start = i === 0 && a === 0
        let best = start ? Infinity : inp.resetCost + C
        let bestK = RESET
        if (rule !== 'reset' || start) {
          for (let k = 0; k < K; k++) {
            const pk = p[i * K + k]
            if (Number.isNaN(pk) || (Array.isArray(rule) && !rule.includes(k))) continue
            const c = inp.candidates[k]
            let v = c.cost + (1 - pk) * E[at(i + 1, a)]
            for (const o of c.outcomes) v += pk * o.p * E[at(i + 1, a + o.units)]
            if (v < best) { best = v; bestK = k }
          }
        }
        E[at(i, a)] = best
        act[at(i, a)] = bestK
      }
    }
    return E[at(0, 0)]
  }

  // sweep(C) - C는 C에 대해 감소 (기울기 = 초기화로 돌아갈 확률 < 1). 근을 이분 탐색.
  let lo = 0
  let hi = 1000
  while (sweep(hi) > hi) { hi *= 4; if (hi > 1e13) return null }
  for (let it = 0; it < 100 && hi - lo > 1e-9 * hi; it++) {
    const mid = (lo + hi) / 2
    if (sweep(mid) > mid) lo = mid; else hi = mid
  }
  const C = hi
  sweep(C)

  // 정책 고정 후 합계: U0 = A + B·U0 → A, B를 두 번 평가해서 구함
  const expect = (per: (k: number) => number, reset: number) => {
    const U = new Float64Array((n + 1) * W)
    const pass = (U0: number) => {
      evalInto(U, per, reset, U0)
      return U[at(0, 0)]
    }
    const A = pass(0)
    const B = pass(1) - A
    return A / (1 - B)
  }
  // 정책 고정 평가: U(상태) = 목표까지 per 합 (+ 초기화 시 reset + U0)
  function evalInto(U: Float64Array, per: (k: number) => number, reset: number, U0: number) {
    for (let i = n; i >= 0; i--) for (let a = 0; a <= T; a++) {
      const idx = at(i, a)
      if (a >= T) { U[idx] = 0; continue }
      const k = act[idx]
      if (k === RESET || i === n) { U[idx] = reset + U0; continue }
      const pk = p[i * K + k]
      let v = per(k) + (1 - pk) * U[at(i + 1, a)]
      for (const o of inp.candidates[k].outcomes) v += pk * o.p * U[at(i + 1, a + o.units)]
      U[idx] = v
    }
  }
  const risk = new Float64Array((n + 1) * W)
  evalInto(risk, () => 0, 1, 0)

  return {
    cost: C, slots: n, target: T, expect,
    riskAt: (i, a) => (a >= T ? 0 : risk[at(i, a)]),
    costAt: (i, a) => (a >= T ? 0 : E[at(i, a)]),
    actionAt: (i, a) => (a >= T ? RESET : act[at(i, a)]),
  }
}

/** 주문서 효과의 성공 1회 가치 분포. 스탯마다 수치가 따로 정해짐 (알쏭달쏭: 공격력 4단계 + 증폭 1단계 실제 확인) */
export function scrollOutcomes(s: Scroll, gain: (stat: string, amount: number) => number): { value: number; p: number }[] {
  const amount = (stat: string, raw: number) => (stat === 'AttackPower2' ? raw / 10 : raw)
  const m = Object.entries(s.effects).reduce((acc, [stat, l]) => {
    const next = new Map<number, number>()
    for (const [v, p] of acc) for (const o of l) {
      const k = Math.round((v + gain(stat, amount(stat, o.raw))) * 1e9) / 1e9
      next.set(k, (next.get(k) ?? 0) + p * o.p)
    }
    return next
  }, new Map([[0, 1]]))
  return [...m].map(([value, p]) => ({ value, p })).sort((a, b) => a.value - b.value)
}

/**
 * 초기화 없이 남은 칸을 정해진 주문서로 끝까지 쓸 때 최종 가치 분포와 비용.
 * plan[i] = 칸 i+1에 쓸 후보 (fromSlot 이전 칸은 무시, null이면 안 씀)
 */
export function finishFixed(data: ScrollData, plan: (Candidate | null)[], fromSlot: number, units: number,
  guildLevel = 0, membership = false) {
  let dist = new Map([[units, 1]])
  const costs: Record<string, number> = {}
  for (let i = fromSlot; i < plan.length; i++) {
    const c = plan[i]
    if (!c) continue
    const p = successChance(data, c.scroll, i + 1, guildLevel, membership)
    for (const [k, v] of Object.entries(c.scroll.costs)) costs[k] = (costs[k] ?? 0) + v
    const next = new Map<number, number>()
    const add = (u: number, q: number) => next.set(u, (next.get(u) ?? 0) + q)
    for (const [u, q] of dist) {
      add(u, q * (1 - p))
      for (const o of c.outcomes) add(u + o.units, q * p * o.p)
    }
    dist = next
  }
  const mean = [...dist].reduce((t, [u, q]) => t + u * q, 0)
  const atLeast = (T: number) => [...dist].reduce((t, [u, q]) => t + (u >= T ? q : 0), 0)
  return { dist, mean, costs, atLeast }
}
