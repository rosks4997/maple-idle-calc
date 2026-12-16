// 보스전 딜 시뮬 엔진 (16직업 공통): 시전 루프·동료 소환·MP·묶기·클리어 판정. 직업별 동작은 Hooks
// (직업별 동작 = jobs/<직업>.ts: 바이퍼는 손으로 맞춘 것, 나머지는 jobSim.ts 자료 해석). 자료·규칙: docs/viper-combat.md (클라이언트 1.19.0, Codex 정리)
// 스탯창 값에 이미 든 것(상시 패시브, 스탯 마스터리)은 다시 넣지 않음. 시뮬은 '언제 무엇을 몇 % 계수로 때리고 그때 어떤 버프가 있나'만 만듦.
// 결과는 상태별 묶음(groups)이라, 스탯만 바뀌면 묶음 × 1타 기대 피해로 바로 다시 계산 (공속·스킬 레벨이 바뀌면 다시 시뮬).
import mpData from '../../data/viper-mp-calc.json'
import { SUMMON_AT, SUMMON_COOL, companionHits, companionName, inheritRatio, type CompBuff } from './companionSim'
import { applyOption, expectedHit, type AvoidCurve, type OptionKey, type Stats, type Target } from './damage'
import { DEFAULT_JOB, addState, cutCool, at, jobData, type Iv } from './jobData'
import { jobHooks } from './jobSim'
import { avgStacks, bottle, relicClock, type RelicFx } from '../growth/relic'
import { optionOf } from './statCode'

const MPD = mpData as unknown as { factor: number[]; cost: Record<string, [number, number]>; potions: number[][]; potionCoolMs: number; regenBase: number }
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
  /** 타격마다 [ms, 피해, 동료면 소환 ms + 1 (내 타격 0), 스킬 (동료 -1)] (보호막·회복·길드 콘텐츠·몬스터 여럿 계산용) */
  hitLog: [number, number, number, number][]
  /** 70초 경계에 걸린 스킬 (표시용, 첫 위상): 마지막 타격이 끝 1초 안 = 여유, 버려진 타격 = late */
  edge?: { sid: number; at: number; late: boolean }[]
  /** simulateAvg: 위상별 hitLog (피해 안 나눔). 처치·무적처럼 비선형인 계산은 위상마다 따로 한 뒤 평균 (Codex 점검 ②) */
  phaseLogs?: [number, number, number, number][][]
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
  /** 제한시간 넘어 도착해 버려진 타격 [스킬, 도착 ms] (기본 공격 제외, 경계 표시용) */
  late?: [number, number][]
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
  const r = companionHits(cp.id, cp.level, s, end, rate, inp.rng, !!inp.ccImmune, inp.buffRaw, { battleEnd: inp.durationMs ?? 60000, bossBuff: inp.bossBuff, playerCc: inp.playerCc, bossLow: inp.bossLow })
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
/** 직업별 동작: 기본 공격·장착 액티브, 시전 처리 (손으로 맞춘 직업 = HOOKS, 나머지 = jobSim.jobHooks 자료 해석) */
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


/** 직업별 동작 = jobs/<직업 id>.ts의 default (파일을 두면 자동 등록). 바이퍼는 손으로 맞춘 것, 나머지는 공통 자료 해석(jobSim)에서 시작 */
const HOOKS = Object.fromEntries(Object.entries(import.meta.glob<(c: Ctx) => Hooks>('./jobs/*.ts', { eager: true, import: 'default' })).map(([f, h]) => [f.slice(7, -3), h]))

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
  const J = (HOOKS[inp.job ?? DEFAULT_JOB] ?? jobHooks)(ctx)
  const { base, actives } = J
  const cp = inp.companion, rf = inp.relic
  const comps: Summoned[] = []
  const sumDur = 30000 * (rf?.summonMul ?? 1)
  let nextSummon = cp ? cp.at ?? SUMMON_AT : Infinity
  let chain = 0 // 길드 현상수배: 몇 번째 동료
  let compEnd = -1, hornH = 0 // 마지막 동료의 종료 시각 E (E와 같은 시각엔 아직 있음), 뿔피리 정리 패시브 등록 시각 H
  const summon = (s: number) => {
    const who = chain === 0 ? cp : cp?.next?.[chain - 1]
    // 종료 E는 포함: now > E일 때 제거라 E 시각의 공격까지 (DLL 0x7BA5332 jg, Codex 확인). companionHits의 끝은 미포함이라 아주 조금 넘겨 줌
    const c = who && summonCompanion(inp, tr, s, Math.min(T, s + sumDur + 1e-3), rateAt(s), { ...cp!, ...who }, M ? mpCond : undefined)
    if (!c) { nextSummon = Infinity; return }
    nextSummon = cp?.next ? (chain++ < cp.next.length ? s + (cp.gapMs ?? SUMMON_COOL) + (cp.next[chain - 1].delay ?? 0) : Infinity) : s + SUMMON_COOL
    // 뿔피리: 소환 전 동료가 0명일 때만 발동, 이미 있으면(현상수배 지속 +%로 겹침) 재발동 없이 이어짐. 챕터 보스 2배는 큐 100ms 뒤 교체 (B28).
    // 끝 = 마지막 동료가 사라진 틱 R(E보다 큰 첫 100ms 틱) 이후 첫 정리 검사. 검사는 등록 H + 100(첫 주기 200 − 100), 이후 200ms마다.
    // 겹친 소환은 새로 등록 안 해서 H 유지 (Codex 후속 검증: H=6000, E=36000 → 36100)
    const E = s + sumDur, R = Math.floor(E / 100) * 100 + 100, h = tr.horn[tr.horn.length - 1]
    if (!(s <= compEnd && h)) hornH = s
    const off = hornH + 100 + Math.ceil(Math.max(0, R - hornH - 100) / 200) * 200
    if (rf?.horn) { if (s <= compEnd && h) h.e = off; else tr.horn.push({ s, e: s + 100, v: rf.horn.comp }, { s: s + 100, e: off, v: rf.horn.self }) }
    compEnd = Math.max(compEnd, E)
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
    // 공속 진행량 이월: 클라이언트는 100ms 틱마다 100 × 배속씩 쌓고, 정상 종료한 같은 스킬의 초과분을 다음 시전에 넘김 (Codex 확인).
    // 여기는 연속시간(행동 시간 / 배속, 소수 보존)이라 같은 스킬 반복 평균이 같음 → 이월을 따로 빼면 이중 차감이라 안 넣음.
    // ponytail: 다른 스킬 사이의 틱 올림 손실은 안 봄. 틱 단위 시뮬로 바꾸면 그때 이월 구현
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
      if (h.t >= T) continue // 동료 지속이 전투 끝을 넘으면 그 뒤 타격은 안 들어감 (40.1초 소환 30초 → 70.08초 타격이 더해지던 것)
      const mods = [...tmS, ...perm, ...h.mods.flatMap(([k, v]) => { const o = opt(k, v); return o ? [o] : [] })]
      // 손목시계: 동료마다 따로 중첩. 첫 중첩 = 최초 평가 F + 3000 − 100, 이후 3000마다 (DLL 0x7469087, Codex 확인). F = 소환 틱 (미확인 가정, 다음 틱이면 +100)
      const own = (1 + (rf?.horn?.comp ?? 0) / 100) * (rf?.watch ? 1 + rf.watch.per / 100 * Math.min(rf.watch.max, Math.floor((h.t - s + 100) / rf.watch.every)) : 1)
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
  const hitLog: [number, number, number, number][] = []
  for (const [ht, g, w] of placed) {
    const d = w * perW.get(g)!, sec = Math.floor(ht / 1000)
    hitLog.push([ht, d, g.sid === -1 ? (g.at ?? 0) + 1 : 0, g.sid])
    timeline[sec] += d
    ;(perSecond[g.sid] ??= Array<number>(timeline.length).fill(0))[sec] += d
  }
  for (let i = 1; i < timeline.length; i++) timeline[i] += timeline[i - 1]
  const spans = (v: Iv[]) => v.map(x => [x.s, Math.min(x.e, T)] as [number, number])
  const up = (list: Iv[]) => Math.min(1, list.reduce((s, x) => s + Math.max(0, Math.min(x.e, T) - x.s), 0) / T)
  return {
    groups, casts, rate: rot.rate, total: per.reduce((a, b) => a + b, 0), atkPerMs: rot.hits.filter(h => !h.dot).length / T,
    // 같은 이름(○○ 연계 여러 개)은 한 줄로. 이름 없는 효과 스킬(보우마스터 70275)은 레벨 출처 스킬 이름
    bySkill: [...[...bySkill].reduce((m, [sid, dmg]) => {
      const name = sid === -1 ? `동료 ${companionName(inp.companion!.id)}` : (jobData(inp.job).skills[sid]?.name ?? jobData(inp.job).skills[jobData(inp.job).skills[sid]?.src ?? 0]?.name ?? String(sid)), x = m.get(name)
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
    edge: edgeOf(rot.hits, tr.late ?? [], T, tr.events),
  }
}

/**
 * 시작 위상 평균: 결정론 시뮬은 쿨·지속 맞물림(어썰트 10초 창 vs 버스트 7초 쿨)이 몇백 ms 차이로 버스트 한 번(≈5%)씩 갈림.
 * 첫 행동을 0/250/500/750ms로 늦춰 돌린 결과를 평균. 표시용(시전·버프·MP)은 0ms 결과.
 * ponytail: 평균 지연 375ms만큼 살짝 낮게 나옴 (실제 반응 지연과 비슷해 둠)
 */
export function simulateAvg(inp: SimInput, phases = [0, 250, 500, 750]): SimResult {
  // 굴릴 때는 판마다 시작 위상도 하나 뽑음 (0ms만 돌려서 오차 범위가 평균보다 늘 위에 있던 것)
  if (inp.rng) return simulate({ ...inp, phaseMs: phases[Math.floor(inp.rng() * phases.length)] })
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
    phaseLogs: rs.map(r => r.hitLog),
    hitLog: rs.flatMap(r => r.hitLog.map(([t, d, c, s]) => [t, d / n, c, s] as [number, number, number, number])).sort((a, b) => a[0] - b[0]),
    bySkill: r0.bySkill.map(b => ({ ...b, dmg: by.get(b.name) ?? 0 })).sort((a, b) => b.dmg - a.dmg),
  }
}

/**
 * 경계 스킬: 버려진 타격이 있으면 그 첫 도착, 아니면 마지막 타격이 끝 1초 안인 것 (기본 공격·도트 제외).
 * 한 판에 1~4번 시전하는 긴 쿨 스킬만 (자주 쓰는 스킬은 끝에 걸쳐도 한 번 몫이 작음). ponytail: 4번은 감, 70초 기준 쿨 약 15초 이상
 */
function edgeOf(hits: Hit[], late: [number, number][], T: number, events: [number, number][]) {
  const n = new Map<number, number>()
  for (const [, sid] of events) n.set(sid, (n.get(sid) ?? 0) + 1)
  const rare = (sid: number) => (n.get(sid) ?? 0) >= 1 && n.get(sid)! <= 4
  const out = new Map<number, { sid: number; at: number; late: boolean }>()
  for (const [sid, at] of late) if (rare(sid) && (!out.has(sid) || at < out.get(sid)!.at)) out.set(sid, { sid, at, late: true })
  const last = new Map<number, number>()
  for (const h of hits) if (!h.base && !h.dot && h.sid > 0) last.set(h.sid, Math.max(last.get(h.sid) ?? 0, h.t))
  for (const [sid, t] of last) if (rare(sid) && !out.has(sid) && t > T - 1000) out.set(sid, { sid, at: t, late: false })
  return [...out.values()]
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
