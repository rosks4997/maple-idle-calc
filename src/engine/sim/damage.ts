// 공식 가이드 1.3 기본 전투 공식 (docs/calc-notes.md). UI와 독립: 보스 시뮬·PvP가 같이 사용.
// 입력 % 값은 게임 화면 표시값 그대로(30% → 30). 내부에서 1000분율 대신 소수로 변환.
import accTable from '../../../data/accuracy.json'

export interface Stats {
  attack: number          // 공격력 (스탯창 최종값)
  attackFlat: number      // 공격력 상세 '+' (고정값 합). 0이면 상세 정보 없음으로 간주
  attackPct: number       // 공격력 상세 '%'
  mainStat: number        // STR (바이퍼, 스탯창 최종값)
  mainStatPct: number     // STR 상세 '%'
  subStat: number         // DEX
  damage: number          // 데미지 %
  damageAmp: number       // 데미지 증폭 %
  bossDamage: number      // 보스 몬스터 데미지 %
  normalDamage: number    // 일반 몬스터 데미지 %
  skillDamage: number     // 스킬 데미지 %
  baseAttackDamage: number // 기본 공격 데미지 %
  critChance: number      // 크리티컬 확률 %
  critDamage: number      // 크리티컬 데미지 % (기본 30)
  minDamageRatio: number  // 최소 데미지 배율 % (기본 65)
  maxDamageRatio: number  // 최대 데미지 배율 % (기본 100)
  statusDamage: number    // 상태이상 데미지 %
  finalDamage: number     // 최종 데미지 % (스탯창 합산값)
  piercePower: number     // 방어 관통력 %
  attackSpeed: number     // 공격 속도 %
  accuracy: number        // 명중
  coolSec?: number        // 스킬 재사용 대기시간 감소 (초, 고정)
  coolPct?: number        // 스킬 재사용 대기시간 감소 %
}

export const DEFAULT_STATS: Stats = {
  attack: 0, attackFlat: 0, attackPct: 0, mainStat: 0, mainStatPct: 0, subStat: 0, statusDamage: 0, damage: 0, damageAmp: 0, bossDamage: 0, normalDamage: 0,
  skillDamage: 0, baseAttackDamage: 0, critChance: 0, critDamage: 30, minDamageRatio: 65,
  maxDamageRatio: 100, finalDamage: 0, piercePower: 0, attackSpeed: 0, accuracy: 0,
}

export interface Target {
  defense: number
  evasion: number
  isBoss: boolean
  statusAfflicted?: boolean // 기절 등 상태이상 중이면 상태이상 데미지 적용
}

export interface HitKind {
  isSkill: boolean          // 스킬 데미지 vs 기본 공격 데미지
  skipsAccuracy?: boolean   // 명중 판정 생략 공격
}

/** 회피 − 명중 차이(0~100)별 회피 확률(0~1). 공식: 100일 때 70%, 이후 70% 고정, 증가폭 감소. */
export type AvoidCurve = (gap: number) => number

export const tableAvoidCurve = (byGap: number[], scale = 1000): AvoidCurve =>
  gap => (byGap[gap] ?? byGap[byGap.length - 1]) / scale
/** 클라 회피표 (data/accuracy.json, Codex 정리). 예전 근사식은 차이 10에서 +3.3%p 틀렸음 (B31) */
export const defaultAvoidCurve: AvoidCurve = tableAvoidCurve(accTable.avoidChanceByGap)

export function avoidChance(accuracy: number, evasion: number, curve: AvoidCurve = defaultAvoidCurve): number {
  const gap = Math.min(100, Math.max(0, Math.floor(evasion - accuracy)))
  return gap === 0 ? 0 : curve(gap)
}

/** 체감 누적: 상한(cap)에 가까울수록 같은 수치의 실제 증가량이 줄어듦. 공식 가이드 1.1. */
export function stackDiminishing(current: number, add: number, cap: number): number {
  return Math.min(cap, current + (cap - current) * (add / cap))
}

/** 스킬 계수 1(100%) 기준, 크리·최소최대·명중을 기댓값으로 반영한 1타 피해. */
export function expectedHit(s: Stats, t: Target, kind: HitKind, curve?: AvoidCurve): number {
  const pct = (v: number) => v / 100
  const defense = t.defense * (1 - Math.min(pct(s.piercePower), 1))
  const defenseFactor = t.defense === 0 ? 1 : 5000 / (defense + 6000)
  const statProp = s.mainStat / 10000 + s.subStat / 40000 // 주스탯 100당 1%, 부스탯 400당 1%
  const crit = 1 + Math.min(Math.max(pct(s.critChance), 0), 1) * pct(s.critDamage)
  const minR = Math.min(s.minDamageRatio, s.maxDamageRatio)
  const range = pct(minR + s.maxDamageRatio) / 2
  const hit = kind.skipsAccuracy ? 1 : 1 - avoidChance(s.accuracy, t.evasion, curve)
  return s.attack * defenseFactor
    * (1 + pct(s.damage)) * (1 + pct(s.damageAmp))
    * (1 + pct(t.isBoss ? s.bossDamage : s.normalDamage))
    * (1 + pct(kind.isSkill ? s.skillDamage : s.baseAttackDamage))
    * (1 + statProp) * crit * range * (t.statusAfflicted ? 1 + pct(s.statusDamage) : 1)
    * (1 + pct(s.finalDamage)) * hit
}

// 쿨감 %도 체감 누적 (상한 100, docs/calc-notes.md 누적 방식 · guild-content.md 마스터리 81: 20% + 10% = 28%)
const CAPS: Partial<Record<keyof Stats, number>> = { piercePower: 100, attackSpeed: 150, coolPct: 100 }

/** 옵션 한 줄 종류: 스탯 키(합산) + 공격력 % 줄 + 주스탯 % 줄. */
export type OptionKey = keyof Stats | 'attackPctLine' | 'mainStatPctLine' | 'attackFlatLine'

/**
 * 옵션 한 줄을 더한 스탯. 능력치 사전 '합 + 배율':
 * STR 최종 = STR 고정 × (1+STR%), 공격력 최종 = (공격력 고정 + STR + DEX/4 …) × (1+공격력%) × 스킬 배율.
 * → 상세값(attackFlat, attackPct, mainStatPct)이 있으면 비율로 정확히, 없으면 근사.
 */
export function applyOption(s: Stats, key: OptionKey, delta: number): Stats {
  const n = { ...s }
  // 고정 공격력이 바뀌면 상세 고정값도 같이 (안 하면 빼고 더하기·연속 적용에서 비율이 틀어짐, A01)
  const addAttackFlat = (flat: number) => {
    n.attack *= n.attackFlat > 0 ? 1 + flat / n.attackFlat : 1 + flat / Math.max(n.attack, 1)
    if (n.attackFlat > 0) n.attackFlat += flat
  }
  const addStr = (str: number) => { n.mainStat += str; addAttackFlat(str) }
  if (key === 'attackPctLine') {
    n.attackPct += delta
    n.attack *= (1 + n.attackPct / 100) / (1 + s.attackPct / 100)
  } else if (key === 'attackFlatLine') {
    addAttackFlat(delta) // 공격력 +N (주문서 등): 고정값이라 공격력 %를 받음
  } else if (key === 'mainStatPctLine') {
    n.mainStatPct += delta
    addStr(s.mainStat / (1 + s.mainStatPct / 100) * delta / 100)
  } else if (key === 'mainStat') {
    addStr(delta * (1 + s.mainStatPct / 100)) // 고정 STR 옵션도 STR %를 받음
  } else if (key === 'subStat') {
    n.subStat += delta
    addAttackFlat(delta * 0.25)
  } else if (key === 'finalDamage') {
    // 최종 데미지는 효과마다 독립 곱연산 (AccumMultCalculator). 음수 = 그 효과 하나를 빼기(나누기)
    const f = delta >= 0 ? 1 + delta / 100 : 1 / (1 - delta / 100)
    n.finalDamage = ((1 + s.finalDamage / 100) * f - 1) * 100
  } else {
    const cap = CAPS[key]
    // 상한 스탯(공속·방관): 음수 = 그 옵션 하나를 빼기 (stackDiminishing의 역연산)
    const x = s[key] ?? 0
    n[key] = !cap ? x + delta : delta >= 0 ? stackDiminishing(x, delta, cap) : (x + delta) / (1 + delta / cap)
  }
  return n
}

/** 옵션 한 줄을 더했을 때 1타 기대 피해 증가율(%). */
export function marginalGain(s: Stats, key: OptionKey, delta: number, t: Target, kind: HitKind, curve?: AvoidCurve): number {
  const base = expectedHit(s, t, kind, curve)
  return base === 0 ? 0 : (expectedHit(applyOption(s, key, delta), t, kind, curve) / base - 1) * 100
}
