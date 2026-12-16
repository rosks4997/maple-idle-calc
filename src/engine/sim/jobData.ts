// 직업 목록·자료 (scripts/slim-jobs.mjs가 Codex 추출 자료에서 만듦). 바이퍼만 검증된 전용 시뮬, 나머지는 자료 해석 시뮬(engine/jobSim.ts)
import curvesJson from '../../data/jobs/_curves.json'
import buffDur from '../../data/buff-duration.json'

export type Op = { Type: string; TargetType?: string; Values?: string[]; ValueLevelFactors?: number[]; DelayMs?: number; QueueDelayMs?: (string | number)[]; DistanceDelayMs?: number; DurationMs?: number; TickTimeMs?: number
  State?: string; AddStateCount?: string; Flag?: string; EnableCondition?: string; ParentOperationNo?: number; WatchOperationNo?: number; FireRatio?: string } | null
export interface JDmg { op: number; coef: number | string; dot: boolean; hits: number; col: number | null; delay: number; queue: number[]; dist: number; ticks: number[]; flags: string[]; mastery: number | null; boss: number; toBoss?: boolean }
export interface JSkill { name: string | null; step: number | null; req: number | null; type: string | null; trig: string | null; cond: string | null; chance: number | string; timer: (number | string)[] | null
  cool: number | null; dur: number | null; ticks: number[]; tickOps?: (number[] | null)[]; init: number | null; flags: string[]; src: number; mp: number; mpFixed: boolean; dmg: JDmg[]; attr: string | null; ops: Op[] }
export interface JobData {
  job: string; name: string; main: string; sub: string; base: number[]; actives: number[]
  skills: Record<string, JSkill>; projectiles: Record<string, { child: number[]; tick: string | null; tick2: string | null; dur: number | null; fires: number | null; cap: number | null; speed?: number }>; states: Record<string, number>; macros: Record<string, string>
  masteries: { id: number; eff: number | null; req: number; main: boolean; ops: Op[] }[]
  statWindow: { m: number | null; s: number | null; op: number | null; stat: string; type: string; raw: number; col: number | null; cat: string; cond: string | null; by: number | null }[]
}
// ponytail: 16직업 전부 바로 읽음 (gzip ~100KB). 커지면 import.meta.glob 지연 로드로
const FILES = import.meta.glob<JobData>('../../data/jobs/[a-z]*.json', { eager: true, import: 'default' })
export const JOBS: Record<string, JobData> = Object.fromEntries(Object.values(FILES).map(d => [d.job, d]))
export type Job = string
export const DEFAULT_JOB = 'viper'
// 판정 거리 (미확인 가정): 실제 위치·판정 원점이 없어 1000mm 하나로 둠 (연쇄 첫 대상 1 × 1000mm와 같음).
// 큐 Q = q0 + trunc(거리 × q1 / 1000), 예약 = D + trunc(거리 × L / 1000), L ≤ 0이면 D만 (docs/combat-timing-handoff.md 큐와 예약 지연, Codex 확인)
// ponytail: 모든 스킬·보스에 같은 거리. 거리별 실측이 오면 스킬 범위·보스 위치로
export const DIST_MM = 1000
export const queueMs = (q?: (string | number)[]) => !q?.length ? 0 : +q[0] + (q.length > 1 ? Math.trunc(DIST_MM * +q[1] / 1000) : 0)
export const reserveMs = (d = 0, l = 0) => d + (l > 0 ? Math.trunc(DIST_MM * l / 1000) : 0)
/** 인게임 대조로 맞춘 직업 ('검증 전' 안내 안 띄움). 직업별 동작은 jobs/<직업>.ts */
export const VERIFIED = new Set([DEFAULT_JOB])
export const jobData = (job?: string) => JOBS[job ?? DEFAULT_JOB] ?? JOBS[DEFAULT_JOB]
/** 버프 지속시간(스탯 87)이 늘리는 상태 = StateData.Buff (src/data/buff-duration.json, Codex 정리. 축약 직업 자료엔 Buff 표시가 없음) */
const BUFF_STATES = new Map(Object.entries(buffDur.buffStatesByJob).map(([j, l]) => [j, new Set(l.map(x => x.state))]))
export const isBuffState = (job: string | undefined, state: string | undefined) => !!state && !!BUFF_STATES.get(job ?? DEFAULT_JOB)?.has(state)
/** 받는 쪽 버프 지속시간 raw(1000분율)로 늘린 지속 ms (정수 절삭) */
export const extendBuff = (ms: number, raw = 0) => raw ? Math.trunc(ms * (1000 + raw) / 1000) : ms
/** 직업 고르기 목록: 바이퍼 먼저, 나머지 이름순 */
export const JOB_LIST = Object.values(JOBS).sort((a, b) => +(b.job === DEFAULT_JOB) - +(a.job === DEFAULT_JOB) || a.name.localeCompare(b.name, 'ko'))
const STAT_KO: Record<string, string> = { Str: 'STR', Dex: 'DEX', Int: 'INT', Luk: 'LUK' }
export const statName = (s: string) => STAT_KO[s] ?? s.toUpperCase()

const CURVES = curvesJson as unknown as Record<string, (number | null)[]>
/** 레벨 보정 곡선 (모든 직업 같은 표) */
export const curve = (col: number | null, lv: number) => col == null ? 1000 : CURVES[col]?.[Math.max(1, Math.min(lv, 1000))] ?? 1000

/** 연구한 마스터리 작업들 → 스킬 수정값. 키: 스킬 id 또는 `스킬:작업` */
export function masteryMods(list: Op[][]) {
  const m = { give: {} as Record<number, number>, giveOp: {} as Record<string, number>, hitsAdd: {} as Record<string, number>, bossAdd: {} as Record<number, number>, bossAddOp: {} as Record<string, number>, coolAdd: {} as Record<number, number>,
    coolMul: {} as Record<number, number>, durAdd: {} as Record<number, number>, durMul: {} as Record<number, number>, valAdd: {} as Record<string, number>,
    chanceAdd: {} as Record<number, number>, enabled: new Set<string>() }
  const add = <K extends string | number>(o: Record<K, number>, k: K, n: number) => { o[k] = (o[k] ?? 0) + n }
  for (const ops of list) for (const o of ops) {
    if (!o?.Values) continue
    const [sid, op, key, v, idx] = o.Values; const s = +sid, n = +v
    if (o.Type === 'ModSkillStat' && key === 'GiveDamagePower1') { add(m.give, s, n); add(m.giveOp, `${s}:${op}`, n) } // give = 스킬 전체 합(바이퍼), giveOp = 작업별(0 = 전체)
    else if (o.Type === 'ModSkill' && key === 'Value' && idx === '2') add(m.hitsAdd, `${s}:${op}`, n)
    else if (o.Type === 'ModSkill' && key === 'Value') add(m.valAdd, `${s}:${op}:${idx}`, n)
    // ModStatAddValue = 그 작업 ModStats에 더함 (0 = 전체 작업). bossAdd(스킬 합)는 바이퍼·지속 피해용, 작업별은 bossAddOp
    else if (o.Type === 'ModSkill' && key === 'ModStatAddValue') { add(m.bossAdd, s, n / 10); add(m.bossAddOp, `${s}:${op}`, n / 10) }
    else if (o.Type === 'ModSkill' && key === 'SkillCoolTimeMs') add(m.coolAdd, s, n)
    else if (o.Type === 'ModSkillR' && key === 'SkillCoolTimeMs') m.coolMul[s] = (m.coolMul[s] ?? 1) * (1 + n / 1000)
    else if (o.Type === 'ModSkill' && key === 'DurationMs') add(m.durAdd, s, n)
    else if (o.Type === 'ModSkillR' && key === 'DurationMs') m.durMul[s] = (m.durMul[s] ?? 1) * (1 + n / 1000)
    else if (o.Type === 'ModSkill' && key === 'SkillTriggerRatio') add(m.chanceAdd, s, n)
    else if (o.Type === 'ModSkillEnabled') m.enabled.add(`${s}:${op}`)
  }
  return m
}
export type Mods = ReturnType<typeof masteryMods>

export type Iv = { s: number; e: number; v: number; state?: string }
export const at = (list: Iv[], t: number) => list.filter(x => x.s <= t && t < x.e)
/** 중첩마다 따로 끝나는 상태 (StackRule FollowOperation*). 나머지(Override)는 새 중첩이 붙으면 전부 지속 다시 시작 (육각 목걸이 인게임 확인) */
const OWN_TIMER = new Set(['ArchMageBurn', 'SM_CosmicShower_Damaged', 'TriflingWhim_Damaged'])
/** 같은 상태(State)는 겹치면 늘리기만 (재소환·재시전 때 중첩 안 됨). max > 1이면 그만큼 쌓고, 붙을 때마다(넘쳐도) 전부 갱신 */
/** 보스 딜에 아무 영향 없는 이동기 (돌진·순간이동만, 이 직업엔 '액티브 스킬 사용 시' 발동도 없음). 시뮬에서 안 쓰고 추천에선 원래 칸에 고정.
 *  쉐도우 러쉬·윈드워크는 아드레날린·트라이플링 윔 같은 사용 시 발동이 있어서 뺌 */
export const MOVE_ONLY = new Set([112020, 41040, 51040, 61040])
/**
 * 스킬 재사용 대기시간: 비율 감소 뒤 고정 감소. 7초 아래 구간은 고정 1초당 0.5초만, 하한 4초 (비율로 이미 4초 이하면 그대로).
 * docs/combat-stats.md 5. ponytail: 비율 여러 개의 체감 누적(기준 1000·상한 999)은 스탯창 합 그대로
 */
export const cutCool = (ms: number, sec = 0, pct = 0) => {
  let c = ms * (1000 - Math.min(999, pct * 10)) / 1000
  if (!sec || c <= 4000) return c
  let f = sec * 1000
  const a = Math.min(f, Math.max(0, c - 7000)); c -= a; f -= a
  return Math.max(4000, c - f / 2)
}
export const addState = <X extends { s: number; e: number; state?: string }>(list: X[], x: X, max = 1) => {
  const live = x.state ? list.filter(z => z.state === x.state && z.e > x.s) : []
  // 중첩 1짜리를 다른 값으로 다시 걸면 새 값으로 바꿈 (컨센트레이션·쉐도우 모멘텀처럼 '중첩 수 × N'을 감시하는 효과가 중첩 따라 커지게)
  const val = (z: X) => JSON.stringify({ ...z, s: 0, e: 0 })
  if (max === 1 && live.length === 1 && val(live[0]) !== val(x)) { live[0].e = x.s; list.push(x) }
  else if (live.length >= max) for (const y of live) y.e = Math.max(y.e, x.e)
  else { if (!OWN_TIMER.has(x.state ?? '')) for (const y of live) y.e = Math.max(y.e, x.e); list.push(x) }
}

const OWNER = new Map<number, string>()
for (const d of Object.values(JOBS)) for (const id of Object.keys(d.skills)) if (+id !== 9000 && +id !== 9001 && +id !== 10000) OWNER.set(+id, d.job)
/** 스킬 id → 직업 (공용 스킬은 undefined) */
export const ownerOf = (id: number) => OWNER.get(id)
