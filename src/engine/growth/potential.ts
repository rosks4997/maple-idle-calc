// 잠재 큐브 계산. 세 줄은 독립이라고 가정 (줄별 확률만 공시·검증됨, docs/gear-data.md)
export interface W { w: number; p: number }

const merge = (xs: W[]) => {
  const m = new Map<number, number>()
  // 부동소수 잡음만 묶음 (1e-9). 6자리로 줄마다 반올림하면 세 줄 합이 최대 1.5e-6 어긋나 비교 여유(1e-6)를 넘음 (Codex 2차 ⑧)
  for (const { w, p } of xs) { const k = Math.round(w * 1e9) / 1e9; m.set(k, (m.get(k) ?? 0) + p) }
  return [...m].map(([w, p]) => ({ w, p }))
}

/** 줄별 (가치, 확률) → 세 줄 합 분포 */
export function sumDist(lines: W[][]): W[] {
  return lines.reduce<W[]>((acc, l) => merge(acc.flatMap(a => merge(l).map(b => ({ w: a.w + b.w, p: a.p * b.p })))), [{ w: 0, p: 1 }])
}

/** 현재 합 cur 대비 한 번 돌렸을 때: 더 좋을 확률, 기억하기로 좋은 것만 남길 때 1회 기대 상승,
 *  상위 top 목표(나올 때까지 돌림)의 기준·평균 횟수·기대 상승 */
export function cubeOutlook(dist: W[], cur: number, top: number) {
  const eps = 1e-6 // 같은 결과를 계산 순서 차이로 개선이라 세지 않을 여유 (분포가 6자리로 반올림돼 들어와도: 8.955224 vs 8.9552238…, Codex 점검 ⑦)
  const pBetter = dist.filter(d => d.w > cur + eps).reduce((t, d) => t + d.p, 0)
  const keepGain = dist.reduce((t, d) => t + d.p * Math.max(d.w - cur, 0), 0)
  const atLeast = dist.filter(d => d.w >= cur - eps).reduce((t, d) => t + d.p, 0) // 현재가 상위 몇 %
  const desc = [...dist].sort((a, b) => b.w - a.w)
  let q = 0, sum = 0, t = desc[0]?.w ?? 0
  for (const d of desc) { q += d.p; sum += d.p * d.w; t = d.w; if (q >= top - eps) break }
  // 지금이 이미 기준(t) 이상이면 목표 달성 → 상승 0. 안 그러면 상위 10% 안(6.6%)인데도 '상위 10% 평균 - 지금'이 +로 나와
  // 다시 돌리라고 했음 (기준~지금 사이로 떨어져 약해질 수 있는데, 위쪽 꼬리가 두꺼우면 평균만 높아서)
  return { pBetter, keepGain, atLeast, t, q, tries: q > 0 ? 1 / q : Infinity, gain: q > 0 && cur < t - eps ? sum / q - cur : 0 }
}

/** 기억하기로 k번 돌렸을 때 기대값 E[max(cur, X1..Xk)] (나쁜 결과는 버리고 좋은 것만 남김) */
export function keepValue(dist: W[], cur: number, k: number) {
  let F = 0, prev = 0, e = 0
  for (const d of [...dist].sort((a, b) => a.w - b.w)) { F += d.p; const Fk = F ** k; e += Math.max(d.w, cur) * (Fk - prev); prev = Fk }
  return e + cur * (1 - prev) // 확률 합 오차 몫
}

export interface KeepCand { id: string; kind: 'pot' | 'add'; dist: W[]; cur: number }
/**
 * 가진 큐브·메모리얼 스크롤로 기억하기 돌리기 계획: 한 번씩, 다음 1회 기대 상승이 가장 큰 곳에 씀 (부위마다 기대 상승이 줄어들어서 이 순서가 최선).
 * mode 'gain'이면 같음 (기억하기는 1회 = 큐브 1개라 효율 = 오르는 폭). 기억하기 1회 = 큐브 1 + 메모리얼 1 (gear-options.json keepCost)
 * ponytail: 등급 업(확률·보장 횟수)은 안 셈, 메모리얼 없이 남는 큐브는 화면의 목표 방식 순서로. 5000회에서 끊음
 */
export function planKeep(cands: KeepCand[], cubes: Record<'pot' | 'add', number>, memorial: number) {
  const n = new Map(cands.map(c => [c.id, 0])), ev = new Map(cands.map(c => [c.id, c.cur]))
  const next = new Map(cands.map(c => [c.id, keepValue(c.dist, c.cur, 1)]))
  const left = { ...cubes }
  let mem = memorial
  for (let it = 0; mem > 0 && it < 5000; it++) {
    let best: KeepCand | null = null, bg = 1e-9
    for (const c of cands) if (left[c.kind] > 0) { const g = next.get(c.id)! - ev.get(c.id)!; if (g > bg) { bg = g; best = c } }
    if (!best) break
    const k = n.get(best.id)! + 1
    n.set(best.id, k); ev.set(best.id, next.get(best.id)!); next.set(best.id, keepValue(best.dist, best.cur, k + 1))
    left[best.kind]--; mem--
  }
  return { rolls: n, gain: cands.reduce((t, c) => t + ev.get(c.id)! - c.cur, 0), gainOf: ev, left, memLeft: mem }
}
