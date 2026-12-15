// 잠재 큐브 계산. 세 줄은 독립이라고 가정 (줄별 확률만 공시·검증됨, docs/gear-data.md)
export interface W { w: number; p: number }

const merge = (xs: W[]) => {
  const m = new Map<number, number>()
  for (const { w, p } of xs) { const k = Math.round(w * 1e6) / 1e6; m.set(k, (m.get(k) ?? 0) + p) }
  return [...m].map(([w, p]) => ({ w, p }))
}

/** 줄별 (가치, 확률) → 세 줄 합 분포 */
export function sumDist(lines: W[][]): W[] {
  return lines.reduce<W[]>((acc, l) => merge(acc.flatMap(a => merge(l).map(b => ({ w: a.w + b.w, p: a.p * b.p })))), [{ w: 0, p: 1 }])
}

/** 현재 합 cur 대비 한 번 돌렸을 때: 더 좋을 확률, 기억하기로 좋은 것만 남길 때 1회 기대 상승,
 *  상위 top 목표(나올 때까지 돌림)의 기준·평균 횟수·기대 상승 */
export function cubeOutlook(dist: W[], cur: number, top: number) {
  const eps = 1e-9
  const pBetter = dist.filter(d => d.w > cur + eps).reduce((t, d) => t + d.p, 0)
  const keepGain = dist.reduce((t, d) => t + d.p * Math.max(d.w - cur, 0), 0)
  const atLeast = dist.filter(d => d.w >= cur - eps).reduce((t, d) => t + d.p, 0) // 현재가 상위 몇 %
  const desc = [...dist].sort((a, b) => b.w - a.w)
  let q = 0, sum = 0, t = desc[0]?.w ?? 0
  for (const d of desc) { q += d.p; sum += d.p * d.w; t = d.w; if (q >= top - eps) break }
  return { pBetter, keepGain, atLeast, t, q, tries: q > 0 ? 1 / q : Infinity, gain: q > 0 ? sum / q - cur : 0 }
}
