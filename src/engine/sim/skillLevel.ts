// 모든 스킬 레벨 +n 이 바이퍼에게 주는 효과 (docs/viper/viper-skills.json, mapleidleindex 비공식)
// - 기본 공격 스킬 계수: 곡선 21 비율
// - 상시 패시브(크확·공속·공격력%·최소 배율·기본 공격 데미지·최종뎀): 곡선 22 증가분
// ponytail: 버프(어썰트 모드·바이퍼지션·윈드 부스터)·조건부 패시브는 가동률 몰라 뺌. 넣으려면 로테이션 시뮬레이션
import data from '../../../docs/viper/viper-skills.json'
import { DEFAULT_JOB, curve as lf, jobData } from './jobData'
import { optionOf } from './statCode'

type Op = { Type: string; Values?: unknown[]; ValueLevelFactors?: number[]; EnableCondition?: string; State?: string }
type Skill = { SkillIndex: number; tags?: string[]; Operations?: (Op | null)[] }
const F = data.factorCurves as unknown as Record<string, (number | null)[]>
const SPEND = data.enhance.assumedFullySpentFormula as Record<string, { levelOffset: number; multiplier: number; cap: number }>
const SKILLS = Object.values(data.skills as unknown as Record<string, Skill>)
const f = (curve: number, lv: number) => F[curve]?.[Math.min(lv, 1000)] ?? 1000
const jobOf = (id: number) => Math.floor(id / 1000) % 10 // 111010 → 1차

/**
 * 레벨에 맞춰 스킬 포인트를 다 찍었다고 가정한 차수별 스킬 레벨 (0 = 아직 전직 전).
 * 레벨업마다 3포인트 → (레벨 − 전직 레벨) × 3 (2026-12-15 인게임 확인: 112레벨 4차 36. 기본 1레벨을 더해 37로 보던 것)
 */
export function jobLevel(charLevel: number, job: number) {
  const s = SPEND[job]
  if (!s || charLevel <= s.levelOffset) return 0
  return Math.min(s.cap, (charLevel - s.levelOffset) * s.multiplier)
}

/** 현재 스킬 레벨(+extra)에서 n 더 올렸을 때 (levels = 차수별 실제 레벨): 기본 공격 계수 배율, 패시브 스탯 증가(화면 % 단위). only = 그 차수만 (차수별 스킬 레벨) */
export function allSkillEffect(charLevel: number, n: number, extra = 0, only?: number, job = DEFAULT_JOB, levels?: number[]) {
  // levels = 차수별 실제 스킬 레벨(강화 레벨·차수별 추가 포함). 없으면 레벨로 추정 (직접 넣은 강화 레벨을 무시하던 것, A17)
  const lv = (job: number) => (levels?.[job - 1] ?? jobLevel(charLevel, job)) + extra
  if (job !== DEFAULT_JOB) {
    // 바이퍼 외: Codex statWindow의 시작 상시 패시브 (레벨 곡선 있는 것)
    const deltas: Record<string, number> = {}
    for (const w of jobData(job).statWindow) {
      const step = w.s != null ? Math.floor(w.s / 1000) % 10 : 0
      if (w.cat !== '시작 상시' || w.col == null || w.s == null || step < 1 || !jobLevel(charLevel, step) || (only && step !== only)) continue
      const stat = w.type === 'ModStat' ? w.stat : w.type === 'ModStatR' && w.stat === 'Attack' ? 'AttackR' : null
      const d = stat && optionOf(stat, w.raw * (lf(w.col, lv(step) + n) - lf(w.col, lv(step))) / 1000 / 10, 0, 0)
      if (d) deltas[d[0]] = (deltas[d[0]] ?? 0) + d[1]
    }
    return { coef: 1, deltas, levels: [1, 2, 3, 4].map(lv) }
  }
  const top = [4, 3, 2, 1].find(j => jobLevel(charLevel, j) > 0) ?? 1
  const base = SKILLS.find(s => jobOf(s.SkillIndex) === top && s.tags?.includes('baseAttack'))
  const curve = base?.Operations?.find(o => o?.ValueLevelFactors)?.ValueLevelFactors?.[1] ?? 21
  const coef = f(curve, lv(top) + n) / f(curve, lv(top))
  const deltas: Record<string, number> = {}
  for (const s of SKILLS) {
    const job = jobOf(s.SkillIndex)
    if (!s.tags?.includes('staticPassive') || !jobLevel(charLevel, job) || (only && job !== only)) continue
    for (const o of s.Operations ?? []) {
      if (!o?.ValueLevelFactors || o.EnableCondition || !o.Values) continue
      // ModStatR은 Attack(공격력 %)만
      const stat = o.Type === 'ModStat' ? String(o.Values[0]) : o.Type === 'ModStatR' && o.Values[0] === 'Attack' ? 'AttackR' : null
      const [i, c] = o.ValueLevelFactors
      const d = stat && optionOf(stat, Number(o.Values[i]) * (f(c, lv(job) + n) - f(c, lv(job))) / 1000 / 10, 0, 0)
      if (d) deltas[d[0]] = (deltas[d[0]] ?? 0) + d[1]
    }
  }
  return { coef, deltas, levels: [1, 2, 3, 4].map(lv) }
}
