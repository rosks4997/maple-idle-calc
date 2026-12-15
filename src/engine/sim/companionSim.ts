// 메인 동료 소환 피해 (챕터 보스). 자료·규칙: docs/companion-combat.md (클라이언트 1.19.0, Codex 정리)
// 6초부터 소환, 30초 유지, 재소환 90초. 소환 순간 플레이어 전투 스탯을 계승하고 공격력만 계승률(최대 90%)만큼.
// 동료 공격은 플레이어의 버스트·파이널 어택을 안 일으킴. 동료 자신의 '공격 시' 패시브는 기대값으로.
import data from '../../data/companion-combat.json'
import { extendBuff, queueMs, reserveMs } from './jobData'

interface Dmg { operationNo: number; type?: string; coefficientRawLv1: number | string; hits: number; delayMs: number; queueDelayMs: number[]; damageFlag: string | null; dotDurationMs?: number; dotTickMs?: number }
interface Op { Type: string; DelayMs?: number; DistanceDelayMs?: number; QueueDelayMs?: number[]; TickTimeMs?: number; FireChance?: string; FireRatio?: string; EnableCondition?: string; TargetType?: string | null; Values?: (string | number)[]; DurationMs?: number; ParentOperationNo?: number; WatchOperationNo?: number; Flag?: string; State?: string }
interface Sk {
  id: number; flags: string[]; triggerType: string | null; triggerCondition: string | null; triggerChanceRaw: number
  triggerPeriodMs?: number[] | null; durationMs: number | null; ticksMs: number[]; coolTimeMs: number | null; connections: { kind: string; id: number }[]; damage: Dmg[]; raw?: { Operations?: (Op | null)[]; SkillTargetType?: string; TickTimeMs?: (string | number)[]; NextSkillIndex?: number }
}
interface Comp {
  id: string; name: string; baseAttackSkillId: number; replacementBaseAttackIds: number[]
  activeSkills: { id: number; unlockLevel: number }[]; passiveSkills: { id: number; unlockLevel: number }[]
  spawnDurationMs: number; linkedAttackBaseRatioRaw: number; linkedAttackFactorColumn: number; linkedAttackCompareCharacterLevel: number
}
interface Proj { ChildProjectileIndices?: number[]; SkillIndex?: number[]; TickTimeMs?: string[]; DurationTimeMs?: number; MaxProjectileCount?: number; MaxFireCount?: number; IsTouchType?: boolean }
const D = data as unknown as { companions: Record<string, Comp>; skills: Record<string, Sk>; projectiles: Record<string, Proj>; stateRows: Record<string, { MaxStack?: number; Buff?: boolean }>; attackInheritanceFactorCurves: Record<string, (number | null)[]> }
const SK = (id: number) => D.skills[id]
export const companionName = (id: string) => D.companions[id]?.name

/** 공격력 계승률 (1 = 100%) */
/** 이 동료가 '보스 HP 비율' 조건을 쓰는지 (소울마스터 4차: 보스 HP 50% 미만이면 방관 2배) */
export const usesBossHp = (id: string) => (D.companions[id] as Comp & { reachableSkillIds?: number[] } | undefined)?.reachableSkillIds?.some(k => /TargetCreature;HpRatio\) </.test(JSON.stringify(SK(k)?.triggerCondition ?? '') + JSON.stringify(SK(k)?.raw ?? ''))) ?? false

/** 동료 레벨: 1 이상 정수 */
export const compLevel = (lv: number) => Number.isFinite(lv) ? Math.max(1, Math.round(lv)) : 1

export function inheritRatio(id: string, level: number, charLevel: number) {
  const c = D.companions[id]
  if (!c) return 0
  const curve = D.attackInheritanceFactorCurves[c.linkedAttackFactorColumn]
  if (!curve) return 0
  // 레벨은 1~곡선 끝 정수로 (3.5 같은 값이 없는 칸을 읽어 1000(=90% 상한)이 되던 것)
  let raw = Math.trunc(c.linkedAttackBaseRatioRaw * (curve[Math.min(compLevel(level), curve.length - 1)] ?? 0) / 1000)
  if (charLevel < c.linkedAttackCompareCharacterLevel) raw = Math.trunc(raw * charLevel / c.linkedAttackCompareCharacterLevel)
  return Math.min(raw, 900) / 1000
}

/** mods = 그 순간 동료 자신에게 붙은 시간 버프 (게임 스탯 코드, 화면 수치) */
export interface CompHit { t: number; pct: number; base: boolean; mods: [string, number][] }
/** 동료가 플레이어에게 거는 버프 (게임 스탯 코드, 화면 수치. ModStatR Attack = AttackR) */
export interface CompBuff { s: number; e: number; stat: string; v: number; state?: string; mpMin?: number }
type Who = 'player' | 'comp' | 'boss'
/** 지금 걸린 효과·상태 하나. key = 상태 이름(없으면 스킬:작업) → 다시 걸면 갱신(중첩 상한까지 쌓음), stat 없으면 상태만 */
interface Eff { who: Who; key: string; stat: string; per: number; n: number; s: number; e: number; watch?: string; mpMin?: number }
/** 발동 맥락: 기본 공격인지, 어느 스킬인지, 기절(CC)로 발동인지 */
interface Ctx { base: boolean; sid: number; cc?: boolean; tgt?: Who }
const FOREVER = 9e7

/**
 * 소환 한 번(start ~ end) 동안 동료가 넣는 타격과 효과. rate = 소환 순간 공속 배율. ccImmune = 보스 CC 면역 (챕터 보스 전부)
 * 대상 규칙 (docs/companion-combat.md): Parent = 부모 작업이 실제 적용된 대상, 생략 = 스킬 대상(Friend = 챕터 보스에선 플레이어), Myself = 동료.
 * 시간순 이벤트 큐: 시전·작업 지연·투사체 틱·주기 발동·지속 피해가 같은 큐에서 시각 순서대로 (발동 쿨·상태 중첩이 그때 상태를 봄).
 * 반환 pct = 계수% × 타수 × 동료 자체 최종 데미지 (효과별 곱, 계승 공격력 비율은 따로). rng 주면 확률을 실제로 굴림 (오차 범위용), 없으면 기대값
 */
/** buffRaw = 플레이어 버프 지속시간 raw (동료가 나에게 거는 Buff 상태만 늘어남, 동료 자신은 87을 계승 안 함, B13) */
/**
 * 전투 상황 (있으면 그대로 고침): 보스 자버프 [시작, 끝] (해제 Dispel이 끝을 당김), 내가 걸린 기절·빙결 (정화 Cleanse가 끝을 당김),
 * 보스 HP 50% 미만 구간 (소울마스터 '보스 HP 50% 미만' 조건, 회복하면 다시 위로)
 */
export interface CompEnv { /** 전투 끝 (보스에 넘긴 예약 피해·도트는 동료가 사라져도 여기까지) */ battleEnd?: number; bossBuff?: [number, number, number?][]; playerCc?: [number, number][]; bossLow?: [number, number][] }

export function companionHits(id: string, level: number, start: number, end: number, rate: number, rng?: () => number, ccImmune = false, buffRaw = 0, env: CompEnv = {}) {
  const c = D.companions[id]
  const stats: Record<string, number> = {}
  const hits: CompHit[] = [], player: CompBuff[] = []
  /** 보스에게 거는 효과: 받는 피해 증가(Weakness, 플레이어 딜에도 적용)·기절·방어력 감소. [시작, 끝, raw] / [시작, 끝] / [시작, 끝, %] */
  const weak: [number, number, number][] = [], stun: [number, number][] = [], def: [number, number, number][] = []
  /** 플레이어 MP 회복 [ms, 최대 MP의 %] (GetMpR: 최대 MP × 값 / 1000, docs/viper-mp.md) */
  const mpGain: [number, number][] = []
  if (!c) return { hits, stats, weak, stun, player, def, mpGain }
  const open = (l: { id: number; unlockLevel: number }[]) => l.filter(x => x.unlockLevel <= level).map(x => SK(x.id)).filter(Boolean)
  const actives = open(c.activeSkills), passives = open(c.passiveSkills)
  const base = actives.find(s => c.replacementBaseAttackIds.includes(s.id)) ?? SK(c.baseAttackSkillId)
  const casts = actives.filter(s => s !== base && !s.flags.includes('ReplaceBaseAttack'))
  const enabled = new Set<string>(), disabled = new Map<string, number>()

  // 효과·상태 (StateTable 중첩 상한, 같은 key는 갱신: 썬콜·보마 Weakness 중복 합산, 히어로 콤보 5중첩)
  const effs: Eff[] = []
  const liveAt = (t: number) => effs.filter(x => x.s <= t && t < x.e)
  // 같은 상태 이름이라도 대상(플레이어·동료·보스)마다 따로 (바이퍼 서펜트 스톤: 나·동료 둘 다)
  const find = (who: Who | null, key: string, t: number) => effs.find(x => x.key === key && (!who || x.who === who) && x.s <= t && t < x.e)
  // WatchCondition 상태는 조건이 맞는 동안만 있음 (다크나이트 비홀더 복수: 꺼짐 상태 5초 동안 없음)
  const count = (name: string, t: number) => { const x = find(null, name, t); return !x || (x.watch && !ok(x.watch, t)) ? 0 : x.n }
  const apply = (who: Who, key: string, stat: string, per: number, t: number, dur: number, max = D.stateRows[key]?.MaxStack ?? 1) => {
    const cur = find(who, key, t)
    const n = cur ? Math.min(max, cur.n + 1) : 1
    if (cur) cur.e = t
    if (who === 'player' && D.stateRows[key]?.Buff && dur < FOREVER) dur = extendBuff(dur, buffRaw)
    effs.push({ who, key, stat, per, n, s: t, e: t + dur })
  }
  const clear = (key: string, t: number) => { for (const x of effs) if (x.key === key && x.s <= t && t < x.e) x.e = t }
  const own = (t: number) => liveAt(t).filter(x => x.who === 'comp' && x.stat)
  const S0 = (rate - 1) * 1000
  const rateAt = (t: number) => 1 + own(t).filter(x => x.stat === 'AttackSpeed').reduce((s, x) => s + (1500 - s) * x.per * x.n * 10 / 1500, S0) / 1000
  /** 동료 최종 데미지: 효과(key)별 곱 (C01). 같은 상태의 중첩은 한 효과 안에서 합 */
  const fdAt = (t: number) => own(t).filter(x => x.stat === 'FinalDamage').reduce((m, x) => m * (1 + x.per * x.n / 100), 1)

  // 조건·값 식. 챕터 보스 맥락: 보스 1마리, 캠페인 던전, 캠페인 보스, 지상, 아레나 아님.
  // IsTrial(= [챕터 도전])은 아님: 플레임위자드 4차 '플레이어 스킬 데미지 25%'는 챕터 도전에서만 (사용자 확인 2026-12-15. 프리셋 화면 정적 분석의 CampaignBoss → IsTrial true와 다름)
  // ponytail: HP·MP 비율은 가득(1000)으로, 보스 HP 50% 미만 조건은 거짓, 보스 버프 상태는 없음(C14: 보스별 버프 시각 추적이면 바꿈)
  const fn = (name: string, args: string[], t: number, ctx?: Ctx): number => {
    const a0 = args[0]?.trim(), last = args[args.length - 1]?.trim()
    switch (name) {
      case 'CreatureIsBoss': case 'CreatureBossCount': case 'CreatureIsGround': return 1
      case 'CheckIsTrial': return 0
      case 'CreatureAttrStateCount': return a0 === 'TargetCreature' && args[1]?.trim() === 'Buff' ? (env.bossBuff ?? []).filter(([a, b]) => a <= t && t < b).length : 0
      case 'CreatureIsAir': case 'HpRatioLess': case 'ProjectilePosition': case 'CreaturePosition':
      case 'CreatureProjectileCount': case 'CheckProjectileDistanceX': case 'CheckProjectileDistanceY': return 0
      case 'CheckDungeonType': return a0 === 'Campaign' ? 1 : 0
      case 'CheckDungeonFlag': return a0 === 'IsCampaignBoss' ? 1 : 0
      // 보스 HP 비율: 50% 미만 구간이면 499 (그 밖은 가득으로)
      case 'CreatureFinalStat': return args[1]?.trim() === 'HpRatio' && (ctx?.tgt ?? 'boss') === 'boss' && a0 === 'TargetCreature' && env.bossLow?.some(([a, b]) => a <= t && t < b) ? 499 : 1000
      case 'IfHpRatioLess': return +last
      case 'CreatureStateCount': case 'CreatureStateCountByFiredCreature': return count(last, t)
      default: { const m = /^GetEnemyCountMax\d+$/.test(name); return m ? +a0 : 1 }
    }
  }
  const cache = new Map<string, () => unknown>()
  const calc = (ex: string, t: number, ctx?: Ctx): number => {
    let x = ex.replace(/\$Trigger\.DamageFlag\s*&\s*DamageFlag\.BaseAttack|\$Trigger\.IsBaseAttack/g, ctx?.base ? '1' : '0')
      .replace(/\$Trigger\.StateFlag\s*&\s*StateAttrFlag\.CC/g, ctx?.cc ? '1' : '0')
      .replace(/\$Trigger\.SkillIndex/g, String(ctx?.sid ?? 0))
    for (let k = 0; k < 5 && /[$#]\w+\(/.test(x); k++) x = x.replace(/[$#](\w+)\(([^()]*)\)/g, (_, n, a) => String(fn(n, String(a).split(/[;,]/), t, ctx)))
    if (!/^[\d\s.+\-*/<>=!&|()]*$/.test(x)) return NaN // 모르는 식
    let f = cache.get(x)
    if (!f) { f = new Function(`return (${x})`) as () => unknown; cache.set(x, f) } // 위 검사로 숫자·연산자만
    return Number(f())
  }
  const ok = (ex: string | null | undefined, t: number, ctx?: Ctx) => !ex || !(calc(ex, t, ctx) <= 0) // 모르는 식(NaN)은 참으로

  // 시간순 이벤트 큐 (end 넘는 건 안 넣음: 소환이 끝나면 동료·투사체·예약 작업도 끝, ExpireOnCreatureDie)
  const queue: { t: number; f: () => void }[] = []
  const push = (t: number, f: () => void, lim: number) => {
    if (t >= lim) return
    let i = queue.length; while (i > 0 && queue[i - 1].t > t) i--
    queue.splice(i, 0, { t, f })
  }
  const later = (t: number, f: () => void) => push(t, f, end)
  // 보스에 이미 넘긴 작업(DelayMs·DistanceDelayMs 예약, 걸린 도트)은 동료가 만료돼도 안 지움 → 전투 끝까지 (DLL FireOperationToTarget 0x72FC117, Codex 확인).
  // 만료 뒤에도 시전자 참조가 남아 피해가 성립한다고 봄 (미확인 가정: 참조 수명·조건 해제는 모름)
  const laterBoss = (t: number, f: () => void) => push(t, f, env.battleEnd ?? end)

  const who = (s: Sk, i: number, depth = 0): Who => {
    const o = s.raw?.Operations?.[i]
    if (!o || depth > 5 || o.Type === 'GetDamageR' || o.Type === 'GetDotR') return 'boss'
    if (o.TargetType === 'Parent') return who(s, o.ParentOperationNo ?? 1, depth + 1)
    if (o.TargetType === 'Myself') return 'comp'
    if (o.TargetType && o.TargetType !== 'Target') return 'boss'
    const st = s.raw?.SkillTargetType
    return st === 'Friend' || st === 'Ally' ? 'player' : st === 'Myself' ? 'comp' : 'boss'
  }

  // 발동 패시브 (정적 + UsePassiveSkill로 등록된 구간)
  const reg: { p: Sk; s: number; e: number }[] = passives.map(p => ({ p, s: start, e: Infinity }))
  const armed = (type: string, t: number) => reg.filter(x => x.p.triggerType === type && x.s <= t && t < x.e).map(x => x.p)
  const acc = new Map<Sk, number>(), ready = new Map<Sk, number>()
  /** 확률 발동 (ponytail: 기대값은 확률을 누적해 1이 넘을 때 발동, 파이널 어택과 같은 방식. C30 정밀 기대값은 미적용) */
  function chance(p: Sk, t: number) {
    if (t < (ready.get(p) ?? 0)) return false
    if (rng) { if (rng() >= p.triggerChanceRaw / 1000) return false; ready.set(p, t + (p.coolTimeMs ?? 0)); return true }
    const a = (acc.get(p) ?? 0) + p.triggerChanceRaw / 1000
    if (a < 1) { acc.set(p, a); return false }
    acc.set(p, a - 1); ready.set(p, t + (p.coolTimeMs ?? 0)); return true
  }
  /** 발동: 그 종류의 켜진 패시브 중 조건 맞고 확률 통과한 것 실행 (발동된 패시브의 피해는 다시 발동 안 함) */
  const trigger = (type: string, t: number, ctx: Ctx, times = 1) => {
    for (const p of armed(type, t)) for (let k = 0; k < times; k++) if (ok(p.triggerCondition, t, ctx) && chance(p, t)) exec(p, t, { base: false, n: 1, r: rateAt(t), depth: 1 })
  }
  const timer = (p: Sk, from: number, until: number) => {
    const per = p.triggerPeriodMs?.[0]
    if (!per) return
    const tick = (t: number) => later(t, () => { if (t < until) { if (ok(p.triggerCondition, t) && chance(p, t)) exec(p, t, { base: false, n: 1, r: rateAt(t), depth: 1 }); tick(t + per) } })
    tick(from + per) // 첫 발동은 주기 뒤 (Codex 6.3, DLL SkillTriggerManager)
  }
  const armPassive = (pid: number, t: number, dur: number) => {
    const p = SK(pid)
    if (!p) return
    const e = Math.min(end, t + dur)
    reg.push({ p, s: t, e })
    if (p.triggerType === 'OnStart') exec(p, t, { base: false, n: 1, r: rateAt(t), depth: 1 })
    else if (p.triggerType === 'OnTimer') timer(p, t, e)
  }

  // 투사체: 같은 종류 최대 개수를 넘으면 가장 오래된 것을 끝냄. 하위 투사체(ChildProjectileIndices)도 같이 생성.
  // 틱 없으면 닿는 형태로 생길 때 한 번(효과는 사라질 때까지), 있으면 틱마다 최대 발사 수까지 (끝나는 시각과 같은 틱 포함, C34)
  type Live = { pid: string; s: number; e: number; n: number; max: number }
  const projs: Live[] = []
  const fireProj = (p: Live, t: number) => {
    if (p.n >= p.max || t > p.e) return
    p.n++
    for (const sid of D.projectiles[p.pid].SkillIndex ?? []) { const k = SK(sid); if (k && ok(k.triggerCondition, t)) exec(k, t, { base: false, n: 1, r: 1, depth: 0, until: p.e }) } // 조건 맞는 후보만 (캡틴 좌우 포격·전함 C08·C09)
  }
  const create = (pid: string, t: number) => {
    const P = D.projectiles[pid]
    for (const ch of P?.ChildProjectileIndices ?? []) create(String(ch), t)
    if (!P) return
    const same = projs.filter(x => x.pid === pid && x.s <= t && t < x.e)
    if (same.length >= (P.MaxProjectileCount ?? 1e9)) same[0].e = t
    const p: Live = { pid, s: t, e: Math.min(end, t + (P.DurationTimeMs ?? 0)), n: 0, max: P.MaxFireCount ?? 1e9 }
    projs.push(p)
    const tick = Number(P.TickTimeMs?.[0] ?? 0)
    if (!tick) { fireProj(p, t); return }
    const next = (k: number) => later(k, () => { if (k <= p.e && p.n < p.max) { fireProj(p, k); next(k + tick) } })
    next(t + tick)
  }

  /** 지속 피해: 같은 상태를 다시 걸면 앞의 것은 끝남 */
  const dotGen = new Map<string, number>()
  type Opt = { base: boolean; n: number; r: number; depth: number; until?: number }
  /** 피해 기록 (+ 공격 판정: 공격 시·타격 시 발동, 발동된 패시브 피해 제외) */
  const damage = (s: Sk, i: number, t: number, o: Opt) => {
    const fd = fdAt(t)
    // 상시 효과(소환부터 끝까지)는 stats로 따로 넘김 → 타격별 mods엔 시간 효과만 (중복 적용 B03)
    const mods = own(t).filter(x => x.stat !== 'FinalDamage' && x.stat !== 'AttackSpeed' && !(x.s === start && x.e - x.s >= FOREVER)).map(x => [x.stat, x.per * x.n] as [string, number])
    for (const d of s.damage) if (d.operationNo === i) {
      const raw = typeof d.coefficientRawLv1 === 'number' ? d.coefficientRawLv1 : calc(d.coefficientRawLv1, t)
      if (!Number.isFinite(raw)) continue
      const pct = raw / 10 * d.hits * o.n
      const op = s.raw?.Operations?.[i]
      if (op?.Type === 'GetDotR' && d.dotDurationMs && d.dotTickMs) {
        const key = op.State ?? `${s.id}:${i}`, g = (dotGen.get(key) ?? 0) + 1
        dotGen.set(key, g)
        for (let k = t + d.dotTickMs; k <= t + d.dotDurationMs; k += d.dotTickMs) laterBoss(k, () => { if (dotGen.get(key) === g) hits.push({ t: k, pct: pct * fdAt(k), base: false, mods }) })
        continue
      }
      hits.push({ t, pct: pct * fd, base: o.base, mods })
      if (o.depth === 0 && t < end) { trigger('OnAttack', t, { base: o.base, sid: s.id }); trigger('OnHit', t, { base: o.base, sid: s.id }, d.hits) }
    }
  }
  /** 작업 하나 실행 (지연은 이미 반영된 시각 t) */
  const run = (s: Sk, i: number, o: Op, t: number, m: number, opt: Opt) => {
    const to = who(s, i)
    if (!ok(o.EnableCondition, t, { base: false, sid: 0, tgt: to })) return
    const V = o.Values ?? []
    switch (o.Type) {
      case 'GetDamageR': case 'GetDotR': return damage(s, i, t, { ...opt, n: m })
      case 'GetMpR': if (to === 'player' && t < end) mpGain.push([t, Number(V[0]) / 10 * m]); return
      case 'ModSkillEnabled': enabled.add(`${V[0]},${V[1]}`); return
      case 'ModSkillDisabled': disabled.set(`${V[0]},${V[1]}`, t + (s.raw?.Operations?.[o.WatchOperationNo ?? 0]?.DurationMs ?? 0)); return
      case 'UseSkill': case 'UseSkillToTarget': { // 단일 보스: 대상에게 쓰기도 그냥 한 번 (C03)
        const k = Math.max(1, Number(V[1] ?? 1)), u = SK(Number(V[0]))
        if (rng) for (let j = 0; j < k; j++) exec(u, t, { ...opt, base: false, n: m, r: rateAt(t) })
        else exec(u, t, { ...opt, base: false, n: m * k, r: rateAt(t) })
        return
      }
      case 'UsePassiveSkill': return armPassive(Number(V[0]), t, o.DurationMs ?? FOREVER)
      case 'CreateProjectile': return create(String(V[0]), t)
      case 'FireProjectile': { // 살아 있는 투사체에 즉시 발사 (다크나이트 비홀더 C04)
        const live = projs.filter(x => x.pid === String(V[0]) && x.s <= t && t <= x.e)
        for (const p of live) for (let j = 0; j < Math.max(1, Number(V[1] ?? 1)); j++) fireProj(p, t)
        return
      }
      case 'SetSkill': // 다음 스킬 바꾸기 (섀도어 810440 → 30% 810442)
        if (V[2] === 'SkillNextSkillIndex') nextAlt.set(Number(V[0]), { id: Number(V[3]), p: Number(o.FireChance ?? 1000) / 1000 * m, e: t + (o.DurationMs ?? 0) })
        return
      case 'State':
        apply(to, o.State ?? `${s.id}:${i}`, '', 0, t, o.DurationMs ?? FOREVER)
        if (/WatchCondition/.test(o.Flag ?? '') && o.EnableCondition) effs[effs.length - 1].watch = o.EnableCondition
        return
      case 'ClearState': clear(String(V[0]), t); return
      case 'Stun':
        if (to !== 'boss' || ccImmune) return // CC 면역이면 기절도, 기절 시 발동도 없음 (C15)
        stun.push([t, t + (o.DurationMs ?? 0)])
        trigger('OnEnemyState', t, { base: false, sid: s.id, cc: true })
        return
      case 'ModStatOnTick': { // 틱마다 한 중첩씩 (보마 관통 C12)
        const stat = String(V[0]), per = Number(V[1]) / 10, max = Number(V[2] ?? 1), tick = o.TickTimeMs ?? 1000, key = `${s.id}:${i}`
        const stop = Math.min(end, t + (o.DurationMs ?? FOREVER))
        const step = (k: number) => later(k, () => { if (k < stop) { apply(to, key, stat, per, k, FOREVER, max); step(k + tick) } })
        step(t + tick)
        return
      }
      case 'ModStat': case 'ModStatR': {
        const stat = o.Type === 'ModStat' ? String(V[0]) : V[0] === 'Attack' ? 'AttackR' : V[0] === 'Defence' ? 'DefenceR' : null // ponytail: 다른 ModStatR은 무시
        if (!stat) return
        const v = calc(String(V[1]), t) / (stat === 'HitChance' ? 1 : 10) // 명중은 정수 단위 (relic.ts와 같음)
        if (!Number.isFinite(v)) return
        let dur = o.DurationMs ?? (o.WatchOperationNo ? s.raw?.Operations?.[o.WatchOperationNo]?.DurationMs : null) ?? FOREVER // 지켜보는 작업이 있으면 그 지속만큼
        if (dur >= FOREVER && opt.until != null) dur = opt.until - t // 투사체 안에서 건 상시 효과는 투사체가 사라질 때까지
        apply(to, o.State ?? `${s.id}:${i}`, stat, v * m, t, dur)
        // 비숍 'MP 50% 이상이면': 걸리는 순간 내 실제 MP로 판정하게 표시만 (MP는 시전 루프가 앎)
        const mm = to === 'player' && o.EnableCondition?.match(/MpRatio\)\s*>=\s*(\d+)/)
        if (mm) effs[effs.length - 1].mpMin = +mm[1] / 10
        return
      }
      case 'Dispel': { // 보스 버프 해제 (ponytail: Random → 지금 걸린 것 중 앞에서부터 N개)
        if (to !== 'boss' || !env.bossBuff) return
        let k = Math.max(1, Number(V[1] ?? 1))
        for (const w of env.bossBuff) if (k > 0 && w[0] <= t && t < w[1]) { w[1] = t; k-- }
        return
      }
      case 'Cleanse': { // 내 기절·빙결 정화 (보스 CC는 플레이어에게만 와서 대상은 늘 나로 봄)
        let k = Math.max(1, Number(V[1] ?? 1))
        for (const w of env.playerCc ?? []) if (k > 0 && w[0] <= t && t < w[1]) { w[1] = t; k-- }
        return
      }
      case 'RemovePassiveSkill': for (const x of reg) if (x.p.id === Number(V[0]) && x.s <= t && t < x.e) x.e = t; return
    }
  }
  /** 스킬 실행: 틱마다(공속 반영) 그 틱의 작업. "500[1]" = 500ms에 작업 1만, 숫자만 = 전부 (docs/companion-combat.md 7).
   *  작업 지연(DelayMs + QueueDelayMs, SyncQueueDelayBySkillSpeed면 공속 반영)은 부모 작업 지연에 더함 (C31·C32·C33).
   *  FireRatio 달린 작업들은 활성인 것 중 하나를 가중 선택 → 기대값으로 나눔 */
  function exec(s: Sk | undefined, t0: number, opt: Opt): void {
    if (!s) return
    const ops = s.raw?.Operations ?? []
    const ticks = s.raw?.TickTimeMs?.length ? s.raw.TickTimeMs : ['0']
    const delay = (i: number, depth = 0): number => {
      const o = ops[i]
      if (!o || depth > 5) return 0
      const q = queueMs(o.QueueDelayMs) / (/SyncQueueDelayBySkillSpeed/.test(o.Flag ?? '') ? opt.r : 1)
      return reserveMs(o.DelayMs, o.DistanceDelayMs) + q + (o.ParentOperationNo && o.ParentOperationNo !== i ? delay(o.ParentOperationNo, depth + 1) : 0)
    }
    for (const tk of ticks) {
      const [, ms, list] = /^(\d+)(?:\[([\d:]+)\])?$/.exec(String(tk)) ?? ['', '0']
      const t = t0 + Number(ms) / opt.r
      const on = (o: Op | null, i: number): o is Op => !!o && (!list || list.split(':').includes(String(i)))
        && !(o.Flag === 'Disabled' && !enabled.has(`${s.id},${i}`)) && !((disabled.get(`${s.id},${i}`) ?? -1) > t)
      const frSum = ops.reduce((a, o, i) => a + (on(o, i) && o.FireRatio && ok(o.EnableCondition, t) ? Number(o.FireRatio) : 0), 0)
      let roll = rng ? rng() * frSum : -1 // 굴릴 때: 누적 가중치가 roll을 넘는 첫 작업 하나만
      ops.forEach((o, i) => {
        if (!on(o, i)) return
        if (o.FireRatio) {
          if (!ok(o.EnableCondition, t)) return
          if (rng) { if (roll < 0) return; roll -= Number(o.FireRatio); if (roll >= 0) return; roll = -1 }
        }
        const m = opt.n * (o.FireRatio && !rng ? Number(o.FireRatio) / frSum : 1)
        const at = t + delay(i)
        if (at === t) return run(s, i, o, t, m, opt)
        // 보스 피해: 큐 대기(시전자 쪽)는 동료가 있어야 통과, 그 뒤 예약 지연(대상 쪽)은 동료가 사라져도 진행
        const resv = reserveMs(o.DelayMs, o.DistanceDelayMs)
        if (resv > 0 && (o.Type === 'GetDamageR' || o.Type === 'GetDotR') && who(s, i) === 'boss') later(at - resv, () => laterBoss(at, () => run(s, i, o, at, m, opt)))
        else later(at, () => run(s, i, o, at, m, opt))
      })
    }
  }

  // 시전: 쿨 돈 액티브 먼저, 없으면 기본 공격. 다음 스킬(NextSkillIndex)이 있으면 바로 이어서 (SetSkill로 바뀐 건 확률만큼)
  const nextAlt = new Map<number, { id: number; p: number; e: number }>()
  const cd = new Map<Sk, number>()
  let chain: Sk | null = null, chainFrom = 0
  const cast = (t: number) => later(t, () => {
    let s: Sk | undefined, n = 1
    if (chain) {
      s = chain; chain = null
      const alt = nextAlt.get(chainFrom)
      if (alt && t <= alt.e + 1000) { // ponytail: 바뀐 다음 스킬은 확률만큼 나눠 실행 (굴릴 때는 하나만)
        nextAlt.delete(chainFrom)
        if (rng) { if (rng() < alt.p) s = SK(alt.id) ?? s }
        else { exec(SK(alt.id), t, { base: false, n: alt.p, r: rateAt(t), depth: 0 }); n = 1 - alt.p }
      }
    } else s = casts.find(x => (cd.get(x) ?? 0) <= t) ?? base
    if (!s) return
    const r = rateAt(t)
    if (s !== base && s.coolTimeMs) cd.set(s, t + s.coolTimeMs)
    exec(s, t, { base: s === base, n, r, depth: 0 })
    // 스킬 사용 시 발동: 대체 기본 공격 포함 (C18), 조건식에서 SkillIndex·IsBaseAttack 판정
    const tick = t + (parseInt(String(s.raw?.TickTimeMs?.[0] ?? s.ticksMs[0] ?? 0)) || 0) / r
    later(tick, () => trigger('OnActiveSkill', tick, { base: s === base, sid: s.id }))
    if (s.raw?.NextSkillIndex && SK(s.raw.NextSkillIndex)) { chain = SK(s.raw.NextSkillIndex); chainFrom = s.id }
    cast(t + Math.max(100, (s.durationMs ?? 1000) / r))
  })

  for (const p of passives) if (p.triggerType === 'OnStart') exec(p, start, { base: false, n: 1, r: rate, depth: 1 }) // 상시 효과·스킬 켜기 먼저
  for (const p of passives) if (p.triggerType === 'OnTimer') timer(p, start, end)
  exec(SK((c as Comp & { enterSkillId?: number }).enterSkillId ?? 0), start, { base: false, n: 1, r: rate, depth: 0 }) // 등장 효과
  // 내가 기절·빙결에 걸리는 순간 OnState 발동 (나이트워커 4차 정화)
  for (const [a] of env.playerCc ?? []) if (a >= start) later(a, () => trigger('OnState', a, { base: false, sid: 0, cc: true }))
  cast(start)
  while (queue.length) queue.shift()!.f()

  // 효과를 결과로: 보스 Weakness·방어력 감소, 플레이어 버프, 동료 상시 스탯 (최종뎀은 효과별 곱을 % 하나로)
  let fdPerm = 1
  for (const x of effs) {
    if (!x.stat || x.e <= x.s) continue
    if (x.who !== 'comp' && x.e - x.s >= FOREVER) x.e = Math.min(x.e, end) // 상시(패시브) 효과는 소환 해제 때 사라짐 (사용자 확인 2026-12-15)
    if (x.e <= x.s) continue
    const v = x.per * x.n
    if (x.who === 'boss') { if (x.stat === 'Weakness') weak.push([x.s, x.e, v * 10]); else if (x.stat === 'DefenceR') def.push([x.s, x.e, v]) }
    else if (x.who === 'player') player.push({ s: x.s, e: x.e, stat: x.stat, v, state: x.key.includes(':') ? undefined : x.key, mpMin: x.mpMin })
    else if (x.e - x.s >= FOREVER && x.s === start) {
      if (x.stat === 'FinalDamage') fdPerm *= 1 + v / 100
      else stats[x.stat] = (stats[x.stat] ?? 0) + v
    }
  }
  if (fdPerm !== 1) stats.FinalDamage = (fdPerm - 1) * 100
  return { hits, stats, weak, stun, player, def, mpGain }
}

export const SUMMON_AT = 6000, SUMMON_COOL = 90000
