// 어빌리티(용사의 힘) 변환 분석. 한 번 변환하면 잠기지 않은 줄마다 같은 분포(레벨별)로 새로 뽑힘.

export interface Outcome { key: string; value: number; p: number } // p: 0~1
export interface LineInfo { worth: number; pBetter: number }

/** 줄별 가치와 '다시 뽑으면 더 좋게 나올 확률', 새 줄 평균 가치 */
export function analyzeAbility(outcomes: Outcome[], worth: (key: string, value: number) => number, current: ({ key: string; value: number } | null)[]) {
  const outs = outcomes.map(o => ({ worth: worth(o.key, o.value), p: o.p }))
  const mean = outs.reduce((t, o) => t + o.worth * o.p, 0)
  const lines: (LineInfo | null)[] = current.map(l => {
    if (!l) return null
    const w = worth(l.key, l.value)
    return { worth: w, pBetter: outs.filter(o => o.worth > w + 1e-12).reduce((t, o) => t + o.p, 0) }
  })
  return { outs, mean, lines }
}

export interface Plan {
  top: number       // 기준 = 새 줄 기준 상위 몇 %
  t: number         // 기준 가치. 이 이상이면 잠금
  q: number         // 새 줄 하나가 기준 이상일 확률
  lock: number[]    // 지금 잠글 줄
  cost: number      // 남은 줄이 모두 기준 이상이 될 때까지 기대 훈장
  tries: number     // 기대 변환 횟수
  gain: number      // 끝났을 때 가치 합 − 지금 가치 합 (기댓값)
}

/**
 * 기준 정책: 기준 이상인 줄은 잠그고 나머지를 돌림. 새로 기준 이상이 나오면 그 줄도 잠금. 전부 기준 이상이면 끝.
 * 상태 = 잠기지 않은 줄 수 m. 한 번 돌리면 m줄이 각각 q로 기준을 넘음 (이항분포). costs[k] = k줄 잠금 시 1회 비용.
 */
export function thresholdPlans(outs: { worth: number; p: number }[], current: number[], costs: number[], tops: number[]): Plan[] {
  const sorted = [...outs].sort((a, b) => b.worth - a.worth)
  const n = current.length
  return tops.flatMap(top => {
    // 누적 확률이 top에 닿는 가치를 기준으로
    let acc = 0, t = sorted.at(-1)?.worth ?? 0
    for (const o of sorted) { acc += o.p; if (acc >= top - 1e-9) { t = o.worth; break } }
    if (t <= 0) return []
    const hit = sorted.filter(o => o.worth >= t)
    const q = hit.reduce((s, o) => s + o.p, 0)
    const meanHit = hit.reduce((s, o) => s + o.p * o.worth, 0) / q
    const lock = current.flatMap((w, i) => w >= t ? [i] : [])
    const m0 = n - lock.length
    // E[m] = (c(m) + Σ_{x≥1} B(m,x) E[m−x]) / (1 − (1−q)^m),  T[m]도 같은 식에 c=1
    const choose = (a: number, b: number) => { let r = 1; for (let i = 1; i <= b; i++) r = r * (a - b + i) / i; return r }
    const E = [0], T = [0]
    for (let m = 1; m <= m0; m++) {
      let e = costs[n - m] ?? costs.at(-1) ?? 0, tr = 1
      for (let x = 1; x <= m; x++) {
        const b = choose(m, x) * q ** x * (1 - q) ** (m - x)
        e += b * E[m - x]; tr += b * T[m - x]
      }
      const stay = 1 - (1 - q) ** m
      E.push(e / stay); T.push(tr / stay)
    }
    const now = current.reduce((s, w) => s + w, 0)
    const after = lock.reduce((s, i) => s + current[i], 0) + m0 * meanHit
    return [{ top, t, q, lock, cost: E[m0], tries: T[m0], gain: after - now }]
  })
}
