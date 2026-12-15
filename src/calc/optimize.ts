// 보스 탭 '추천 세팅 계산' (워커에서 돌림: src/calc/calc.ts, src/calc/useCalc.ts)
import { optimizeSlots } from '../engine/sim/bossPlan'
import { DEFAULT_JOB, MOVE_ONLY, jobData } from '../engine/sim/jobData'
import { score, verdictBest } from './combo'
import { activeId, findPreset, SKILL_SLOTS, type SkillPreset, type StoreData } from '../state/store'
import { bossWorth, type CustomTarget } from './worth'

export interface PlanArgs { store: StoreData; stage: string; custom?: CustomTarget; relicId: string; bestAt: number | null | undefined; summonAt?: number; pool: number[]; job: string; from?: number[] }
/** slots = 찾은 순서(고정 칸 뺌), full = 프리셋 12칸 (고정 칸은 원래 자리) */
export type Plan = ReturnType<typeof optimizeSlots> & { at?: number; base: number; full: (number | null)[] }

/**
 * 추천 세팅: 스킬 순서와 동료 소환 시점이 얽혀 있어(소환 순간 버프를 물려받음) 소환 시점 여러 개로 돌려 가장 좋은 값으로 비교.
 * 한 수씩 바꾸기는 출발 순서에 따라 다른 곳에서 멈춰서, 지금 순서 + 같은 스킬을 다르게 늘어놓은 순서에서 출발해 가장 좋은 것.
 * 출발점들로 오른 뒤 남은 시간엔 지금까지 가장 좋은 순서를 조금 흔들어(칸 2~3개 맞바꾸기·바꾸기) 다시 오르기를 반복 (국소 최적 탈출).
 * ponytail: 찾을 땐 10초(바이퍼 외 20초) 간격 소환 시점, 마지막 비교만 2초 간격. 전체 10초(폰은 그만큼 덜 찾음),
 * 다시 누르면 from(직전 추천)에서 이어서 찾음
 * 기본 공격·이동기(어드밴스드 대쉬·텔레포트, 보스 딜 없음)는 프리셋의 원래 칸에 고정하고 찾기에서 뺌
 */
export function optimizePlan({ store, stage, custom, relicId, bestAt, summonAt, pool, job, from }: PlanArgs): Plan {
  const bw = bossWorth(store, stage, custom, relicId, summonAt)
  const FIX = new Set([10000, ...jobData(job).base, ...MOVE_ONLY])
  const fixed = bw.slots.filter(id => FIX.has(id)), free = (sl: number[]) => sl.filter(id => !FIX.has(id))
  const raw = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill')).data.slots ?? []
  const full = (sl: number[]) => {
    const out = Array.from({ length: SKILL_SLOTS }, (_, i) => raw[i] && fixed.includes(raw[i]!.id) ? raw[i]!.id : null), rest = [...sl]
    return out.map(x => x ?? rest.shift() ?? null)
  }
  pool = free(pool)
  const first = custom?.summonAt ?? 6000 // 길드: 동료 첫 준비(토벌 12초)부터 (A13)
  const grid = (step: number) => bestAt == null ? [summonAt] : Array.from({ length: Math.max(1, Math.ceil((bw.timeMs - first - 2000) / step)) }, (_, i) => first + i * step)
  const wsOf = (step: number) => grid(step).map(at => [at, bossWorth(store, stage, custom, relicId, at)] as const)
  const other = job !== DEFAULT_JOB
  const coarse = wsOf(other ? 20000 : 10000), fine = wsOf(2000)
  // 길드는 실제 점수(처치마다 시간 연장·구슬·단계 방어)로 (A14). 챕터는 실제 판정(보호막·회복)을 피해 단위로:
  // 못 잡으면 깎은 HP, 잡으면 HP × 제한시간/처치시간 (총딜만 보면 보호막 뒤 실패하는 순서를 고르던 것, B20)
  const tot = (w: typeof bw, sl: number[]) => {
    const sim = w.run(w.stats, 0, [...fixed, ...sl])
    if (custom?.guild) return score({ ...w, sim })
    const v = verdictBest({ ...w, sim }) // 무한 도전: 위상 중 고점 (combo.ts verdictBest)
    return !v || !w.bossHp ? sim.total : v.kill != null ? w.bossHp * w.timeMs / 1000 / Math.max(v.kill, 0.001) : v.done * w.bossHp
  }
  const memo = new Map<string, number>()
  const f = (sl: number[]) => { const k = sl.join(); let v = memo.get(k); if (v == null) memo.set(k, v = Math.max(...coarse.map(([, w]) => tot(w, sl)))); return v }
  let seed = from ? Date.now() % 2147483646 + 1 : 1
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const shuffle = (a: number[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
  // 바이퍼 외: 빈 칸이 많으면 배운 액티브로 채운 데서 출발 (하나씩 넣는 탐색은 너무 오래 걸림)
  const N = SKILL_SLOTS - fixed.length, cur = free(bw.slots)
  const start = other ? [...cur, ...pool.filter(id => !cur.includes(id))].slice(0, N) : cur
  const set = [...start].sort((a, b) => a - b)
  const t0 = performance.now(), BUDGET = 10000, CLIMB = 0.4 // 앞 40%는 출발점들, 나머지는 흔들어 다시 오르기
  const starts = from ? [free(from), shuffle(free(from))] : [start, [...set].reverse(), set, shuffle(set)]
  const climbs = starts.map((st, i) => optimizeSlots(f, st, pool, N, 0.0005, t0 + (i + 1) * BUDGET * CLIMB / starts.length))
  // 흔들기: 지금까지 가장 좋은 순서에서 무작위로 2~3수 (맞바꾸기 또는 밖 스킬로 바꾸기)
  const kick = (sl: number[]) => {
    const b = [...sl], outside = pool.filter(id => !b.includes(id))
    for (let k = 0, n = 2 + Math.floor(rnd() * 2); k < n && b.length > 1; k++) {
      const i = Math.floor(rnd() * b.length)
      if (outside.length && rnd() < 0.3) { const o = outside.splice(Math.floor(rnd() * outside.length), 1)[0]; outside.push(b[i]); b[i] = o }
      else { const j = Math.floor(rnd() * b.length); [b[i], b[j]] = [b[j], b[i]] }
    }
    return b
  }
  let top = climbs.reduce((a, b) => b.total > a.total ? b : a)
  while (performance.now() < t0 + BUDGET) {
    const c = optimizeSlots(f, kick(top.slots), pool, N, 0.0005, Math.min(t0 + BUDGET, performance.now() + 1500))
    if (c.total > top.total * 1.00001) top = { ...c, moves: [] }
  }
  const runs = [...climbs, top]
    .map(r => { const best = fine.map(([at, w]) => [at, tot(w, r.slots)] as const).reduce((a, b) => b[1] > a[1] ? b : a); return { ...r, total: best[1], at: best[0] } })
  const r = runs.reduce((a, b) => b.total > a.total * 1.0001 ? b : a)
  const base = Math.max(...fine.map(([, w]) => tot(w, cur))) // 지금 순서도 같은 기준·같은 소환 간격으로 (화면 비교용)
  return { ...r, base, full: full(r.slots), moves: !from && r === runs[0] && start === cur ? r.moves : [] }
}
