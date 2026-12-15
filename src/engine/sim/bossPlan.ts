// 보스 클리어 계획: 스킬 세팅 추천(언덕 오르기) + 클리어에 필요한 스탯 양. 시뮬 함수만 받아서 콘텐츠와 무관
/** to = 옮기거나 넣는 자리(0부터) */
export type Move = { kind: 'remove' | 'add' | 'move' | 'replace' | 'swap'; a: number; b?: number; to?: number; gain: number }

/**
 * 지금 순서(slots)에서 한 수씩 바꿔 딜이 가장 많이 오르는 쪽으로 반복: 빼기 / 넣기(아무 자리) / 바꾸기 / 아무 자리로 옮기기 / 두 칸 맞바꾸기.
 * ponytail: 국소 최적. 전 조합(12칸 순열)은 너무 많아 안 봄
 */
/** deadline(performance.now() 기준 ms)을 넘기면 그때까지 찾은 것으로 끝냄 */
export function optimizeSlots(total: (slots: number[]) => number, start: number[], pool: number[], maxSlots = 12, minGain = 0.01, deadline = Infinity) {
  let cur = [...start], best = total(cur)
  const moves: Move[] = []
  for (let round = 0; round < 60 && performance.now() < deadline; round++) {
    const outside = pool.filter(id => !cur.includes(id))
    const cands: [Move, number[]][] = []
    cur.forEach((a, i) => {
      cands.push([{ kind: 'remove', a, gain: 0 }, cur.filter((_, j) => j !== i)])
      outside.forEach(b => cands.push([{ kind: 'replace', a, b, gain: 0 }, cur.map((x, j) => j === i ? b : x)]))
      const rest = cur.filter((_, j) => j !== i)
      for (let to = 0; to < cur.length; to++) if (to !== i) cands.push([{ kind: 'move', a, to, gain: 0 }, [...rest.slice(0, to), a, ...rest.slice(to)]])
      for (let j = i + 2; j < cur.length; j++) cands.push([{ kind: 'swap', a, b: cur[j], gain: 0 }, cur.map((x, k) => k === i ? cur[j] : k === j ? a : x)]) // 붙은 두 칸은 옮기기와 같아서 뺌
    })
    if (cur.length < maxSlots) outside.forEach(b => { for (let to = 0; to <= cur.length; to++) cands.push([{ kind: 'add', a: b, to, gain: 0 }, [...cur.slice(0, to), b, ...cur.slice(to)]]) })
    let pick: [Move, number[], number] | null = null
    for (const [m, s] of cands) { if (performance.now() > deadline) break; const v = total(s); if (!pick || v > pick[2]) pick = [m, s, v] }
    if (!pick || pick[2] <= best * (1 + minGain)) break
    moves.push({ ...pick[0], gain: (pick[2] / best - 1) * 100 })
    cur = pick[1]; best = pick[2]
  }
  return { slots: cur, total: best, moves }
}

/** total(delta)가 target 이상이 되는 가장 작은 delta (max까지 못 가면 null). total은 delta에 대해 증가한다고 가정 */
export function needed(total: (delta: number) => number, target: number, max: number, step = 1) {
  if (total(0) >= target) return 0
  if (total(max) < target) return null
  let lo = 0, hi = max
  for (let i = 0; i < 40 && hi - lo > step / 10; i++) { const mid = (lo + hi) / 2; if (total(mid) >= target) hi = mid; else lo = mid }
  const c = Math.floor(hi / step) * step
  return total(c) >= target ? c : c + step
}
