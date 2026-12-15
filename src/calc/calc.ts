// 화면을 멈추게 하던 무거운 계산 (워커 src/calc/calc.worker.ts에서 돌림, 화면은 src/calc/useCalc.ts)
import { needed } from '../engine/sim/bossPlan'
import { applyOption, type OptionKey } from '../engine/sim/damage'
import { jobData, statName } from '../engine/sim/jobData'
import { simTotal } from '../engine/sim/sim'
import { bestStage, bestSubDelays, bestSummon, recommendCompanions, recommendRelics, needMul, spread, verdict, type Combo } from './combo'
import { optimizePlan } from './optimize'
import { activeId, findPreset, type StatsData, type StoreData } from '../state/store'
import { bossWorth, mpInput, targetStage, type CustomTarget } from './worth'

/** 헤더: 깰 수 있는 최고 챕터 보스, 다음 보스 진행도 */
export function summaryOf(s: StoreData) {
  const { best, next } = bestStage(s)
  const v = next ? verdict(bestSummon(s, next, undefined).w) : null // 보스 탭과 같은 추천 소환 시점
  return { best, next, done: v?.done ?? 0, ok: !!bossWorth(s).sim }
}

// 클리어에 필요한 양을 볼 스탯: [키, 이름, 최대, 단위]
const NEEDS: [OptionKey | 'attackSpeed' | 'allSkillLevel', string, number, string][] = [
  ['finalDamage', '최종 데미지', 2000, '%'], ['bossDamage', '보스 데미지', 5000, '%'], ['damage', '데미지', 5000, '%'],
  ['damageAmp', '데미지 증폭', 2000, '%'], ['critDamage', '크리티컬 데미지', 5000, '%'], ['skillDamage', '스킬 데미지', 5000, '%'],
  ['mainStatPctLine', 'STR %', 5000, '%'], ['piercePower', '방어 관통', 100, '%'], ['attackSpeed', '공격 속도', 150, '%'], ['allSkillLevel', '모든 스킬 레벨', 200, ''],
]

export interface BossArgs { store: StoreData; stage: string; custom?: CustomTarget; relicId: string; summonPick: number | null; job: string }

/** 보스 탭의 무거운 부분: 추천 소환 시점, 오차 범위, MP 차이, 최고 챕터, 칸별 기여, 클리어 필요량 */
export function bossExtras({ store, stage, custom, relicId, summonPick, job }: BossArgs) {
  const bestAt = bestSummon(store, stage, custom, relicId).at
  const summonAt = summonPick ?? bestAt ?? undefined
  // 현상수배: 서브 동료별 소환 시점도 (메인 시점이 정해진 뒤)
  const subDelays = custom?.guild === 'wolf' && bestAt != null ? bestSubDelays(store, stage, custom, relicId, summonAt) : undefined
  if (subDelays) custom = { ...custom!, subDelays }
  const bw = bossWorth(store, stage, custom, relicId, summonAt)
  const { sim, bossHp = 0, stats, run } = bw
  const best = bestStage(store, relicId).best
  if (!sim) return { bestAt, subDelays, best, sp: null, mpGain: null, drops: [], needs: [] }
  const sp = spread(store, stage, custom, relicId, summonAt, bw)
  const sd = findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data
  const mpOn = !!sim.mp && !!sd.mp && !sd.mp.off
  // MP: 무한일 때와 물약 한 레벨 올렸을 때 딜 차이
  const mpGain = (() => {
    if (!mpOn) return null
    const at = (m: ReturnType<typeof mpInput> | null) => (run(stats, 0, bw.slots, bw.tgt, undefined, undefined, m).total / sim.total - 1) * 100
    const lv = sd.mp!.potionLv ?? 1
    // 자동 사용 기준: 몇 가지 값 중 딜이 가장 큰 것
    const autos = [50, 70, 80, 90, 99].map(a => ({ a, g: at(mpInput(sd, { auto: a })) })).sort((x, y) => y.g - x.g)
    // MP 부족이 (거의) 없어지는 최대 MP: 500 단위 이분 탐색
    const free = at(null), base = mpInput(sd)
    let lo = base.max, hi = base.max + 30000
    if (free >= 0.1 && free - at({ ...base, max: hi }) < 0.1) {
      while (hi - lo > 500) { const mid = Math.round((lo + hi) / 2 / 500) * 500; if (free - at({ ...base, max: mid }) < 0.1) hi = mid; else lo = mid }
    } else hi = 0
    return { free, needMax: hi || null, up: lv < 30 ? at(mpInput(sd, { potionLv: lv + 1 })) : null, auto: autos[0].g >= 0.01 ? autos[0] : null }
  })()
  // 지금 칸별: 빼면 얼마나 줄어드나
  const drops = bw.slots.map(id => ({ id, d: (run(stats, 0, bw.slots.filter(x => x !== id)).total / sim.total - 1) * 100 }))
  // 필요량: 실제 판정으로 구한 필요 딜 배율 × 지금 총 피해 (모든 타격이 같은 비율로 오른다고 봄, B01)
  const nm = needMul(bw), effHp = nm != null && Number.isFinite(nm) && sim.total > 0 ? sim.total * nm : bossHp // 0 딜·한계 넘으면 보스 HP로 (B22 NaN)
  // MP 반영 중이면 최대 MP·초당 회복도 (MP 부족이 메워지면 더 안 올라서 이것만으로는 불가가 흔함)
  const mpNeeds = () => {
    if (!mpOn) return []
    const m = mpInput(sd), at = (x: typeof m) => run(stats, 0, bw.slots, bw.tgt, undefined, undefined, x).total
    const free = run(stats, 0, bw.slots, bw.tgt, undefined, undefined, null).total
    const row = (label: string, f: (d: number) => number, max: number, step: number) => {
      const v = needed(f, effHp, max, step)
      // 못 깨면: MP 부족이 거의 다 메워지는 양과 그때 딜
      const cap = v == null ? needed(f, free * 0.999, max, step) : null
      return { label, unit: '', v, note: cap != null ? `+${cap.toLocaleString()}까지 올리면 딜 +${((f(cap) / sim.total - 1) * 100).toFixed(1)}% (그 이상은 효과 없음)` : undefined }
    }
    return [row('최대 MP', d => at({ ...m, max: m.max + d }), 30000, 100), row('초당 MP 회복', d => at({ ...m, regen: m.regen + d }), 3000, 10)]
  }
  const needs = !bossHp || verdict(bw)?.kill != null ? [] : NEEDS.map(([key, label0, max, unit]) => {
    const label = key === 'mainStatPctLine' ? `${statName(jobData(job).main)} %` : label0
    const f = key === 'attackSpeed' ? (d: number) => run(applyOption(stats, 'attackSpeed', d)).total
      : key === 'allSkillLevel' ? (d: number) => sim.total * (1 + bw.gain('allSkillLevel', Math.round(d)) / 100)
        : (d: number) => simTotal(sim.groups, applyOption(stats, key, d), bw.tgt, bw.curve)
    return { label, unit, v: needed(f, effHp, key === 'attackSpeed' ? (stats.attackSpeed < 150 ? 150 : 0) : max), note: undefined as string | undefined }
  }).concat(mpNeeds())
  return { bestAt, subDelays, best, sp, mpGain, drops, needs }
}

/** 홈: 목표 보스 판정(추천 소환 시점) + 지금 가장 효율 좋은 옵션 한 줄 3개 */
function homeOf(store: StoreData) {
  const stage = targetStage(store)
  const { w, at } = bestSummon(store, stage, undefined)
  if (!w.sim) return null
  const sim = w.sim
  // 도전 전 체크: 운 범위(보스 탭 판정 괄호와 같은 spread), 추천 소환 시각, 70초 경계 스킬
  const luck = spread(store, stage, undefined, activeId(store, 'relic'), at ?? undefined, w)?.luck ?? null
  const edge = (sim.edge ?? []).map(e => ({ name: sim.bySkill.find(b => b.sid === e.sid)?.name ?? String(e.sid), at: e.at, late: e.late }))
  const v = verdict(w)
  const mul = needMul(w)
  return { stage, kill: v?.kill ?? null, done: v?.done ?? 0, need: v?.kill == null && mul != null && Number.isFinite(mul) ? mul - 1 : null, luck, at, edge, timeMs: w.timeMs }
}

export interface ComboArgs { kind: 'relic' | 'comp'; store: StoreData; stage: string; custom?: CustomTarget; relicId: string; summonAt?: number; auto?: boolean }
/** 유물 또는 동료 조합 추천 (보스 탭 ComboCard, 따로 계산: 하나만 궁금하면 그것만 기다리게). 화면엔 조합·판정 숫자만 넘김 (시뮬 결과 객체는 함수가 있어 못 넘김) */
function comboOf({ kind, store, stage, custom, relicId, summonAt, auto }: ComboArgs) {
  const c: Combo = (kind === 'relic' ? recommendRelics : recommendCompanions)(store, stage, custom, relicId, summonAt, auto)
  const v = verdict(c.w)
  return { ov: c.ov, at: c.at, total: c.w.sim?.total ?? 0, score: c.s, kill: v?.kill ?? null, done: v ? v.done : null }
}

export const CALC = { summary: summaryOf, boss: bossExtras, optimize: optimizePlan, combo: comboOf, home: homeOf }
export type CalcKind = keyof typeof CALC
