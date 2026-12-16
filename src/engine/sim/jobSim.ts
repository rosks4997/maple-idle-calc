// 바이퍼 외 직업 보스전 시뮬: Codex 추출 스킬 작업(Operations)을 그대로 해석 (자료 docs/<job>-combat.md, scripts/slim-jobs.mjs).
// 손으로 맞춘 바이퍼(viper.ts)와 달리 인게임 대조 전 = 미검증. 모르는 작업 종류는 건너뛰고 unsupported에 모음
// 해석하는 것: 피해(GetDamageR·GetDotR), 나·적 스탯 버프(ModStat·ModStatR·ModStatOnTick), 상태 중첩·지우기, 연계 스킬·투사체,
// 공격 시·액티브 사용 시·타이머·상태 발동 패시브(확률은 기대값 누적), 스킬별 최종뎀(메이플 용사), 차수 스킬 레벨 버프
// + Codex 보완 규칙(docs/job-sim-rules.md): 피해 파이프라인 채널, 계수 매크로, 스킬 교체·값 덮어쓰기·작업 끄기, 투사체 보정·발사, 서번트 복제, 쿨 줄이기, 중첩 상한
// ponytail: MP 회복 패시브는 안 넣음. 버프 지속시간(87)은 Buff 상태만 늘림 (B13)
import { DIST_MM, MOVE_ONLY, addState, queueMs, reserveMs, at, curve as F, isBuffState, jobData, masteryMods, type Iv, type JSkill, type Op } from './jobData'
import { avoidChance } from './damage'
import { optionOf } from './statCode'
import type { Ctx, Hit, Hooks } from './sim'

const PER_TICK = new Set(['GetDamageR', 'GetDotR', 'UseSkill', 'UseSkillToTarget', 'CreateProjectile', 'CreateServantProjectile', 'FireProjectile', 'State'])
const jobOf = (id: number) => Math.floor(id / 1000) % 10
const num = (v?: string | number) => v != null && /^-?\d+(\.\d+)?$/.test(String(v)) ? +v : null
const flagsOf = (o: { Flag?: string } | null | undefined) => (o?.Flag ?? '').split(/,\s*/)
const FOREVER = 9e7
const ATTR: Record<string, number> = {}
const attrBits = (a?: string | null) => (a ?? '').split(/,\s*/).filter(Boolean).reduce((m, x) => m | (1 << (ATTR[x] ??= Object.keys(ATTR).length)), 0)

/**
 * 식 계산기 (조건·계수·파이프라인 값): || && 비교 & + - * / 괄호, 숫자·'문자열'·이름(TargetCreature 같은 낱말은 그대로 문자열),
 * $함수(인자;…)·$Trigger.X, #if(조건;참;거짓)·$Max·$Min, #매크로(인자) = macros 틀({0}…)을 펼쳐 계산. 값은 look이 줌
 */
type Look = (name: string, args: string[]) => number | string
type Fn = (look: Look) => number | string
const COMPILED = new WeakMap<Record<string, string>, Map<string, Fn>>() // 식은 한 번만 쪼개 함수로 (타격마다 계산)
const NO_MACROS = {}
export function evalExpr(src: string, look: Look, macros: Record<string, string> = NO_MACROS): number | string {
  let cache = COMPILED.get(macros)
  if (!cache) COMPILED.set(macros, cache = new Map())
  let fn = cache.get(src)
  if (!fn) cache.set(src, fn = compile(src, macros))
  return fn(look)
}
function compile(src: string, macros: Record<string, string>): Fn {
  const toks = src.match(/'[^']*'|\d+(?:\.\d+)?|[$#]?\w+(?:\.\w+)?|\|\||&&|==|!=|>=|<=|[<>()&+\-*/;,|]/g) ?? []
  let i = 0
  const call = (name: string): Fn => {
    i++ // (
    const args: Fn[] = []
    while (i < toks.length && toks[i] !== ')') { args.push(or()); if (toks[i] === ';' || toks[i] === ',') i++ }
    i++ // )
    const bare = name.slice(1), m = macros[bare]
    if (bare === 'if') return L => +args[0](L) ? args[1](L) : args[2](L)
    if (bare === 'Max') return L => Math.max(...args.map(f => +f(L)))
    if (bare === 'Min') return L => Math.min(...args.map(f => +f(L)))
    if (name[0] === '#' && m) return L => evalExpr(m.replace(/\{(\d+)\}/g, (_, k) => String(args[+k](L))), L, macros)
    return L => L(bare, args.map(f => String(f(L))))
  }
  const prim = (): Fn => {
    const t = toks[i++]
    if (t == null) return () => 0
    if (t === '(') { const v = or(); i++; return v }
    if (t === '-') { const f = prim(); return L => -f(L) }
    if (t[0] === "'") { const v = t.slice(1, -1); return () => v }
    if (/^\d/.test(t)) { const v = +t; return () => v }
    if (toks[i] === '(' && /^[$#]/.test(t)) return call(t)
    if (t[0] === '$' || t.includes('.')) { const n = t.replace(/^\$/, ''); return L => L(n, []) }
    return () => t
  }
  const loop = (next: () => Fn, ops: string[], f: (op: string, a: number | string, b: number | string) => number | string) => (): Fn => {
    let a = next()
    while (ops.includes(toks[i])) { const op = toks[i++], x = a, b = next(); a = L => f(op, x(L), b(L)) }
    return a
  }
  const mul = loop(prim, ['*', '/'], (op, a, b) => op === '*' ? +a * +b : +a / +b)
  const sum = loop(mul, ['+', '-'], (op, a, b) => op === '+' ? +a + +b : +a - +b)
  const bit = loop(sum, ['&'], (_, a, b) => +a & +b)
  const cmp = loop(bit, ['==', '!=', '>=', '<=', '>', '<'], (op, a, b) => // eslint-disable-next-line eqeqeq
    +(op === '==' ? a == b : op === '!=' ? a != b : op === '>=' ? +a >= +b : op === '<=' ? +a <= +b : op === '>' ? +a > +b : +a < +b))
  const and = loop(cmp, ['&&'], (_, a, b) => +(!!+a && !!+b))
  function or(): Fn { return loop(and, ['||'], (_, a, b) => +(!!+a || !!+b))() }
  return or()
}
export const evalCond = (src: string, look: Look, macros?: Record<string, string>) => !!+evalExpr(src, look, macros)

/** 스킬 MP 소모 (곡선 20, docs/<job>-combat.md 강화와 MP) */
export const jobMpCost = (s: JSkill | undefined, lv: number) => !s?.mp ? 0 : s.mpFixed ? s.mp : s.mp + Math.trunc(s.mp * (F(20, lv) - 1000) / 1000)

type Trig = { sid: number; base: boolean; dot: boolean; state?: string }

export function jobHooks({ inp, T, tr, hits, ready, coolLen, rateAt }: Ctx): Hooks {
  const D = jobData(inp.job)
  const SK = (id: number): JSkill | undefined => D.skills[id]
  const has = (m: number) => inp.masteries.has(m)
  const learned = (id: number) => { const s = SK(id); return !!s && (s.req ?? 0) <= inp.charLevel }
  // 마스터리 + 배운 시작 패시브의 스킬 수정(ModSkill·ModSkillEnabled 등)
  const { giveOp, hitsAdd, bossAdd, bossAddOp, coolAdd, coolMul, durAdd, durMul, valAdd, chanceAdd, enabled } = masteryMods([
    ...D.masteries.filter(m => has(m.id)).map(m => m.ops),
    ...Object.entries(D.skills).filter(([id, s]) => s.trig === 'OnStart' && s.type === 'PassiveSkill' && learned(+id)).map(([, s]) => s.ops)])
  const lvBuf: Iv[][] = [[], [], [], [], []] // 차수별 스킬 레벨 버프 (컴뱃 오더스)
  const lvOf = (id: number, t = 0) => {
    const j = jobOf(SK(id)?.src ?? id)
    return j >= 1 && j <= 4 ? inp.baseLevels[j - 1] + inp.bonus[j - 1] + inp.allBonus + at(lvBuf[j], t).reduce((a, x) => a + x.v, 0) : 1
  }
  const unsupported = new Set<string>()
  const states: Record<string, Iv[]> = {}
  // 시간 구간으로 켜지는 스킬 수정 (마스터리·시작 패시브는 처음부터 끝까지). 키는 스킬:작업
  const capAdd: Record<string, number> = {} // 상태 최대 중첩 +n (ModStateMaxStack·ModFiredStateMaxStack)
  const cap = (name: string) => (D.states[name] ?? 1) + (capAdd[name] ?? 0)
  const off: Record<string, Iv[]> = {} // ModSkillDisabled
  const change: { from: number; to: number; s: number; e: number }[] = [] // ChangeSkill (마지막 등록이 우선)
  const sets: { k: string; v: string; s: number; e: number }[] = [] // SetSkill: 스킬:작업:필드:칸 ← 값·식
  const pipes: { sid: number; op: number; attr?: string; stat: string; expr: string; from: number; s: number; e: number }[] = [] // 피해 파이프라인 채널
  const projMod: Record<string, { add: number; r: number }> = {} // 투사체:필드:칸 → 고정·비율 합
  const servants: Record<string, Iv[]> = {}, servantSkill: { slot: string; orig: number; copy: number; ratio: number; dot: boolean; s: number; e: number }[] = []
  const isOff = (sid: number, op: number, t: number) => at(off[`${sid}:${op}`] ?? [], t).length > 0
  const changeOf = (id: number, t: number) => change.filter(c => c.from === id && c.s <= t && t < c.e).pop()?.to ?? id
  const setOf = (k: string, t: number) => sets.filter(x => x.k === k && x.s <= t && t < x.e).pop()?.v
  const count = (name: string, t: number) => Math.min(cap(name), at(states[name] ?? [], t).length)
  const projLive: Record<string, (Iv & { n: number; max: number; pid: number; mul: number; dot: boolean; cut?: boolean; b?: boolean })[]> = {}
  const passives = Object.entries(D.skills).map(([id, s]) => ({ id: +id, s })).filter(({ id, s }) => s.trig && (s.req == null || learned(id)))
  // 발동 패시브가 켜져 있는 것: 배운 패시브 스킬 + 배운 마스터리의 효과 스킬 (+ UsePassiveSkill로 켜진 구간)
  const heroRoots = new Set(passives.filter(p => p.s.type === 'PassiveSkill').map(p => p.id))
  // + 다른 스킬에 딸린 발동 효과(레벨 출처 스킬을 배웠으면, 예: 솔루나 타임 → 솔루나 타임 연계).
  //   단 마스터리 효과(배운 것만)와 UsePassiveSkill로 켜는 것(그 구간만, 예: 다크니스 연계)은 제외
  const mastEff = new Set(D.masteries.map(m => m.eff)), switched = new Set<number>()
  for (const s of Object.values(D.skills)) for (const o of s.ops) if (o?.Type === 'UsePassiveSkill') switched.add(+(o.Values?.[0] ?? 0))
  const roots = new Set([...heroRoots, ...D.masteries.filter(m => has(m.id) && m.eff).map(m => m.eff!),
    ...passives.filter(p => !p.s.type && p.s.src && p.s.src !== p.id && learned(p.s.src) && !mastEff.has(p.id) && !switched.has(p.id)).map(p => p.id)])
  const windows: Record<number, Iv[]> = {} // UsePassiveSkill로 켜진 발동 패시브 구간
  const active = (id: number, t: number) => roots.has(id) || (windows[id] ?? []).some(w => w.s <= t && t < w.e)
  const gv = (sid: number, op: number) => 1 + ((giveOp[`${sid}:0`] ?? 0) + (op ? giveOp[`${sid}:${op}`] ?? 0 : 0)) / 1000 // 스킬별 피해 보정 (작업 0 = 전체)
  const on = (sid: number, i: number, o: Op, t = 0) => (!flagsOf(o).includes('Disabled') || enabled.has(`${sid}:${i}`)) && !isOff(sid, i, t)

  // 스킬별 최종 데미지: 배운 패시브의 ModSkillStat FinalDamage (메이플 용사). 키 `스킬:작업` (0 = 스킬 전체)
  const skillFd: Record<string, number> = {}
  for (const { id, s } of passives) for (const o of s.ops) {
    if (o?.Type !== 'ModSkillStat' || o.Values?.[2] !== 'FinalDamage') continue
    const [sid, op, , v] = o.Values, lf = o.ValueLevelFactors
    const k = `${sid}:${op}`
    skillFd[k] = (skillFd[k] ?? 0) + Math.trunc(+v * (lf?.[0] === 3 ? F(lf[1], lvOf(id)) : 1000) / 1000) / 10
  }

  let trig: Trig = { sid: 0, base: false, dot: false }
  let fireCount = 1
  const look = (t: number) => (name: string, args: string[]): number | string => {
    const last = args[args.length - 1]
    switch (name) {
      case 'CreatureStateCount': case 'CreatureStateCountByFiredCreature': return count(last, t)
      case 'CreatureStateMaxCount': case 'CreatureFiredStateMaxCount': return cap(last)
      case 'CreatureIsBoss': return inp.target.isBoss ? 1 : 0
      case 'CreatureBossCount': return inp.target.isBoss ? 1 : 0
      case 'CreatureFinalStat': return last === 'AttackSpeed' ? Math.round((rateAt(t) - 1) * 1000) : last === 'BuffDurationRatio' ? inp.buffRaw ?? 0 : 1000 // 공속 raw, HP·MP 가득 가정 (캡틴 120215 투사체 지속)
      case 'CreatureAllyCount': return 0
      case 'CreatureEnemyCount': case 'EnemyCreatureCountInArea': case 'EnemyCreatureCountInRectArea': return 1
      case 'CreatureProjectileCount': return at(projLive[last] ?? [], t).length
      case 'CreatureHasPassiveSkill': return learned(+last) ? 1 : 0
      case 'CreatureSkillCoolTime': return Math.max(0, (ready[+last] ?? 0) - t)
      case 'CreatureIsGround': case 'ExistCreatureInProjectileArea': case 'HpRatioMoreOrEqual': case 'CheckProjectileDistanceX': case 'CheckProjectileDistanceY': return 1
      case 'CreatureIsStateImmune': return inp.ccImmune ? 1 : 0
      case 'CreatureAttrStateCount': return at(tr.stun, t).length
      case 'ProjectileFireCount': return fireCount
      case 'Trigger.SkillIndex': return trig.sid
      case 'Trigger.IsBaseAttack': return trig.base ? 1 : 0
      case 'Trigger.DamageFlag': return (trig.base ? 1 : 0) | (trig.dot ? 2 : 0)
      case 'DamageFlag.BaseAttack': return 1
      case 'Trigger.SkillAttrFlag': return attrBits(SK(trig.sid)?.attr)
      case 'Trigger.StateName': return trig.state ?? ''
      case 'Trigger.StateFlag': case 'StateAttrFlag.CC': return 0
      default:
        if (name.startsWith('SkillAttrFlag.')) return attrBits(name.slice(14))
        if (['CreatureIsAir', 'IsFlyMode', 'HpRatioLess', 'CheckDungeonType', 'CheckIsTrial', 'ProjectilePosition', 'CreaturePosition'].includes(name)) return 0
        unsupported.add(`조건 ${name}`); return 1
    }
  }
  const cond = (expr: string | null | undefined, t: number) => !expr || evalCond(expr, look(t), D.macros)
  const calc = (expr: string, t: number) => +evalExpr(expr, look(t), D.macros) || 0

  /** 나·적 스탯 구간. v = raw (1000 = 100%) */
  const statBuff = (sid: number, type: string, stat: string, v: number, s: number, e: number, state?: string) => {
    const max = state ? cap(state) : 1
    if (state) addState((states[state] ??= []), { s, e, v: 1, state }, max)
    let shown = true
    if (stat === 'Weakness') addState(tr.weak, { s, e, v, state }, max)
    else if (stat === 'FinalDamage') addState(tr.fd, { s, e, v: v / 10, state }, max)
    else if (stat === 'AttackSpeed') addState(tr.as, { s, e, v, state }, max)
    else if (type === 'ModStatR' && stat === 'Attack') addState(tr.dice, { s, e, v: v / 10, state }, max)
    else if (/^Jobstep[1-4]SkillLevel$/i.test(stat)) lvBuf[+stat[7]].push({ s, e, v })
    else {
      const o = type === 'ModStat' ? optionOf(stat, v / 10, inp.charLevel, inp.stats.subStat) : null
      if (o) addState(tr.pmods, { s, e, mods: [o], state }, max)
      else shown = false // 방어·HP·이동 같은 보스 딜과 무관한 스탯
    }
    if (shown && stat !== 'Weakness') addState((tr.buffs[SK(sid)?.name ?? '마스터리 효과'] ??= []), { s, e, v: 1, state: String(sid) })
  }

  type Dot = Iv & { nx: number; sid: number; pct: number; watch?: string; hs?: Hit[]; st?: string }
  const dots: Record<string, Dot[]> = {} // 지속 피해 중첩 (상태 이름 또는 스킬:작업)
  const watched: Dot[] = [] // 조건이 깨지면 끝나는 도트 (WatchCondition + ExpireOnConditionFail): 전투 뒤 상태 기록으로 틱마다 확인
  /**
   * 조건 감시 도트를 다시 걸기 전에: t까지 조건이 깨진 중첩은 깨진 틱에 끝냄 (그 상태도) → '도트 0개면 생성' 조건이 다시 맞음.
   * 안 하면 표식이 끝난 뒤에도 끝나지 않은 도트가 남아 다시 못 걸던 것 (A11). 깨진 뒤 피해는 end()가 버림
   */
  const expireWatched = (t: number) => {
    for (const x of watched) {
      if (x.e <= t) continue
      const h = x.hs!.find(h => h.t <= t && !cond(x.watch, h.t))
      if (!h) continue
      const old = x.e
      x.e = h.t
      if (x.st) for (const z of states[x.st] ?? []) if (z.e === old && z.s <= h.t) z.e = h.t
    }
  }
  let inProc = 0
  /** 스킬 발동: 작업을 순서대로. t0 = 시전 시작(액티브) 또는 발동 시각, r = 공속 배율, base = 기본 공격 */
  let depth = 0
  const pick: Record<number, number> = {}
  const fire = (sid0: number, t0: number, r: number, base: boolean) => {
    const sid = changeOf(sid0, t0), s = SK(sid)
    if (!s || t0 >= T || depth > 6) return // 연계·투사체가 자기를 다시 부르는 고리 방지
    depth++
    const ran0: boolean[] = []
    // FireRatio 작업 묶음은 비율대로 하나만: 고르게 퍼지는 수열(황금비)로 돌아가며 고름 (rng 있으면 굴림)
    const ratios = s.ops.map(o => +(o?.FireRatio ?? 0)), rsum = ratios.reduce((a, b) => a + b, 0)
    let pickAt = -1
    if (rsum) {
      const u = inp.rng ? inp.rng() : (pick[sid] = ((pick[sid] ?? 0) + 0.6180339887) % 1)
      let acc = 0; pickAt = ratios.findIndex(x => (acc += x / rsum) > u && x > 0)
    }
    // 스킬의 틱마다 작업 실행 (천공의 노래 13틱 × 연계 등). 틱에 작업 목록('600[1:3]')이 있으면 그 작업만 (UpdateFireSkill, Codex 확인).
    // 목록 없는 틱은 피해·연계·투사체·상태만 틱마다, 나머지(버프·쿨·등록)는 첫 틱 한 번
    const ticks = s.ticks.length ? s.ticks : [0]
    ticks.forEach((tk, k) => {
      const t1 = t0 + tk / r
      if (t1 >= T) return
      const tops = s.tickOps?.[k]
      const ran: boolean[] = []
      expireWatched(t1) // '도트 0개면 생성' 같은 조건보다 먼저
      s.ops.forEach((o, i) => {
        if (!o || !on(sid, i, o, t1)) return
        if (ratios[i] && i !== pickAt) return
        if (tops && !tops.includes(i)) return
        if (k > 0 && !tops && !PER_TICK.has(o.Type)) { ran[i] = ran0[i]; return }
        if (o.ParentOperationNo && !ran[o.ParentOperationNo]) return
        if (o.WatchOperationNo && !ran[o.WatchOperationNo]) return
        if (!cond(o.EnableCondition, t1)) return
        if (flagsOf(o).includes('ExcludeTarget') || o.TargetType === 'Friend') return
        ran[i] = true
        if (k === 0) ran0[i] = true
        // 큐 지연 (SyncQueueDelayBySkillSpeed면 공속 반영) + 예약 지연(거리 포함). 피해는 damage()가 따로 (B12: 캡틴 전함 3초 뒤 등)
        const q = queueMs(o.QueueDelayMs)
        const at0 = t1 + reserveMs(o.DelayMs, o.DistanceDelayMs) + (/SyncQueueDelayBySkillSpeed/.test(o.Flag ?? '') ? q / r : q)
        const ref = o.WatchOperationNo ? s.ops[o.WatchOperationNo] : o.ParentOperationNo ? s.ops[o.ParentOperationNo] : null
        const rawDur = o.DurationMs ?? ref?.DurationMs ?? 0
        // 비율(마스터리 ModSkillR + 버프 지속시간 87)은 더해서 한 번 곱하고 고정 증가(ModSkill)는 그 뒤 (B13, DLL CalculateFinalDurationMs).
        // 감시 작업은 감시하는 작업의 상태로 (따라서 끝남, 중복 연장 없음)
        const bRaw = isBuffState(inp.job, o.WatchOperationNo ? ref?.State : o.State ?? ref?.State) ? inp.buffRaw ?? 0 : 0
        const dur = rawDur >= FOREVER ? T : Math.trunc(rawDur * (1000 + Math.round(((durMul[sid] ?? 1) - 1) * 1000) + bRaw) / 1000) + (durAdd[sid] ?? 0)
        const V = (k: number) => setOf(`${sid}:${i}:Value:${k}`, at0) ?? o.Values?.[k]
        const val = (k = 1) => {
          const raw = V(k)
          const v = num(raw) ?? (raw != null && /[$#(]/.test(String(raw)) ? calc(String(raw), at0) : null) // 식(#매크로 등)이면 그때 상태로
          if (v == null) return null
          const lf = o.ValueLevelFactors
          return (lf?.[0] === k ? Math.trunc(v * F(lf[1], lvOf(sid, at0)) / 1000) : v) + (valAdd[`${sid}:${i}:${k}`] ?? 0)
        }
        switch (o.Type) {
          case 'GetDamageR': damage(sid, i, k, ticks.length, t0, r, base); break
          case 'GetDotR': {
            // 지속 피해 = 상태 중첩 하나씩 따로 (최대 중첩까지 새로, 꽉 차면 있는 것들 연장). 중첩 수는 조건·피해 채널에서 셈
            const v = val(0), tick = o.TickTimeMs; if (!v || !tick) break
            const key = o.State ?? `${sid}:${i}`, max = o.State ? cap(o.State) : 1, end = Math.min(T, at0 + dur)
            const list = (dots[key] ??= []), live = list.filter(x => x.e > at0), pct = v / 10 * gv(sid, i)
            // 중첩마다 자기 스킬·계수·다음 틱을 들고 감 (연장해도 틱 간격 유지, 다른 스킬 계수로 안 바뀜)
            const run = (x: Dot, to: number) => {
              for (; x.nx <= to && x.nx < T; x.nx += tick) { const h: Hit = { t: x.nx, c: x.nx, sid: x.sid, pct: x.pct, base: false, boss: bossAdd[x.sid] ?? 0, dot: true }; hits.push(h); x.hs?.push(h) }
            }
            const fl = flagsOf(o), watch = fl.includes('WatchCondition') && fl.includes('ExpireOnConditionFail') && o.EnableCondition ? o.EnableCondition : undefined
            const add = Math.max(1, +(o.AddStateCount ?? 1) || 1) // 한 번에 여러 중첩 (예: 불독 53033 = 3)
            for (let q = 0; q < add && live.length < max; q++) {
              const x: Dot = { s: at0, e: end, v: 1, nx: at0 + tick, sid, pct, watch, hs: watch ? [] : undefined, st: o.State }
              list.push(x); live.push(x); if (watch) watched.push(x); run(x, end)
            }
            if (live.length >= max) for (const x of live) if (end > x.e) { x.e = end; run(x, end) }
            if (o.State) for (let q = 0; q < add; q++) addState((states[o.State] ??= []), { s: at0, e: end, v: 1, state: o.State }, max)
            break
          }
          case 'ModStat': case 'ModStatR': {
            const v = val(); if (v == null || !o.Values) break
            if (s.trig === 'OnStart') break // 시작 패시브 스탯 = 스탯창에 이미 있음
            const cm = o.Values[0] === 'CriticalPower' && String(V(1)).match(/^\$CreatureFinalStat\(\w+;CriticalPower\)\s*\*\s*(\d+)\s*\/\s*1000$/)
            if (cm) { addState((tr.critMul ??= []), { s: at0, e: Math.min(T + 1, at0 + dur), v: +cm[1] / 1000, state: o.State }); addState((tr.buffs[SK(sid)?.name ?? ''] ??= []), { s: at0, e: Math.min(T + 1, at0 + dur), v: 1, state: String(sid) }); break }
            // 상태 이름 없는 감시 작업(쉐도우 모멘텀 '중첩 × 40')은 작업마다 하나: 다시 걸리면 새 값으로 바뀜 (겹쳐 더하지 않음)
            statBuff(sid, o.Type, o.Values[0], v, at0, Math.min(T + 1, at0 + dur), o.State ?? (o.WatchOperationNo ? `${sid}:${i}` : undefined))
            break
          }
          case 'ModStatOnTick': {
            const per = val(); if (!per || !o.Values || !o.TickTimeMs) break
            const end = at0 + dur
            for (let k = at0 + o.TickTimeMs; k < end && k < T; k += o.TickTimeMs) statBuff(sid, 'ModStat', o.Values[0], per, k, end)
            break
          }
          case 'State': if (o.State) addState((states[o.State] ??= []), { s: at0, e: at0 + (dur || 1), v: 1, state: o.State }, cap(o.State)); break
          case 'ClearState': for (const x of states[o.Values?.[0] ?? ''] ?? []) if (x.e > at0) x.e = at0; break
          case 'UseSkill': case 'UseSkillToTarget': fire(+(V(0) ?? 0), at0, r, false); break
          case 'UsePassiveSkill': {
            const p = +(V(0) ?? 0), ps = SK(p)
            if (ps?.trig === 'OnTimer') timer(p, at0)
            else (windows[p] ??= []).push({ s: at0, e: at0 + (dur || T), v: 1 })
            break
          }
          case 'CreateProjectile': projectile(+(V(0) ?? 0), at0); break
          case 'CreateServantProjectile': { // 서번트 슬롯이 열려 있으면 같은 틱에 복제 투사체 (200ms는 투사체 자체 틱, Follow는 이동 지연이라 안 더함). 피해 × 비율, 스탯은 맞는 때 내 것
            const slot = String(V(0)), sv = at(servants[slot] ?? [], at0)[0]
            if (sv) for (const x of servantSkill) if (x.slot === slot && x.orig === sid && x.s <= at0 && at0 < x.e) projectile(+(V(1) ?? 0), at0, x.ratio / 1000, x.dot)
            break
          }
          case 'FireProjectile': { // 살아 있는 투사체에 즉시(또는 지연 뒤) 발사 요청. ponytail: 다음 정기 틱 재설정은 안 봄
            const pid = +(V(0) ?? 0), n = +(V(1) ?? 1) || 1, when = at0 + (num(V(3)) ?? 0)
            for (const p of (projLive[pid] ?? []).filter(x => x.s <= when && when < x.e)) for (let k = 0; k < n; k++) shoot(p, when)
            break
          }
          case 'ModCoolTime': case 'ModCoolTimeR': { // 진행 중인 쿨에 더함 (R은 원래 쿨 길이 비율). 0 = 모든 스킬
            const tgt = +(V(0) ?? 0), v = calc(String(V(1) ?? 0), at0)
            for (const id of tgt ? [tgt] : Object.keys(ready).map(Number)) if ((ready[id] ?? 0) > at0) ready[id] += o.Type === 'ModCoolTime' ? v : Math.trunc((coolLen[id] ?? 0) * v / 1000)
            break
          }
          case 'Frozen': case 'SaveWarpSpot': case 'LoadWarpSpot': case 'LockProjectilePosition': break // 빙결은 CC(보스 면역, 자체 배율 없음), 나머지는 위치만
          case 'Stun': if (!inp.ccImmune) tr.stun.push({ s: at0, e: at0 + dur, v: 1 }); break
          case 'EffectOnly': case 'DashFromMyself': case 'DashToTarget': case 'GetHealByMaxHpR': case 'GetHotByMaxHpR': case 'CreateShieldByMaxHpR': case 'GetMpR':
          case 'Cleanse': case 'Dispel': case 'EnableDoubleJump': case 'ModRemainTriggerTime': case 'LockProjectileDirection': case 'ModSkillStat': case 'ModSkill': case 'ModSkillR': case 'ModSkillEnabled': break
          default: if (!reg(sid, i, o, at0, dur ? Math.min(T + 1, at0 + dur) : T + 1)) unsupported.add(o.Type)
        }
      })
    })
    depth--
  }

  /** 피해 파이프라인 채널 합 (raw). 같은 채널은 더하고 채널끼리는 곱함 (docs/job-sim-rules.md 피해 파이프라인) */
  const channels = (sid: number, op: number, t: number) => {
    const ch: Record<string, number> = {}, seen = new Set<string>()
    const attrs = (SK(sid)?.attr ?? '').split(/,\s*/)
    for (const p of pipes) {
      if (t < p.s || t >= p.e) continue
      if (p.attr ? !attrs.includes(p.attr) : (p.sid && p.sid !== sid) || (p.op && p.op !== op)) continue
      const k = `${p.from}:${p.stat}` // 한 효과의 속성 행은 한 번만
      if (p.attr) { if (seen.has(k)) continue; seen.add(k) }
      ch[p.stat] = (ch[p.stat] ?? 0) + calc(p.expr, t)
    }
    return ch
  }
  let mulNow = 1, dotNow = false // 서번트 복제 투사체: 피해 비율, 지속 피해 취급
  /** 피해 작업: 스킬 틱 k번째. 틱 작업 목록이 있으면 그 틱만(목록에 든 틱에서만 불림), 피해 틱 수가 스킬 틱 수와 같으면 그 틱만, 아니면 첫 틱에 전부 */
  const damage = (sid: number, op: number, k: number, nTicks: number, t0: number, r: number, base0: boolean) => {
    const S = SK(sid)
    // 기공 분류 = 작업의 기본 공격 여부 || 피해를 내는 스킬의 ReplaceBaseAttack (GetDamageR.ProcessDamage 0x71A9A71~0x71A9AA9, docs/combat-share-and-lifetime.md).
    // 투사체 자식(럭키 세븐 연계 등)은 발사 때 false로 와도 자기 플래그로 기공. 발동 판정(hitTrigger)의 base는 전처럼 전달값 (미확인)
    const base = base0 || !!S?.flags?.includes('ReplaceBaseAttack')
    for (const d of S?.dmg ?? []) {
      if (d.op !== op || d.flags.includes('ExcludeTarget')) continue
      const tks = S!.tickOps || d.ticks.length === nTicks ? [S!.tickOps ? S!.ticks[k] : d.ticks[k]] : k === 0 ? (d.ticks.length ? d.ticks : [0]) : []
      const q0 = queueMs(d.queue), q = d.flags.includes('SyncQueueDelayBySkillSpeed') ? q0 / r : q0
      const fd = 1 + ((skillFd[`${sid}:${op}`] ?? 0) + (skillFd[`${sid}:0`] ?? 0)) / 100
      const dot = d.dot || dotNow
      for (const tk of tks) {
        const c = t0 + tk / r, when = c + reserveMs(d.delay, d.dist) + q
        if (when >= T) { if (!base && !dot) (tr.late ??= []).push([sid, when]); continue }
        // MaxHitCount(블러디 파킷 개수 × 3 등)는 대상 수 상한 → 단일 보스 타수엔 안 곱함 (B01, docs/job-sim-rules.md 3)
        const n = d.hits + (hitsAdd[`${sid}:${op}`] ?? 0)
        // 마스터리 보뎀 추가는 이 작업의 보스 몬스터 데미지에만 (일반 몬스터 전용 작업 = 프리져 83021 등은 보스에 안 들어감, 작업별로 — Codex 1.19.0 0x74A5535·0x80064E0)
        const bossOp = d.toBoss ? (bossAddOp[`${sid}:${op}`] ?? 0) + (bossAddOp[`${sid}:0`] ?? 0) : 0
        const raw = num(d.coef) ?? calc(String(d.coef), c) // 계수 식(#FlashSlash 등)은 그때 상태로
        const coef = Math.trunc(raw * F(d.col, lvOf(sid, c)) / 1000) / 10
        const ch = channels(sid, op, when)
        const g = (gv(sid, op) + (ch.GiveDamagePower1 ?? 0) / 1000) * (1 + (ch.GiveDamagePower2 ?? 0) / 1000) * (1 + (ch.GiveDamagePower3 ?? 0) / 1000) * (1 + (ch.FinalDamage ?? 0) / 1000)
        // 내 쪽 버프(최종뎀 등)는 피해가 들어가는 때 것 (c = when)
        if (n > 0 && coef > 0) hits.push({ t: when, c: when, sid, pct: coef * n * g * fd * mulNow, base, boss: d.boss / 10 + bossOp, dot })
        // 적중 발동은 적중 시각 순서로 (투사체 틱과 같은 큐): 늦은 공격이 먼저 발동해 이른 공격을 쿨로 막던 것 (A12).
        // 발동 깊이·투사체 배율 등 지금 맥락은 들고 감
        if (n > 0) { const ctx = [inProc, mulNow, dotNow, fireCount] as const; later(when, t => {
          const keep = [inProc, mulNow, dotNow, fireCount] as const
          ;[inProc, mulNow, dotNow, fireCount] = ctx; hitTrigger(t, { sid, base: base0, dot }, n); [inProc, mulNow, dotNow, fireCount] = keep
        }) }
      }
    }
  }

  /** 스킬을 바꾸는 작업 등록 (마스터리·시작 패시브는 처음부터 끝까지). 처리했으면 true */
  const reg = (sid: number, i: number, o: NonNullable<Op>, s: number, e: number): boolean => {
    const v = o.Values ?? []
    switch (o.Type) {
      case 'ModSkillDisabled': (off[`${v[0]}:${v[1]}`] ??= []).push({ s, e, v: 1 }); return true
      case 'ChangeSkill': change.push({ from: +v[0], to: +v[1], s, e }); return true
      case 'SetSkill':
        if (v[2] === 'SkillNextSkillIndex') { unsupported.add('SetSkill 다음 스킬'); return true }
        sets.push({ k: `${v[0]}:${v[1]}:${v[2]}:${v[4] ?? 0}`, v: v[3], s, e }); return true
      case 'ModDamagePipelineStat': pipes.push({ sid: +v[0], op: +v[1], stat: v[2], expr: setOf(`${sid}:${i}:Value:3`, s) ?? v[3], from: sid, s, e }); return true
      case 'ModAttrDamagePipelineStat': pipes.push({ sid: 0, op: 0, attr: v[0], stat: v[1], expr: setOf(`${sid}:${i}:Value:2`, s) ?? v[2], from: sid, s, e }); return true
      case 'ModSkillProjectile': case 'ModSkillProjectileR': {
        const m = (projMod[`${v[0]}:${v[1]}:${v[3] ?? 0}`] ??= { add: 0, r: 0 }), n = calc(v[2], s)
        if (o.Type === 'ModSkillProjectile') m.add += n; else m.r += n
        return true
      }
      case 'ModStateMaxStack': case 'ModFiredStateMaxStack': capAdd[v[0]] = (capAdd[v[0]] ?? 0) + +v[1]; return true // ponytail: 기간 무시 (전부 상시 마스터리·패시브)
      case 'SpawnServant': (servants[v[0]] ??= []).push({ s, e, v: num(v[2]) ?? 0 }); return true // v = 따라오는 지연 ms
      case 'SetServantSkill': {
        const lf = o.ValueLevelFactors
        servantSkill.push({ slot: v[0], orig: +v[1], copy: +v[2], ratio: lf?.[0] === 3 ? Math.trunc(+v[3] * F(lf[1], lvOf(sid, s)) / 1000) : +v[3], dot: v[4] === 'Dot', s, e })
        return true
      }
    }
    return false
  }

  // 발동 패시브 (공격·적중 시): 확률은 기대값 누적 (rng 있으면 굴림), 쿨 있으면 그동안 안 셈
  const acc: Record<number, number> = {}, procAt: Record<number, number[]> = {}
  const HR = 1 - avoidChance(inp.stats.accuracy, inp.target.evasion, inp.curve) // ponytail: 전투 중 명중 변화(유물·버프)는 안 봄
  /** 발동 판정 한 번: 켜져 있음(배운 패시브·마스터리·UsePassiveSkill 구간), 쿨, 조건, 확률(식이면 그때 값) */
  /** hr = 그 공격이 맞을 확률 (적중 발동은 회피되면 안 일어남, B07) */
  const tryProc = (id: number, s: JSkill, t: number, x: Trig, r: number, hr = 1) => {
    // 발동 쿨: 앞뒤 쿨 안에 이미 발동했으면 안 함 (늦게 처리된 이른 공격이 미래 발동에 막히지 않게, B46)
    if (!active(id, t) || (s.cool && procAt[id]?.some(x => Math.abs(x - t) < s.cool!))) return
    const prev = trig; trig = x
    const ok = cond(s.cond, t) && (s.ops[1]?.Type !== 'State' || cond(s.ops[1]?.EnableCondition, t)) // 첫 작업이 표식 잠금이면 잠긴 동안 안 셈
    const raw = ok ? (typeof s.chance === 'number' ? s.chance : calc(s.chance, t)) : 0
    trig = prev
    if (!ok) return
    const chance = Math.min(1, (raw + (chanceAdd[id] ?? 0)) / 1000) * hr
    // 쿨 없이 피해만 주는 발동(파이널 어택 등)은 기대값 그대로: 매번 확률만큼의 피해 (누적해 1 넘을 때만 치면 짧은 전투에서 0회가 됨, B19)
    if (!inp.rng && !s.cool && chance < 1 && s.ops.every(o => !o || o.Type === 'GetDamageR')) {
      const keep = mulNow
      mulNow *= chance; inProc++; trig = x
      fire(id, t, r, false)
      trig = prev; inProc--; mulNow = keep
      return
    }
    acc[id] = (acc[id] ?? 0) + (inp.rng ? +(inp.rng() < chance) : chance)
    if (acc[id] < 1 - 1e-9) return // 0.1을 10번 더해도 1이 안 되는 부동소수 오차
    acc[id] -= 1
    if (s.cool) (procAt[id] ??= []).push(t)
    inProc++; trig = x
    fire(id, t, r, false)
    trig = prev; inProc--
  }
  // OnTryAttack(공격 시도)도 공격당 1번: 인페르노라이즈 154071(154072 보스 적중 시 추가 6타) 등. (미확인 가정) 피해 작업 시각에 평가 — 실제 이벤트 시각은 미확인 (docs/job-damage-share-four.md 플레임위자드)
  const onAttack = passives.filter(p => p.s.trig === 'OnAttack' || p.s.trig === 'OnTryAttack'), onHitList = passives.filter(p => p.s.trig === 'OnHit')
  /** 공격 한 번(타수 n): OnAttack은 공격당 1번, OnHit은 맞은 타마다 */
  const hitTrigger = (t: number, x: Trig, n = 1) => {
    if (inProc > 3) return // 발동이 발동을 부르는 고리 방지
    for (const { id, s } of onAttack) if (!x.dot || s.flags.includes('CanTriggerOnDot')) tryProc(id, s, t, x, rateAt(t), HR)
    for (const { id, s } of onHitList) if (!x.dot || s.flags.includes('CanTriggerOnDot')) for (let k = 0; k < Math.min(n, 30); k++) tryProc(id, s, t, x, rateAt(t), HR)
  }
  const onActive = passives.filter(p => p.s.trig === 'OnActiveSkill')

  const timer = (id: number, start: number) => {
    const s = SK(id); if (!s?.timer) return
    const once = s.ops.some(o => o?.Type === 'ModRemainTriggerTime' && +(o.Values?.[0] ?? 0) === id)
    // 주기 식 #FastByAttackSpeed(n) = n / 그때 공속 배율, 예약마다 다시 평가 (보우마스터 퀴버 카트리지. 투사체 24070과 같은 규칙, docs/combat-timing-handoff.md)
    const iv = (x: number | string, t: number) => { const m = /FastByAttackSpeed\((\d+)\)/.exec(String(x)); return m ? +m[1] / rateAt(t) : +x }
    for (let k = start + iv(s.timer[0], start); k < T; k += iv(s.timer[1], k) || T) { fire(id, k, 1, false); if (once) break }
  }
  /** 투사체 필드 보정: trunc(기본 × (1000 + 비율 합)/1000) + 고정 합 */
  const pm = (pid: number, field: string, idx: number, base: number) => { const m = projMod[`${pid}:${field}:${idx}`]; return m ? Math.trunc(base * (1000 + m.r) / 1000) + m.add : base }
  type Proj = (typeof projLive)[string][number]
  /** 투사체 한 번 발사 (정기 틱·FireProjectile). 최대 발사 수를 채우면 사라짐 */
  const shoot = (p: Proj, t: number) => {
    // 수명이 다한 시각의 틱은 나감 (DLL: 경과 > 수명일 때 종료, B15). 새 투사체에 밀려 끝난 건 그 시각부터 안 나감
    if (p.n >= p.max || t >= T || t > p.e || (p.cut && t >= p.e)) return
    p.n++
    const keep = [mulNow, dotNow, fireCount] as const
    mulNow = p.mul; dotNow = p.dot; fireCount = p.b ? p.n - 1 : p.n // 반사형은 무지연 첫 작업을 발사 수 올리기 전에 평가 → 첫 타 0 (0x778BEDE·0x7A60671)
    for (const c of D.projectiles[p.pid].child) if (cond(SK(c)?.cond, t)) fire(c, t, rateAt(t), false) // 자식 스킬 조건 (캡틴 좌우 포격·전함 둘 중 하나, B02)
    ;[mulNow, dotNow, fireCount] = keep
    if (p.n >= p.max) p.e = t
  }
  // ponytail: 최대 개수를 넘으면 가장 오래된 것을 끝내지만 이미 계산한 그 정기 틱은 남김. 주기 없이 튕기는 투사체(131040·132030·162030, 속도 12000mm/s)는 대상에 닿을 때 발사: 간격 = 이동 거리 / 속도를 100ms 틱으로 올림
  //   (HasReachedBounceTarget, Codex 확인). 단일 보스: 맞힌 대상은 제외 목록에 들어가 같은 투사체가 다시 못 침 (A→A 불가, 0x7A6065E·0x7A5DC9C) → 한 번만.
  //   파생 투사체(133050 등)는 따로 만들어져 독립 판정. 다수 대상은 시뮬 안 함
  const projectile = (pid: number, s: number, mul = 1, dot = false) => {
    const P = D.projectiles[pid]
    if (!P) return
    const life = Math.min(pm(pid, 'DurationTimeMs', 0, P.dur ?? T), T)
    const list = (projLive[pid] ??= []), live = list.filter(x => x.s <= s && s < x.e)
    if (live.length >= pm(pid, 'MaxProjectileCount', 0, P.cap ?? 1e9)) { live[0].e = s; live[0].cut = true }
    const fast = /FastByAttackSpeed\((\d+)\)/.exec(P.tick ?? '')
    const lo = num(P.tick ?? undefined), hi = num(P.tick2 ?? undefined) ?? lo
    const b = !fast && lo == null && !!P.fires // 반사형
    const p: Proj = { s, e: s + life, v: 1, n: 0, max: b ? 1 : pm(pid, 'MaxFireCount', 0, P.fires ?? 1e9), pid, mul, dot, b }
    list.push(p)
    const tick = fast ? +fast[1] / rateAt(s) : lo == null ? (P.fires ? Math.max(100, Math.ceil(DIST_MM * 1000 / (P.speed || 12000) / 100) * 100) : null) : (pm(pid, 'TickTimeMs', 0, lo) + pm(pid, 'TickTimeMs', 1, hi ?? lo)) / 2
    if (tick === 0) { shoot(p, s); return }
    if (!tick || tick >= FOREVER) return
    later(s + tick, tickProj(p, tick, s + life))
  }
  // 투사체 정기 틱은 미리 다 계산하지 않고 시간순 큐로: 시전이 진행되는 시각까지만 처리해서, 나중에 새 투사체가 옛것을 끝내면 그 뒤 틱은 안 나감 (B15)
  const queue: { t: number; f: (t: number) => void }[] = []
  const later = (t: number, f: (t: number) => void) => {
    if (t >= T) return
    let i = queue.length; while (i > 0 && queue[i - 1].t > t) i--
    queue.splice(i, 0, { t, f })
  }
  const drain = (until: number) => { while (queue.length && queue[0].t < until) { const q = queue.shift()!; q.f(q.t) } }
  /** 정기 틱 하나 쏘고 다음 틱 예약 (그 사이 끝났거나 다 쐈으면 멈춤) */
  const tickProj = (p: Proj, tick: number, last: number) => (t: number) => {
    if (t > last || t > p.e || (p.cut && t >= p.e) || p.n >= p.max) return
    shoot(p, t)
    later(t + tick, tickProj(p, tick, last))
  }

  // 시작: 마스터리의 스킬 수정 등록, 시작 패시브의 연계(타이머·투사체), 최상위 타이머 패시브
  for (const m of D.masteries) if (has(m.id)) m.ops.forEach((o, i) => { if (o) reg(m.id, i, o, 0, T + 1) })
  for (const { id, s } of passives) {
    if (s.trig === 'OnStart' && heroRoots.has(id)) fire(id, 0, 1, false) // 마스터리 시작 효과는 위에서 등록
    // 보스전 = 웨이브 시작: OnWaveStart 연계 (플레임위자드 153045 = 보스가 있고 정령이 없으면 여우 정령 켬).
    // 웨이브 예약은 0ms 틱 전에 들어와 첫 틱에 100ms가 지난 것으로 처리 → -100ms에 발동: 153048 0ms → 여우 상태 100ms (Codex 1.19.0, docs/fox-feather-hp-mp.md).
    // ponytail: 자동 시전은 200ms부터 여우를 봄(같은 틱은 시전 판정이 먼저) — 100~200ms 사이 시전은 시뮬이 하나 일찍 바꿔 봄. 챕터별 최초 보스 인식 시점은 미확인
    else if (s.trig === 'OnWaveStart' && roots.has(id)) fire(id, -100, 1, false)
    else if (s.trig === 'OnTimer' && roots.has(id)) timer(id, 0)
  }

  const equipped = new Set(inp.slots.filter(learned))
  for (const id of equipped) { const i = SK(id)?.init; if (i) { ready[id] = i; coolLen[id] = i } }
  // 기본 공격 대체를 안 넣었으면 공용 기본 공격(10000). 자료에 없는 직업(캡틴·신궁·나이트로드·나이트워커)은 1차 대체 공격으로
  // ponytail: 1차 대체 공격은 근사. 공용 기본 공격 자료가 오면 교체
  const base = [...D.base].reverse().find(id => equipped.has(id)) ?? (SK(10000) ? 10000 : D.base[0])
  const cool = (id: number) => Math.max(0, ((SK(id)?.cool ?? 0) + (coolAdd[id] ?? 0)) * (coolMul[id] ?? 1))
  return {
    unsupported, base, stonePer: 0,
    actives: inp.slots.filter(id => equipped.has(id) && !D.base.includes(id) && !MOVE_ONLY.has(id)),
    can: (id, t) => { drain(t); const s = SK(changeOf(id, t)); return !!s && cond(s.cond, t) }, // 사용 조건 (히어로 콤보 5·섀도어 메소·다크나이트 비홀더 등, B04)
    durMs: id => SK(id)?.dur ?? 1000, cost: id => jobMpCost(SK(id), lvOf(id)), cool,
    cast(id, t, r) {
      drain(t) // 이 시전 전까지 예약된 투사체 틱 먼저
      const isBase = id === base
      for (const { id: p, s } of onActive) tryProc(p, s, t, { sid: id, base: isBase, dot: false }, r)
      fire(id, t, r, isBase)
    },
    end() {
      drain(T)
      // 조건 감시 도트 (나이트워커 다크니스 도트 = 표식이 있는 동안만): 조건이 처음 깨진 틱부터 그 중첩의 피해를 버림 (B42)
      const drop = new Set<Hit>()
      for (const x of watched) {
        const k = x.hs!.findIndex(h => !cond(x.watch, h.t))
        if (k >= 0) for (const h of x.hs!.slice(k)) drop.add(h)
      }
      if (drop.size) { const keep = hits.filter(h => !drop.has(h)); hits.length = 0; hits.push(...keep) }
      // 상태 발동 패시브 (어드밴스드 홀리 차지): 그 상태가 켜진 구간에 작업 적용
      for (const { id, s } of passives) {
        if (s.trig !== 'OnState') continue
        const name = /StateName == '(\w+)'/.exec(s.cond ?? '')?.[1]
        for (const w of name ? states[name] ?? [] : []) s.ops.forEach((o, i) => {
          if (!o || !on(id, i, o) || (o.Type !== 'ModStat' && o.Type !== 'ModStatR') || !o.Values) return
          const v = num(o.Values[1]); if (v == null) return
          const lf = o.ValueLevelFactors
          statBuff(id, o.Type, o.Values[0], (lf?.[0] === 1 ? Math.trunc(v * F(lf[1], lvOf(id)) / 1000) : v) + (valAdd[`${id}:${i}:1`] ?? 0), w.s, w.e)
        })
      }
    },
  }
}
