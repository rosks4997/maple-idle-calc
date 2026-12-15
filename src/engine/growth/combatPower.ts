// 인게임 전투력 (공식 계산식: docs/official/01-전투시스템.md 3.1, 클라이언트 combatPowerStatWeights와 같음)
// 수치는 계산식 단위: % 능력치는 1000분율(화면 % × 10), 명중·회피·HP 등은 그대로
import type { Stats } from '../sim/damage'
import { DEFAULT_JOB, curve, jobData, masteryMods } from '../sim/jobData'

/** 전투력용 능력치 (버프·동료 지속, 쿨감, 회피, 최대 MP는 보스 시뮬에도 씀). % 는 화면 값 그대로 */
export interface PowerExtra {
  maxHp?: number; defense?: number; maxMp?: number; avoid?: number; statDamage?: number; critResist?: number
  damageTaken?: number; buffDuration?: number; summonDuration?: number; coolSec?: number; coolPct?: number
  targets?: number; debuffResist?: number; debuffIgnore?: number
  /** 게임 화면의 전투력 (억). 있으면 실투력 = 이 값 ÷ 뻥 비율 */
  shown?: number
}

const MAIN = [[12, 15, 19, 22, 26], [32, 37, 42, 47, 52, 56], [62, 66, 71, 76, 80, 84, 88, 92, 96], [102, 106, 111, 116, 120, 124, 128, 132, 136]]
const SUB = [[21, 24], [39, 44, 49, 54], [68, 73, 78, 82, 90, 94], [98, 104, 108, 113, 118, 122, 126, 130, 134, 138]]

/**
 * 전투력. junk=false면 '실투력': 보스 잡는 데 의미 없는 항목(HP·방어력·MP·회피·크리 저항·일반 몬스터 데미지·
 * 받는 피해 감소·디버프 내성·기본 공격 대상 수)을 빼고 같은 식으로 계산
 * skill = 추가 스킬 레벨 [1차, 2차, 3차, 4차, 모든 스킬], masteryLv = 이 레벨까지 마스터리 습득
 */
export function combatPower(s: Stats, x: PowerExtra, skill: number[], masteryLv: number, junk = true) {
  const k = (v = 0) => v * 10 // 화면 % → 1000분율
  const j = (v = 0) => junk ? v : 0
  const hp = j(x.maxHp), def = j(x.defense), mp = junk ? x.maxMp ?? 500 : 500
  const f = (sum: number) => 1 + sum / 1e6
  const learned = (lv: number[]) => lv.filter(l => l <= masteryLv).length
  let p = (s.attack * 4 + hp * 0.1 + def * 0.2)
    * f(hp * 0.9 + def * 20 + (mp - 500) * 10)
    * f(k(s.damage) * 700)
    * f(k(s.attackSpeed) * 700)
    * f(k(s.critChance) * 350 + (k(s.critDamage) - 300) * 550 + k(j(x.critResist)) * 350)
    * f((k(s.maxDamageRatio) - 1000) * 350 + (k(s.minDamageRatio) - 650) * 350)
    * f(s.accuracy * 2800 + j(x.avoid) * 800)
    * f(k(j(s.normalDamage)) * 350 + k(s.bossDamage) * 350)
    * f(k(s.statusDamage) * 350)
    * f(k(s.skillDamage) * 300 + k(s.baseAttackDamage) * 500)
    * f(k(s.piercePower) * 1000)
    * f((skill[0] ?? 0) * 500 + (skill[1] ?? 0) * 1000 + (skill[2] ?? 0) * 2500 + (skill[3] ?? 0) * 4500 + (skill[4] ?? 0) * 7000)
    * f(k(x.buffDuration) * 250)
    * f(k(x.summonDuration) * 250)
    * f((x.coolSec ?? 0) * 25 + k(x.coolPct) * 250)
    * f(j(x.targets) * 30000)
    * f(k(j(x.damageTaken)) * 200)
    * f(k(x.statDamage) * 700)
    * f(k(s.finalDamage) * 700)
    * f(k(s.damageAmp) * 700)
    * f(j(x.debuffResist) * 300 + j(x.debuffIgnore) * 300) // 디버프 내성은 % 아닌 그대로의 수 (StatTypeTable unit=value)
  for (let i = 0; i < 4; i++) p *= f(learned(MAIN[i]) * 80000) * f(learned(SUB[i]) * 25000)
  return p
}

/** 게임식 표기: 9조 3995억 / 2억 9518만 */
export function powerText(n: number) {
  const a = Math.floor(n / 1e12), b = Math.floor(n % 1e12 / 1e8), c = Math.floor(n % 1e8 / 1e4)
  return a ? `${a}조 ${b}억` : b ? `${b}억 ${c}만` : Math.round(n).toLocaleString()
}

/** 패시브 OnStart 값 (raw, 10 = 1%p): 기본값 × 계수22(실효 레벨) 절사 + 마스터리 추가 */
const passive = (base: number, lv: number, add = 0) => lv > 0 ? Math.trunc(base * curve(22, lv) / 1000) + add : 0

/**
 * 스탯창 값 → 전투력 계산 입력 (docs/stat-window-vs-power.md, Codex 정리).
 * 스탯창엔 직업 패시브·마스터리 실행 효과·유물(고대의 책·헬레나의 장갑) 상시 효과가 더해져 있는데 전투력은 이걸 빼고 계산.
 * lv = 1~4차 실효 스킬 레벨 (투자 + 차수 추가 + 모든 스킬), relic = 스탯창에 든 유물 각성 (없으면 -1)
 * ponytail: 럭키 다이스·육각 목걸이 등 발동 효과는 스탯 볼 때 꺼져 있었다고 봄 (켜져 있었으면 ~1% 높게 나옴)
 */
export function powerInput(s: Stats, x: PowerExtra, lv: number[], masteryLv: number, relic: { book: number; glove: number }, job = DEFAULT_JOB): [Stats, PowerExtra] {
  if (job !== DEFAULT_JOB) return powerInputJob(s, x, lv, masteryLv, relic, job)
  const [l1, l2, l3] = lv, m = (req: number, add: number) => masteryLv >= req ? add : 0
  const r = (v: number) => v * 10, p = (raw: number) => raw / 10 // 화면 % ↔ raw
  const atkR = passive(120, l2) + passive(200, l3, m(90, 50)) + m(49, 50) // 112050·113061(+110185)·110095(HP 50% 이상)
  const book = relic.book >= 0 ? { cc: 100 + 20 * relic.book, cd: Math.trunc(r(s.critChance) * (300 + 60 * relic.book) / 1000) } : { cc: 0, cd: 0 }
  const glove = relic.glove >= 0 ? { as: 80 + 16 * relic.glove, max: Math.trunc(r(s.attackSpeed) * (250 + 50 * relic.glove) / 1000) } : { as: 0, max: 0 }
  const asMul = [passive(60, l1, m(24, 50)), passive(50, l2, m(44, 70)), glove.as].reduce((a, v) => a * (1 - v / 1500), 1)
  const tough = passive(100, l3)
  return [{
    ...s,
    attack: s.attack / (1 + atkR / 1000),
    critChance: s.critChance - p(passive(50, l1) + book.cc),
    critDamage: s.critDamage - p(m(21, 50) + book.cd),
    attackSpeed: p(1500 - (1500 - r(s.attackSpeed)) / asMul),
    baseAttackDamage: s.baseAttackDamage - p(passive(100, l2)),
    statusDamage: Math.max(0, s.statusDamage - p(passive(150, l3))),
    minDamageRatio: s.minDamageRatio - p(passive(150, l2)),
    maxDamageRatio: s.maxDamageRatio - p(glove.max),
    finalDamage: p((1000 + r(s.finalDamage)) / (1 + passive(80, l3) / 1000) - 1000),
  }, { ...x, damageTaken: x.damageTaken == null ? undefined : p(1000 - (1000 - r(x.damageTaken)) / (1 - tough / 1000)) }]
}

/**
 * 바이퍼 외 직업: Codex statWindow에서 스탯창에 든 패시브(시작 상시·시작 조건)를 빼는 같은 방식. 미검증.
 * ponytail: HP·방어력 비례(동적 식) 패시브는 못 뺌
 */
function powerInputJob(s: Stats, x: PowerExtra, lv: number[], masteryLv: number, relic: { book: number; glove: number }, job: string): [Stats, PowerExtra] {
  const D = jobData(job)
  const r = (v: number) => v * 10, p = (raw: number) => raw / 10
  const reqOf = new Map(D.masteries.map(m => [m.id, m.req]))
  const { valAdd } = masteryMods(D.masteries.filter(m => m.req <= masteryLv).map(m => m.ops))
  const sum: Record<string, number> = {}, asMul: number[] = [], fdMul: number[] = []
  for (const w of D.statWindow) {
    if (w.cat !== '시작 상시' && w.cat !== '시작 조건·재계산') continue
    if (w.m != null && (reqOf.get(w.m) ?? 999) > masteryLv) continue // 마스터리 효과는 연구했을 때만
    if (w.by != null && (reqOf.get(w.by) ?? 999) > masteryLv) continue
    const step = w.s != null && w.m == null ? Math.floor(w.s / 1000) % 10 : 0
    const l = step ? lv[step - 1] ?? 0 : 1
    if (!l || typeof w.raw !== 'number') continue
    const v = (w.col != null ? Math.trunc(w.raw * curve(w.col, l) / 1000) : w.raw) + (valAdd[`${w.s}:${w.op}:1`] ?? 0)
    const key = w.type === 'ModStatR' ? (w.stat === 'Attack' ? 'AttackR' : '') : w.stat
    if (key === 'AttackSpeed') asMul.push(v)
    else if (key === 'FinalDamage') fdMul.push(v)
    else if (key) sum[key] = (sum[key] ?? 0) + v
  }
  const book = relic.book >= 0 ? { cc: 100 + 20 * relic.book, cd: Math.trunc(r(s.critChance) * (300 + 60 * relic.book) / 1000) } : { cc: 0, cd: 0 }
  const glove = relic.glove >= 0 ? { as: 80 + 16 * relic.glove, max: Math.trunc(r(s.attackSpeed) * (250 + 50 * relic.glove) / 1000) } : { as: 0, max: 0 }
  const as = [...asMul, glove.as].reduce((a, v) => a * (1 - v / 1500), 1)
  const g = (k: string) => sum[k] ?? 0
  return [{
    ...s,
    attack: s.attack / (1 + g('AttackR') / 1000),
    critChance: s.critChance - p(g('CriticalChance') + book.cc),
    critDamage: s.critDamage - p(g('CriticalPower') + book.cd),
    attackSpeed: p(1500 - (1500 - r(s.attackSpeed)) / as),
    baseAttackDamage: s.baseAttackDamage - p(g('BaseAttackPower')),
    skillDamage: s.skillDamage - p(g('SkillPower')),
    statusDamage: Math.max(0, s.statusDamage - p(g('StatusDamage'))),
    minDamageRatio: s.minDamageRatio - p(g('MinDamageRatio')),
    maxDamageRatio: s.maxDamageRatio - p(g('MaxDamageRatio') + glove.max),
    finalDamage: p((1000 + r(s.finalDamage)) / fdMul.reduce((a, v) => a * (1 + v / 1000), 1) - 1000),
  }, { ...x, damageTaken: x.damageTaken == null ? undefined : p(1000 - (1000 - r(x.damageTaken)) / (1 - g('Toughness') / 1000)) }]
}
