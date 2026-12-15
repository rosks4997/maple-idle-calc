// 바이퍼 보스전 딜 시뮬레이터. 자료·규칙: docs/viper-combat.md (클라이언트 1.19.0, Codex 정리)
// 스탯창 값에 이미 든 것(상시 패시브, 스탯 마스터리)은 다시 넣지 않음. 시뮬은 '언제 무엇을 몇 % 계수로 때리고 그때 어떤 버프가 있나'만 만듦.
// 결과는 상태별 묶음(groups)이라, 스탯만 바뀌면 묶음 × 1타 기대 피해로 바로 다시 계산 (공속·스킬 레벨이 바뀌면 다시 시뮬).
import combat from '../data/viper-combat.json'
import mpData from '../data/viper-mp-calc.json'
import { SUMMON_AT, SUMMON_COOL, companionHits, companionName, inheritRatio, type CompBuff } from './companionSim'
import { applyOption, avoidChance, expectedHit, type AvoidCurve, type OptionKey, type Stats, type Target } from './damage'
import { DEFAULT_JOB, MOVE_ONLY, addState, cutCool, at, extendBuff, jobData, masteryMods, type Iv, type Op } from './jobs'
import { jobHooks } from './jobSim'
import { avgStacks, bottle, relicClock, type RelicFx } from './relic'
import { optionOf } from './statCode'

interface Dmg { operationNo: number; coefficientRawLv1: number; damageFlag: string; hits: number; levelFactorColumn: number | null; delayMs: number; queueDelayMs: number[]; modStats: { stat: string; valueRaw: number }[] }
interface Sk { id: number; name: string; heroSkill: { RequireLevel?: number } | null; levelSourceSkillId: number; coolTimeMs: number | null; durationMs: number | null; ticksMs: number[]; initialMinCoolTimeMs: number | null; damage: Dmg[] }
interface Mastery { id: number; requireCharacterLevel: number; operations: Op[] | null; statData: unknown }
const C = combat as unknown as { skills: Record<string, Sk>; masteries: Mastery[]; levelFactorCurves: Record<string, (number | null)[]> }
export const MASTERIES = C.masteries
const SK = (id: number) => C.skills[id]
const F = (col: number | null, lv: number) => (col == null ? 1000 : C.levelFactorCurves[col]?.[Math.max(1, Math.min(lv, 1000))] ?? 1000)
const jobOf = (id: number) => Math.floor(id / 1000) % 10
const BASE_ATTACKS = [114010, 113010, 112010, 111010]
const MPD = mpData as unknown as { factor: number[]; cost: Record<string, [number, number]>; potions: number[][]; potionCoolMs: number; regenBase: number }
/** 스킬 MP 소모 (유효 스킬 레벨 기준, docs/viper-mp.md). 소모 비율·고정 보정 스탯은 아직 없음 */
export const mpCost = (id: number, lv: number) => {
  const c = MPD.cost[id]; if (!c) return 0
  return c[1] ? c[0] : c[0] + Math.trunc(c[0] * ((MPD.factor[Math.max(1, Math.min(lv, 1000))] ?? 1000) - 1000) / 1000)
}
/** MP 물약 회복량 (레벨 1~30, 단계 0~9) */
export const potionAmount = (lv: number, step: number) => MPD.potions[Math.max(1, Math.min(lv, 30)) - 1]?.[Math.max(0, Math.min(step, 9))] ?? 0
export const MP_REGEN_BASE = MPD.regenBase
export const MP_POTION_COOL = MPD.potionCoolMs
/** 동료 버프 → 계산기 옵션. 최종뎀·공속은 시뮬이 따로 처리 */
export const opt = (stat: string, v: number) => stat === 'FinalDamage' || stat === 'AttackSpeed' ? null : optionOf(stat, v, 0, 0)

export interface SimInput {
  /** 첫 행동 시각 ms (시작 위상 평균용, simulateAvg) */
  phaseMs?: number
  /** 직업 (없으면 바이퍼). 바이퍼 외는 자료 해석 시뮬 (engine/jobSim.ts) */
  job?: string
  stats: Stats; target: Target; curve?: AvoidCurve
  charLevel: number
  /** 차수별 기본 스킬 레벨(포인트 투자분) [1차..4차] */
  baseLevels: number[]
  /** 추가 스킬 레벨: 차수별 [1차..4차] + 모든 스킬 */
  bonus: number[]; allBonus: number
  /** 연구한 마스터리 id */
  masteries: Set<number>
  /** 프리셋 순서대로 장착 스킬 (수동도 쿨마다 쓴다고 가정) */
  slots: number[]
  durationMs?: number
  /** 내 버프 지속시간 raw (1000분율, 스탯 87 = 스탯창 % × 10). Buff 상태만 늘어남 (B13) */
  buffRaw?: number
  /** CC 면역 보스 (챕터 보스 전부): 스크류 펀치 기절이 안 걸려 상태이상 데미지 없음 */
  ccImmune?: boolean
  /** 메인 동료 (동료 id, 레벨). 자동 소환 여부와 무관하게 준비되면 바로 소환한다고 봄 */
  companion?: { id: string; level: number; at?: number
    /** 길드 현상수배: 메인 다음 서브가 gapMs 뒤 차례로 직접 참전 (그 뒤 재소환 없음) */
    next?: { id: string; level: number; delay?: number }[]; gapMs?: number } // delay = 준비된 뒤 일부러 늦게 부르는 ms (뒤 동료도 같이 밀림)
  /** 전투 중에만 켜지는 유물 장착 효과 (스탯창에 안 나옴). worth.ts가 유물 문구에서 읽음 */
  relic?: RelicFx
  /** 보스가 버프(Buff 속성, 보호막 제외) 상태인 구간 [시작, 끝] (불타는 용암·천도나무용 명약) */
  bossBuff?: [number, number, number?][]
  /** 천도나무용 명약이 처음 버프(버프인 보호막 포함)를 만난 시각 (없으면 bossBuff 첫 시작) */
  openWeakAt?: number
  /** 보스가 나에게 건 기절·빙결 [시작, 끝]: 그동안 새 시전·기본 공격 못 함 (쿨·버프·동료·날아간 투사체는 그대로, B05) */
  playerCc?: [number, number][]
  /** 보스 HP 50% 미만 구간 (동료 '보스 HP 50% 미만' 조건, worth.ts가 한 번 돌려 clearCheck로 구함: 보호막·회복 포함) */
  bossLow?: [number, number][]
  /** 주면 확률(파이널 어택·동료 발동)을 실제로 굴림 (오차 범위용). 없으면 기대값 */
  rng?: () => number
  /** 주면 MP 추적: 최대 MP, 초당 회복, 물약 회복량, 자동 사용 기준 %(이 미만이면 사용). 시작 MP = 최대 (미확인 가정) */
  mp?: { max: number; regen: number; potion: number; auto: number; coolMs?: number; consume?: number }
}
export interface SimGroup { at?: number; sid: number; base: boolean; boss: number; pierce: number; status: boolean; atk: number; comp?: number; cc?: number; dmgX?: number; def?: number; cyc?: RelicFx['cycle']; tm?: [OptionKey, number][]; w: number }
export interface SimResult { groups: SimGroup[]; casts: Record<number, number>; rate: number; total: number; bySkill: { sid: number; name: string; dmg: number; casts: number }[]; uptime: Record<string, number>; timeline: number[]
  /** 그래프·시퀀스용: 시전 [초 ms, 스킬], 초별 스킬별 딜, 버프·상대 디버프 구간 */
  /** 타격마다 [ms, 피해, 동료면 소환 ms + 1 (내 타격 0)] (보호막·회복·길드 콘텐츠 계산용) */
  hitLog: [number, number, number][]
  /** 내 공격 빈도 (피해 작업 수 / ms, Dot 표시 제외): 유물 '공격 시' 확률 발동용 */
  atkPerMs: number
  events: [number, number][]; perSecond: Record<number, number[]>; bars: { name: string; debuff: boolean; spans: [number, number][] }[]
  /** MP 추적 결과: 처음 모자란 ms, 기본 공격을 못 하고 기다린 ms, 물약 횟수, 최저 MP */
  mp?: { short: number | null; waitMs: number; potions: number; min: number }
  /** 바이퍼 외 직업: 시뮬이 해석 못 한 작업·조건 */
  unsupported?: string[] }
/** 누적 딜이 hp에 닿는 초 (못 닿으면 null) */
export const killTime = (r: SimResult, hp: number) => { const i = r.timeline.findIndex(v => v >= hp); return i < 0 ? null : i + 1 }

// 시뮬 단계: 마스터리 읽기 → 시전 루프(동료 소환 포함, 시간 구간 상태·타격 기록) → 묶기 → 초별·스킬별 정리

type Sv = Iv
/** 시간 구간 상태. 내 쪽(fd·pierce·as·dice·horn·pmods)은 시전 시점, 보스 쪽(weak·stun)은 맞는 시점으로 읽음 */
export interface Track {
  fd: Iv[]; pierce: Iv[]; weak: Iv[]; stun: Iv[]; as: Iv[]; dice: Iv[]; horn: Iv[]
  /** 보스 방어력 증감 % (동료 방깎, 음수) */
  def?: Iv[]
  /** 샤프 아이즈: 크뎀 = 그 순간 최종 크뎀 × v (버프 도중 크뎀이 바뀌면 따라 바뀜) */
  critMul?: Iv[]
  /** 윈드 부스터 최종뎀 구간 (값은 그 순간 공속으로 계산) */
  wb?: Iv[]
  /** 동료가 나에게 거는 그 밖의 스탯 버프 */
  pmods: { s: number; e: number; mods: [OptionKey, number][]; state?: string }[]
  /** 버프 막대 (그래프용) */
  buffs: Record<string, Iv[]>
  stones: { t: number; n: number }[]
  /** [ms, 스킬] 시전 순서, -1 = 동료 소환 */
  events: [number, number][]
}
/** c = 내 쪽 버프를 잡는 시점(시전 순간), t = 맞는 순간 */
export type Hit = { t: number; c: number; sid: number; pct: number; base: boolean; boss: number; dot: boolean }
type Summoned = { s: number; ratio: number; r: ReturnType<typeof companionHits> }

const fdOf = (list: Iv[], t: number) => at(list, t).reduce((m, x) => m * (1 + x.v / 100), 1)
const sumOf = (list: Iv[], t: number) => at(list, t).reduce((s, x) => s + x.v, 0)
const stonesAt = (tr: Track, t: number) => { let n = 0; for (const s of tr.stones) if (s.t <= t) n = s.n; return n }

/**
 * 메인 동료 소환 한 번: 소환 순간의 공속·최종 데미지·방관을 계승, 공격력은 계승률만큼.
 * 보스에게 거는 받는 피해 증가·기절은 내 딜에도, 나에게 거는 버프(공속·최종뎀·크뎀 등)는 내 로테이션에도 적용 → 시전 루프 안에서 부름
 */
function summonCompanion(inp: SimInput, tr: Track, s: number, end: number, rate: number, cp = inp.companion!, pending?: CompBuff[]): Summoned | null {
  const ratio = inheritRatio(cp.id, cp.level, inp.charLevel)
  if (!ratio) return null
  tr.events.push([s, -1]); (tr.buffs['동료 소환'] ??= []).push({ s, e: end, v: 1 })
  const r = companionHits(cp.id, cp.level, s, end, rate, inp.rng, !!inp.ccImmune, inp.buffRaw, { bossBuff: inp.bossBuff, playerCc: inp.playerCc, bossLow: inp.bossLow })
  for (const [a, b, v] of r.weak) tr.weak.push({ s: a, e: b, v })
  for (const [a, b, v] of r.def) (tr.def ??= []).push({ s: a, e: b, v })
  if (!inp.ccImmune) for (const [a, b] of r.stun) tr.stun.push({ s: a, e: b, v: 1 })
  for (const x of r.player) {
    if (x.mpMin != null && pending) { pending.push(x); continue } // MP 조건: 걸리는 순간 MP로 (시전 루프에서)
    addCompBuff(tr, x)
  }
  return { s, ratio: ratio * (1 + (r.stats.AttackR ?? 0) / 100), r }
}
/** 동료가 플레이어에게 거는 버프 하나를 기록 */
function addCompBuff(tr: Track, x: CompBuff) {
  const e = x.e, o = opt(x.stat, x.v) // 전투 끝 넘는 건 읽을 때·그래프에서 자름
  if (x.stat === 'FinalDamage') addState<Sv>(tr.fd, { s: x.s, e, v: x.v, state: x.state })
  else if (x.stat === 'AttackSpeed') addState<Sv>(tr.as, { s: x.s, e, v: x.v * 10, state: x.state })
  else if (o) addState(tr.pmods, { s: x.s, e, mods: [o], state: x.state })
  else return
  addState<Sv>((tr.buffs['동료 버프'] ??= []), { s: x.s, e, v: 1, state: x.state })
}

/** 시전 루프가 직업 쪽에 넘기는 공용 상태 */
export interface Ctx {
  inp: SimInput; T: number; tr: Track; hits: Hit[]; casts: Record<number, number>
  ready: Record<number, number>; coolLen: Record<number, number>
  rateAt: (t: number) => number; buff: (name: string, s: number, e: number) => void
}
/** 직업별 동작: 기본 공격·장착 액티브, 시전 처리 (바이퍼 = viperHooks, 나머지 = jobSim.jobHooks) */
export interface Hooks {
  base: number; actives: number[]; stonePer: number
  can(id: number, t: number): boolean
  /** 시전 시작 t, 공속 배율 r */
  cast(id: number, t: number, r: number): void
  durMs(id: number): number; cost(id: number): number; cool(id: number): number
  end?(): void
  /** 해석 못 한 작업·조건 (미검증 직업) */
  unsupported?: Set<string>
}

function viperHooks({ inp, T, tr, hits, casts, ready, coolLen, buff }: Ctx): Hooks {
  const has = (m: number) => inp.masteries.has(m)
  const learned = (id: number) => (SK(id)?.heroSkill?.RequireLevel ?? 0) <= inp.charLevel
  const lvOf = (id: number) => { const j = jobOf(SK(id)?.levelSourceSkillId ?? id); return j >= 1 && j <= 4 ? inp.baseLevels[j - 1] + inp.bonus[j - 1] + inp.allBonus : 1 }
  const equipped = new Set(inp.slots.filter(learned))
  const { give, hitsAdd, bossAdd, coolAdd, coolMul, durAdd, valAdd, enabled } = masteryMods(C.masteries.filter(m => has(m.id)).map(m => m.operations ?? []))
  const cool = (id: number) => Math.max(0, ((SK(id)?.coolTimeMs ?? 0) + (coolAdd[id] ?? 0)) * (coolMul[id] ?? 1))
  // 버프 지속시간(87): Buff 상태(바이퍼지션·윈드 부스터·민첩한 몸놀림·타임 리프·주사위 2~6)만. 어썰트 모드·서펜트 마크는 아님 (B13)
  const ext = (ms: number) => extendBuff(ms, inp.buffRaw)
  const buffVal = (id: number, raw: number, op: number, col = 21) => (Math.trunc(raw * F(col, lvOf(id)) / 1000) + (valAdd[`${id}:${op}:1`] ?? 0)) / 10 // %
  // 스킬별 최종 데미지 (메이플 용사 114100, 씨 서펜트 강화 II 114070)
  const skillFd: Record<number, number> = {}
  if (learned(114100)) { skillFd[113051] = Math.trunc(600 * F(23, lvOf(114100)) / 1000) / 10; skillFd[113020] = Math.trunc(400 * F(23, lvOf(114100)) / 1000) / 10 }
  if (learned(114070)) skillFd[112034] = Math.trunc(1000 * F(22, lvOf(114070)) / 1000) / 10

  let stoneN = 0, assaultEnd = -1
  const setStones = (t: number, n: number) => { stoneN = n; tr.stones.push({ t, n }) }
  // 럭키 다이스(113060, 패시브): 7초마다 주사위 → 1초 뒤 5초간 공격력 0~5%(곡선 22). 면 평균 기대값으로
  if (learned(113060)) {
    const avg = [0, 10, 20, 30, 40, 50].reduce((a, r) => a + Math.trunc(r * F(22, lvOf(113060)) / 1000), 0) / 6 / 10
    for (let k = 7000; k < T; k += 7000) { tr.dice.push({ s: k + 1000, e: k + 1000 + ext(5000), v: avg }); buff('럭키 다이스', k + 1000, k + 1000 + ext(5000)) } // 1면(0%)만 Buff 아님: 평균 0 기여라 같이 늘려도 기대값 같음
  }

  let faAcc = 0, faReady = 0, burstAcc = 0
  const HR = 1 - avoidChance(inp.stats.accuracy, inp.target.evasion, inp.curve) // 적중 발동은 맞았을 때만 (B07)
  const finalAttack = has(110235) && equipped.has(114030) && learned(114030)
  const addDamage = (sid: number, t: number, base: boolean, c = t) => {
    for (const d of SK(sid)?.damage ?? []) {
      const coef = Math.trunc(d.coefficientRawLv1 * F(d.levelFactorColumn, lvOf(sid)) / 1000) / 10
      const n = d.hits + (hitsAdd[`${sid}:${d.operationNo}`] ?? 0)
      const g = 1 + (give[sid] ?? 0) / 1000
      const when = t + d.delayMs + d.queueDelayMs.reduce((a, b) => a + b, 0) // 두 지연 합산 (미확인 가정)
      if (when >= T) continue
      const dot = d.damageFlag === 'Dot'
      hits.push({ t: when, c, sid, pct: coef * n * g * (1 + (skillFd[sid] ?? 0) / 100), base, boss: (bossAdd[sid] ?? 0), dot })
      // 전함 노틸러스 파이널 어택: 공격(지속 피해 제외)마다 30%, 쿨 1초 → 기대 빈도로 누적
      if (finalAttack && !dot && when >= faReady) { faAcc += inp.rng ? +(inp.rng() < 0.3 * HR) : 0.3 * HR; if (faAcc >= 1) { faAcc -= 1; faReady = when + 1000; addDamage(114031, when, false) } }
    }
  }

  if (equipped.has(114060)) { ready[114060] = SK(114060).initialMinCoolTimeMs ?? 0; coolLen[114060] = ready[114060] }
  if (has(110135) && equipped.has(113030)) setStones(0, 5) // 전투 시작 스톤 5개
  const base = BASE_ATTACKS.find(id => equipped.has(id)) ?? 10000
  const burst = learned(112030)
  return {
    base, actives: inp.slots.filter(id => equipped.has(id) && !BASE_ATTACKS.includes(id) && !MOVE_ONLY.has(id)), stonePer: buffVal(113030, 20, 1),
    can: (id, t) => id !== 113030 || (stoneN >= 5 && t >= assaultEnd),
    durMs: id => SK(id).durationMs ?? 1000, cost: id => mpCost(id, lvOf(id)), cool,
    cast(id, t, r) {
      const tick = t + (SK(id).ticksMs[0] ?? 0) / r
      if (id === base) {
        addDamage(id, tick, true)
        // 씨 서펜트 버스트: 기본 공격 적중 시 (쿨 7초)
        // 회피되면 안 터짐: 맞을 확률을 누적해 1이 될 때 (rng 있으면 굴림)
        if (burst && tick >= (ready[112030] ?? 0) && (burstAcc += inp.rng ? +(inp.rng() < HR) : HR) >= 1 - 1e-9) {
          burstAcc = 0
          ready[112030] = tick + cool(112030)
          casts[112030] = (casts[112030] ?? 0) + 1
          tr.events.push([tick, 112030])
          if (tick < assaultEnd && learned(113050)) addDamage(113051, tick, false)
          else {
            addDamage(learned(114070) ? 112034 : learned(113040) ? 112033 : 112032, tick, false)
            // 스톤 획득(113032)은 어썰트 모드가 아닐 때만 (어썰트 113050을 안 배웠으면 모드 중에도 버스트는 나감)
            if (equipped.has(113030) && stoneN < 5 && tick >= assaultEnd) setStones(tick, Math.min(5, stoneN + 1 + (enabled.has('112031:5') ? 1 : 0)))
          }
        }
      } else if (id === 113030) {
        const len = 10000 + (durAdd[113030] ?? 0)
        assaultEnd = tick + len; setStones(tick, 0)
        tr.fd.push({ s: tick, e: assaultEnd, v: buffVal(113030, 250, 1) }); buff('서펜트 어썰트', tick, assaultEnd)
      } else if (id === 114040) {
        const e = tick + ext(12000)
        tr.fd.push({ s: tick, e, v: buffVal(id, 100, 1) }); tr.pierce.push({ s: tick, e, v: buffVal(id, 50, 2) }); buff('바이퍼지션', tick, e)
      } else if (id === 114050) {
        const add = buffVal(id, 200, 1) * 10
        const e = tick + ext(15000) // 최종뎀 작업은 공속 작업을 감시해 같이 끝남
        tr.as.push({ s: tick, e, v: add }); buff('윈드 부스터', tick, e)
        tr.wb = [...tr.wb ?? [], { s: tick, e, v: 0 }] // 최종뎀 = 공속 × 200/1000: 버프 도중 공속이 바뀌면 따라 바뀜 (사용자 지정)
      } else if (id === 9000) {
        tr.as.push({ s: tick, e: tick + ext(15000), v: 150 }); buff('민첩한 몸놀림', tick, tick + ext(15000))
      } else if (id === 114060) {
        tr.fd.push({ s: tick, e: tick + ext(40000), v: buffVal(id, 150, 4) }); buff('타임 리프', tick, tick + ext(40000))
        const when = tick + 500 // 다른 스킬 쿨을 처음 길이의 절반만큼 줄임
        for (const k of Object.keys(ready).map(Number)) if (k !== 114060 && ready[k] > when) ready[k] = Math.max(when, ready[k] - (coolLen[k] ?? 0) / 2)
      } else {
        addDamage(id, tick, false)
        if (id === 113020 && !inp.ccImmune) tr.stun.push({ s: tick, e: tick + 1800, v: 1 })
        if (id === 114020 && learned(114080)) {
          // 씨 서펜트 인레이지 → 어썰트 마크(받는 피해 증가), 어썰트 모드면 인레이지 투사체
          const d = SK(114080).damage[0], hitT = tick + d.delayMs + d.queueDelayMs.reduce((a, b) => a + b, 0)
          addDamage(114080, tick, false)
          tr.weak.push({ s: hitT, e: hitT + 5000, v: Math.trunc(150 * F(21, lvOf(114080)) / 1000) })
          // 투사체는 적중 0.5초 뒤 생성(CreateProjectile DelayMs 500, B16), 생성 후 1·2·3·4·5초 판정 (Codex 확인). 보스가 범위 안에 계속 있다고 가정
          if (learned(114090) && hitT < assaultEnd) for (let k = 1; k <= 5; k++) addDamage(114091, hitT + 500 + k * 1000, false, tick)
        }
      }
    },
  }
}

/** 시전 루프: 프리셋 순서대로 쿨이 돈 스킬, 없으면 기본 공격. 동료 소환·MP는 공통, 스킬 동작은 직업 쪽(Hooks) */
function rotate(inp: SimInput, T: number) {
  const tr: Track = { fd: [], pierce: [], weak: [], stun: [], as: [], dice: [], horn: [], pmods: [], buffs: {}, stones: [{ t: 0, n: 0 }], events: [] }
  const buff = (name: string, s: number, e: number) => (tr.buffs[name] ??= []).push({ s, e, v: 1 })
  const S0 = Math.max(0, inp.stats.attackSpeed * 10 || 0) // 음수·NaN 공속은 0 (음수면 시간이 거꾸로 가 시뮬이 안 끝남)
  const rateAt = (t: number) => (1000 + at(tr.as, t).reduce((s, x) => s + (1500 - s) * x.v / 1500, Math.min(S0, 1500))) / 1000
  const hits: Hit[] = []
  const casts: Record<number, number> = {}
  const ready: Record<number, number> = {}
  const coolLen: Record<number, number> = {}
  const ctx: Ctx = { inp, T, tr, hits, casts, ready, coolLen, rateAt, buff }
  const J = inp.job && inp.job !== DEFAULT_JOB ? jobHooks(ctx) : viperHooks(ctx)
  const { base, actives } = J
  const cp = inp.companion, rf = inp.relic
  const comps: Summoned[] = []
  const sumDur = 30000 * (rf?.summonMul ?? 1)
  let nextSummon = cp ? cp.at ?? SUMMON_AT : Infinity
  let chain = 0 // 길드 현상수배: 몇 번째 동료
  const summon = (s: number) => {
    const who = chain === 0 ? cp : cp?.next?.[chain - 1]
    const c = who && summonCompanion(inp, tr, s, Math.min(T, s + sumDur), rateAt(s), { ...cp!, ...who }, M ? mpCond : undefined)
    if (!c) { nextSummon = Infinity; return }
    nextSummon = cp?.next ? (chain++ < cp.next.length ? s + (cp.gapMs ?? SUMMON_COOL) + (cp.next[chain - 1].delay ?? 0) : Infinity) : s + SUMMON_COOL
    if (rf?.horn) tr.horn.push({ s, e: s + 100, v: rf.horn.comp }, { s: s + 100, e: s + sumDur, v: rf.horn.self }) // 챕터 보스 2배는 큐 100ms 뒤 교체 (B28)
    comps.push(c)
    mpGains.push(...c.r.mpGain); mpGains.sort((a, b) => a[0] - b[0])
  }
  // MP: 회복은 200ms 틱이지만 연속으로 근사 (ponytail: 틱 단위 차이는 1회 회복량 이하)
  const M = inp.mp
  let mp = M?.max ?? 0, mpT = 0, potReady = 0, pigAcc = 0, pigReady = 0
  const mpCond: CompBuff[] = [] // MP 조건 버프 (비숍: MP 50% 이상일 때 최종뎀) — 걸리는 순간 MP로 판정
  const mpGains: [number, number][] = [] // 동료가 주는 MP 회복 [ms, 최대 MP %] (바이퍼 동료 4초마다 1.5%, 비숍 2초마다 3%)
  const rmp = M && rf?.mp
  const mpOut = M ? { short: null as number | null, waitMs: 0, potions: 0, min: mp } : undefined
  const cost = (id: number) => M ? Math.max(0, Math.trunc(J.cost(id) * (1000 + (M.consume ?? 0) * 10) / 1000)) : 0 // MpConsumeRatio(%)
  const syncMp = (now: number) => {
    if (!M) return
    const tk = rmp?.tick ? Math.floor(now / rmp.tick.every) - Math.floor(mpT / rmp.tick.every) : 0 // 얼음의 영혼석 주기 회복
    const rg = Math.floor(now / 200) - Math.floor(mpT / 200) // 자연 회복은 200ms 틱마다 (docs/viper-mp.md, B30)
    let cg = 0
    while (mpGains.length && mpGains[0][0] <= now) cg += mpGains.shift()![1]
    mp = Math.min(M.max, mp + M.regen * rg / 5 + tk * M.max * (rmp?.tick?.pct ?? 0) / 100 + M.max * cg / 100); mpT = now
    // ponytail: 회복·조건을 now에 몰아서 판정 (사이 시각의 MP는 근사)
    mpCond.sort((a, b) => a.s - b.s)
    while (mpCond.length && mpCond[0].s <= now) { const x = mpCond.shift()!; if (mp * 100 / M.max >= x.mpMin!) addCompBuff(tr, x) }
    if (now >= potReady && Math.min(1000, Math.trunc(mp * 1000 / M.max)) < M.auto * 10) { mp = Math.min(M.max, mp + M.potion); potReady = now + (M.coolMs ?? MPD.potionCoolMs); mpOut!.potions++ }
  }
  let t = inp.phaseMs ?? 0
  while (t < T) {
    while (nextSummon <= t && nextSummon < T) summon(nextSummon)
    const cc = inp.playerCc?.find(([s, e]) => s <= t && t < e)
    if (cc) { t = cc[1]; continue } // ponytail: 걸린 순간 진행 중인 시전은 안 끊음
    syncMp(t)
    const r = rateAt(t)
    const can = (id: number) => (ready[id] ?? 0) <= t && J.can(id, t)
    const sid = actives.find(id => can(id) && cost(id) <= mp)
    if (mpOut && actives.some(id => can(id) && cost(id) > mp)) mpOut.short ??= t // 자동 스킬은 모자라면 건너뛰고 다음 후보
    if (!sid && cost(base) > mp) {
      // 대체 기본 공격(훅 봄버 등)은 MP가 모자라면 그 갱신을 건너뜀 → MP가 찰 때까지 대기
      mpOut!.short ??= t; mpOut!.waitMs += 200; t += 200; continue
    }
    const id = sid ?? base
    const dur = J.durMs(id) / r
    if (M) {
      mp -= cost(id); mpOut!.min = Math.min(mpOut!.min, mp)
      // 돼지의 리본: 공격 시 확률 회복 (쿨). 기대값 누적 (rng 있으면 굴림)
      const oa = rmp?.onAttack
      if (oa && t >= pigReady) { pigAcc += inp.rng ? +(inp.rng() < oa.chance) : oa.chance; if (pigAcc >= 1) { pigAcc -= 1; pigReady = t + oa.cool; mp = Math.min(M.max, mp + M.max * oa.pct / 100) } }
      syncMp(t)
      // 얼음의 영혼석 크뎀: 스탯엔 MP 가득(모든 조건 충족)으로 들어 있어 못 넘는 조건만큼 빼기. 시전 순간 MP로 판정
      const ratio = Math.min(1000, Math.trunc(mp * 1000 / M.max)) / 10
      const drop = (rmp?.crit ?? []).reduce((a, [need, v]) => a + (ratio < need ? v : 0), 0)
      if (drop) tr.pmods.push({ s: t, e: t + dur, mods: [['critDamage', -drop]] })
    }
    casts[id] = (casts[id] ?? 0) + 1
    tr.events.push([t, id])
    if (sid) { const c = cutCool(J.cool(id), inp.stats.coolSec, inp.stats.coolPct); if (c) { ready[id] = t + c; coolLen[id] = c } }
    J.cast(id, t, r)
    t += dur
  }
  while (nextSummon < T) summon(nextSummon)
  J.end?.()
  return { tr, hits, comps, casts, rateAt, rate: rateAt(0), stonePer: J.stonePer, mp: mpOut, unsupported: J.unsupported }
}

/**
 * 묶기: 같은 (스킬, 평타 여부, 보스 추가, 방관 추가, 상태이상, 내 쪽 버프) 끼리 계수 × 최종뎀 배율 합.
 * 유물 전투 효과(육각 중첩·시간 스탯·용암·확률 받는 피해 증가)도 여기서. placed = 타격마다 [ms, 묶음, 몫]
 */
function groupHits(inp: SimInput, T: number, { tr, hits, comps, stonePer, rateAt }: ReturnType<typeof rotate>) {
  const rf = inp.relic
  // 유물 '공격 시' 발동 빈도 = 공격(피해 작업 한 번, Dot 표시 공격 제외) 수. 스킬 시전 수로 세던 것 (투사체·발동 공격이 많은 직업에서 크게 적었음)
  const relic = relicClock(rf, hits.filter(h => !h.dot).length / T, inp.buffRaw)
  const realWeak = [...tr.weak] // 확률 받피증 평균(전투 내내 조금)은 용암 디버프 판정에 안 씀
  const bb = inp.bossBuff ?? [], buffedAt = (t: number) => bb.some(([s, e]) => s <= t && t < e)
  for (const [s, e, v] of relic.weak(T, inp.openWeakAt ?? bb[0]?.[0])) tr.weak.push({ s, e, v })
  // 감정의 물병·헬레나 장갑: 스탯창 공속 기준으로 든 몫을 전투 중 공속(윈드 부스터·민첩한 몸놀림 등) 기준으로 고침
  const asMods = (t: number): [OptionKey, number][] => {
    const a = rf?.asFx, s0 = inp.stats.attackSpeed
    if (!a) return []
    const as = Math.round((rateAt(t) - 1) * 1000) / 10, out: [OptionKey, number][] = []
    if (a.max && as !== s0) out.push(['maxDamageRatio', (as - s0) * a.max])
    const fd = a.fd && (1 + bottle({ attackSpeed: as }, a.fd) / 100) / (1 + bottle({ attackSpeed: s0 }, a.fd) / 100)
    if (fd && fd !== 1) out.push(['finalDamage', (fd - 1) * 100])
    return out
  }
  // 고대의 책: 스탯창엔 스탯창 크확 기준 크뎀이 들어 있음 → 전투 중 더 붙은 크확(동료 버프·유물 시간 스탯 등)만큼 크뎀 추가
  const critMods = (mods: [OptionKey, number][]): [OptionKey, number][] => {
    const c = rf?.critFx ? mods.reduce((a, [k, v]) => k === 'critChance' ? a + v : a, 0) : 0
    return c ? [['critDamage', c * rf!.critFx!]] : []
  }
  const cdOf = (m: [OptionKey, number][]) => m.reduce((a, [k, v]) => k === 'critDamage' ? a + v : a, 0)
  const tmAt = (t: number) => {
    const m0 = [...relic.timedAt(t), ...tr.pmods.filter(x => x.s <= t && t < x.e).flatMap(x => x.mods), ...asMods(t)], m = [...m0, ...critMods(m0)]
    const k = at(tr.critMul ?? [], t).reduce((a, x) => a + x.v, 0)
    return k ? [...m, ['critDamage', k * (inp.stats.critDamage + cdOf(m))] as [OptionKey, number]] : m
  }
  const lavaAt = (t: number) => relic.lava(buffedAt(t), at(realWeak, t).length > 0 || at(tr.stun, t).length > 0 || at(tr.def ?? [], t).length > 0)
  const cyc = rf?.cycle && { ...rf.cycle, ex: rf.pipeCrit ?? 0 }
  // 받는 피해 증가는 걸린 뒤의 타격부터: 같은 시각 = 그걸 건 공격 자신이라 안 받음 (부모 피해 → 자식 상태 순서, B17)
  const wkAt = (t: number) => 1 + tr.weak.reduce((a, x) => x.s < t && t < x.e ? a + x.v : a, 0) / 1000
  // 보스 강인함(받는 피해 감소): 걸린 동안 × (1000 − T) / 1000 (Codex 정리: 곱하는 위치·절사 순서는 미확인). 동료가 해제하면 끝이 당겨져 있음
  const toughAt = (t: number) => (inp.bossBuff ?? []).reduce((m, [a, b, v]) => v && a <= t && t < b ? m * (1000 - v) / 1000 : m, 1)
  const defAt = (t: number) => sumOf(tr.def ?? [], t) // 보스 방어력 % 증감 (동료 방깎)
  const wbFd = (t: number) => at(tr.wb ?? [], t).reduce(m => m * (1 + (rateAt(t) * 1000 - 1000) * 200 / 1000 / 10 / 100), 1)
  const myFd = (t: number) => fdOf(tr.fd, t) * wbFd(t) * (1 + stonesAt(tr, t) * stonePer / 100)
  const map = new Map<string, SimGroup>()
  const placed: [number, SimGroup, number][] = []
  const put = (key: string, g: SimGroup, t: number, w: number) => {
    const x = map.get(key) ?? map.set(key, g).get(key)!
    x.w += w
    placed.push([t, x, w])
  }
  for (const h of hits) {
    const p = sumOf(tr.pierce, h.c), st = at(tr.stun, h.t).length > 0, atk = sumOf(tr.dice, h.c), dmgX = relic.hexaAt(h.c), tm = tmAt(h.c), def = defAt(h.t)
    const cy = relic.cycleOn(h.c) ? cyc : undefined
    put(`${h.sid}|${h.base}|${h.boss}|${p}|${st}|${atk}|${dmgX}|${tm}|${def}|${!!cy}`, { sid: h.sid, base: h.base, boss: h.boss, pierce: p, status: st, atk, dmgX, cyc: cy, tm, def, w: 0 },
      h.t, h.pct / 100 * myFd(h.c) * fdOf(tr.horn, h.c) * wkAt(h.t) * lavaAt(h.t) * toughAt(h.t))
  }
  for (const { s, ratio, r } of comps) {
    // 소환 순간의 최종뎀·방관·럭키 다이스 공격력·육각 중첩·유물 시간 스탯을 계승 (불타는 용암 같은 조건부 피해 효과는 계승 안 한다고 봄)
    // 같은 틱이면 동료 스탯 복사가 유물 타이머(육각 중첩·부적)보다 먼저 (DLL SupporterManager.Update → UpdateTimerSkill, B14)
    const fdS = myFd(s), pS = sumOf(tr.pierce, s), atkS = sumOf(tr.dice, s), hexaS = relic.hexaAt(s - 1e-3), tmS = tmAt(s - 1e-3), cyS = relic.cycleOn(s - 1e-3) ? cyc : undefined
    const perm = Object.entries(r.stats).flatMap(([k, v]) => { const o = k !== 'AttackR' && opt(k, v); return o ? [o] : [] }) // 공격력 %는 계승 비율에 (ratio)
    for (const h of r.hits) {
      const mods = [...tmS, ...perm, ...h.mods.flatMap(([k, v]) => { const o = opt(k, v); return o ? [o] : [] })]
      const own = (1 + (rf?.horn?.comp ?? 0) / 100) * (rf?.watch ? 1 + rf.watch.per / 100 * Math.min(rf.watch.max, Math.floor((h.t - s) / rf.watch.every)) : 1)
      const def = defAt(h.t)
      put(`c|${s}|${h.base}|${pS}|${mods}|${def}`, { at: s, sid: -1, base: h.base, boss: 0, pierce: pS, status: false, atk: atkS, comp: ratio, cc: -(rf?.pipeCrit ?? 0), dmgX: hexaS, cyc: cyS, tm: mods, def, w: 0 },
        h.t, h.pct / 100 * fdS * own * wkAt(h.t) * toughAt(h.t))
    }
  }
  return { groups: [...map.values()], placed }
}

export function simulate(inp: SimInput): SimResult {
  // 동료가 보스 버프 해제·내 CC 정화로 끝을 당기므로 복사본으로
  inp = { ...inp, bossBuff: inp.bossBuff?.map(x => [...x] as [number, number, number?]), playerCc: inp.playerCc?.map(([a, b]) => [a, b]) }
  const T = inp.durationMs ?? 60000
  const rot = rotate(inp, T)
  const { tr, casts } = rot
  const { groups, placed } = groupHits(inp, T, rot)
  const per = groupDamage(groups, inp.stats, inp.target, inp.curve)
  const bySkill = new Map<number, number>()
  groups.forEach((g, i) => bySkill.set(g.sid, (bySkill.get(g.sid) ?? 0) + per[i]))
  // 초별 누적 딜 (처치 시간)
  const perW = new Map(groups.map((g, i) => [g, g.w ? per[i] / g.w : 0]))
  const timeline = Array<number>(Math.ceil(T / 1000)).fill(0)
  const perSecond: Record<number, number[]> = {}
  const hitLog: [number, number, number][] = []
  for (const [ht, g, w] of placed) {
    const d = w * perW.get(g)!, sec = Math.floor(ht / 1000)
    hitLog.push([ht, d, g.sid === -1 ? (g.at ?? 0) + 1 : 0])
    timeline[sec] += d
    ;(perSecond[g.sid] ??= Array<number>(timeline.length).fill(0))[sec] += d
  }
  for (let i = 1; i < timeline.length; i++) timeline[i] += timeline[i - 1]
  const spans = (v: Iv[]) => v.map(x => [x.s, Math.min(x.e, T)] as [number, number])
  const up = (list: Iv[]) => Math.min(1, list.reduce((s, x) => s + Math.max(0, Math.min(x.e, T) - x.s), 0) / T)
  return {
    groups, casts, rate: rot.rate, total: per.reduce((a, b) => a + b, 0), atkPerMs: rot.hits.filter(h => !h.dot).length / T,
    // 같은 이름(○○ 연계 여러 개)은 한 줄로
    bySkill: [...[...bySkill].reduce((m, [sid, dmg]) => {
      const name = sid === -1 ? `동료 ${companionName(inp.companion!.id)}` : jobData(inp.job).skills[sid]?.name ?? String(sid), x = m.get(name)
      if (x) { x.dmg += dmg; x.casts += casts[sid] ?? 0 } else m.set(name, { sid, name, dmg, casts: casts[sid] ?? 0 })
      return m
    }, new Map<string, SimResult['bySkill'][number]>()).values()].sort((a, b) => b.dmg - a.dmg),
    timeline,
    events: tr.events, perSecond, hitLog: hitLog.sort((a, b) => a[0] - b[0]),
    bars: [...Object.entries(tr.buffs).map(([name, v]) => ({ name, debuff: false, spans: spans(v) })),
      ...(inp.playerCc?.length ? [{ name: '내가 기절·빙결', debuff: true, spans: inp.playerCc.map(([s, e]) => [s, Math.min(e, T)] as [number, number]) }] : []),
      ...([[inp.job && inp.job !== DEFAULT_JOB ? '받는 피해 증가' : '어썰트 마크', tr.weak], ['기절', tr.stun]] as const).filter(([, v]) => v.length).map(([name, v]) => ({ name, debuff: true, spans: spans(v) }))],
    uptime: Object.fromEntries(Object.entries(tr.buffs).map(([k, v]) => [k, up(v)])),
    mp: rot.mp, unsupported: rot.unsupported?.size ? [...rot.unsupported] : undefined,
  }
}

/**
 * 시작 위상 평균: 결정론 시뮬은 쿨·지속 맞물림(어썰트 10초 창 vs 버스트 7초 쿨)이 몇백 ms 차이로 버스트 한 번(≈5%)씩 갈림.
 * 첫 행동을 0/250/500/750ms로 늦춰 돌린 결과를 평균. 표시용(시전·버프·MP)은 0ms 결과.
 * ponytail: 평균 지연 375ms만큼 살짝 낮게 나옴 (실제 반응 지연과 비슷해 둠)
 */
export function simulateAvg(inp: SimInput, phases = [0, 250, 500, 750]): SimResult {
  if (inp.rng) return simulate(inp)
  const rs = phases.map(p => simulate({ ...inp, phaseMs: p })), n = rs.length, r0 = rs[0]
  const avg = (xs: number[][]) => xs[0].map((_, i) => xs.reduce((s, x) => s + (x[i] ?? 0), 0) / n)
  const by = new Map<string, number>()
  for (const r of rs) for (const b of r.bySkill) by.set(b.name, (by.get(b.name) ?? 0) + b.dmg / n)
  return {
    ...r0,
    groups: rs.flatMap(r => r.groups.map(g => ({ ...g, w: g.w / n }))),
    total: rs.reduce((s, r) => s + r.total, 0) / n,
    timeline: avg(rs.map(r => r.timeline)),
    perSecond: Object.fromEntries([...new Set(rs.flatMap(r => Object.keys(r.perSecond)))].map(k => [k, avg(rs.map(r => r.perSecond[+k] ?? []))])),
    hitLog: rs.flatMap(r => r.hitLog.map(([t, d, c]) => [t, d / n, c] as [number, number, number])).sort((a, b) => a[0] - b[0]),
    bySkill: r0.bySkill.map(b => ({ ...b, dmg: by.get(b.name) ?? 0 })).sort((a, b) => b.dmg - a.dmg),
  }
}

/** 묶음별 피해 (스탯만 바꿔 다시 계산할 때) */
export function groupDamage(groups: SimGroup[], stats: Stats, target: Target, curve?: AvoidCurve): number[] {
  const cache = new Map<string, number>()
  return groups.map(g => {
    const k = `${g.base}|${g.boss}|${g.pierce}|${g.status}|${g.atk}|${g.comp}|${g.cc}|${g.dmgX}|${!!g.cyc}|${g.tm ?? ''}|${g.def ?? 0}`
    let hit = cache.get(k)
    if (hit == null) {
      let s = stats
      if (g.boss) s = { ...s, bossDamage: s.bossDamage + g.boss }
      if (g.pierce) s = applyOption(s, 'piercePower', g.pierce)
      if (g.atk) s = applyOption(s, 'attackPctLine', g.atk)
      if (g.comp) s = { ...s, attack: s.attack * g.comp, critChance: s.critChance + (g.cc ?? 0) }
      if (g.dmgX && g.dmgX !== 1) s = { ...s, damage: s.damage * g.dmgX }
      for (const [k2, v] of g.tm ?? []) s = applyOption(s, k2, v)
      if (g.cyc) { // 순환의 고리: 지금 크확에 따라
        const c = g.cyc
        const cr = s.critChance - (g.comp ? 0 : c.ex ?? 0) // 보스 타격 전용 크확(어둠의 계약서)은 판정에서 뺌 (B18)
        s = cr < 100 ? { ...s, critChance: s.critChance + c.low }
          : { ...s, skillDamage: s.skillDamage + c.skill, baseAttackDamage: s.baseAttackDamage + c.per * Math.min(c.max, Math.floor((cr - 100) / 10)) }
      }
      hit = expectedHit(s, { ...target, statusAfflicted: g.status, defense: target.defense * Math.max(0, 1 + (g.def ?? 0) / 100) }, { isSkill: !g.base }, curve)
      cache.set(k, hit)
    }
    return g.w * hit
  })
}
export const simTotal = (groups: SimGroup[], stats: Stats, target: Target, curve?: AvoidCurve) =>
  groupDamage(groups, stats, target, curve).reduce((a, b) => a + b, 0)

/** 보스 보호막·회복까지 넣은 처치 판정. 보호막이 있는 동안의 피해는 보호막을 깎음(불타는 용암 보너스 shieldMul 적용) */
/** buff = 보호막이 버프 상태(StateTable Buff, 31-15 Shield)라 해제(Dispel)로 지울 수 있음 (44-20 ShieldNotBuff는 아님) */
export type BossEvent = { t: number; kind: 'shield' | 'heal'; amt: number; buff?: boolean }
export function clearCheck(r: SimResult, hp: number, evs: BossEvent[], shieldMul = 1, healCut: NonNullable<RelicFx['healCut']> = []) {
  let left = hp, shield = 0, i = 0
  // 은 펜던트: 회복량 × (1 − 그때까지 붙은 평균 중첩 × 중첩당 감소). 붙은 횟수 ~ 포아송(공격 빈도 × 확률 × min(t, 지속))
  const heal = (e: BossEvent) => e.amt * Math.max(0, 1 - healCut.reduce((a, c) => a + c.v / 1000 * avgStacks(r.atkPerMs * c.chance * Math.min(e.t, c.dur), c.max), 0))
  const ev = [...evs].sort((a, b) => a.t - b.t)
  /** 보스 HP가 50% 미만인 구간 [시작, 끝] (회복으로 다시 올라가면 끝) */
  const low: [number, number][] = []
  const mark = (t: number) => { const open = low.length && low[low.length - 1][1] === Infinity; if (left < hp / 2 && !open) low.push([t, Infinity]); else if (left >= hp / 2 && open) low[low.length - 1][1] = t }
  for (const [t, d] of r.hitLog) {
    for (; i < ev.length && ev[i].t <= t; i++) {
      if (ev[i].kind === 'shield') shield = ev[i].amt
      else { left = Math.min(hp, left + heal(ev[i])); mark(ev[i].t) }
    }
    if (shield > 0) { const x = d * shieldMul; if (x <= shield) { shield -= x; continue } left -= (x - shield) / shieldMul; shield = 0 } else left -= d
    mark(t)
    if (left <= 0) return { kill: t / 1000, done: 1, low }
  }
  for (; i < ev.length; i++) if (ev[i].kind === 'heal') { left = Math.min(hp, left + heal(ev[i])); mark(ev[i].t) } // 마지막 공격 뒤 회복도 (못 잡았을 때 진행률, B29)
  return { kill: null, done: 1 - left / hp, low }
}
