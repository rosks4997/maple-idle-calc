// 유물 장착 효과 → 스탯창 몫(win)·전투 중에만 붙는 몫(fight)·시뮬 효과(fx). 자료: src/data/relic-combat.json (Codex 정리, 각성 단계별 수치)
// 스탯 입력 기준 두 가지 (설정 relicsOff): 연결된 유물을 낀 스탯창(기본) → 낀 유물의 스탯창 몫을 빼고 새 유물 몫을 더함 / 유물 해제 상태 → 그냥 더함
import rc from '../../data/relic-combat.json'
import buffDur from '../../data/buff-duration.json'
import type { PotentialLine } from '../../state/store'
import { applyOption, avoidChance, type OptionKey, type Stats } from '../sim/damage'
import { code, optionOf } from '../sim/statCode'
import { extendBuff } from '../sim/jobData'

export interface RelicFx {
  /** 저주받은 인형: 평소 최종뎀 +fd, 빗나가면 dur 동안 최종뎀 없이 명중 +acc 더 (B23) */
  doll?: { fd: number; acc: number; dur: number }
  /** 육각 수정 목걸이: period마다 dur 동안 데미지 +pct%(현재 수치 대비), 최대 max 중첩 */
  hexa?: { period: number; dur: number; pct: number; max: number }
  /** 순환의 고리: 크확 100% 미만이면 크확 +low, 이상이면 스킬 데미지 +skill, 100% 넘는 10%마다 기본 공격 데미지 +per (최대 max회) */
  cycle?: { low: number; skill: number; per: number; max: number; period?: number; ex?: number }
  /** 보스 타격에만 붙는 크확 (어둠의 계약서, 피해 파이프라인): 순환 판정·동료 계승엔 안 들어감 (B18) */
  pipeCrit?: number
  /** 머쉬맘의 갓: 대상 회피를 넘는 명중 1마다 데미지 +per%, 최대 cap% (B09) */
  mush?: { per: number; cap: number }
  /** 불타는 용암: 대상이 버프(보호막 제외)·디버프·보호막을 가지면 최종 데미지 +% */
  lava?: { buff: number; debuff: number; shield: number }
  /** 정해진 시간에 켜지는 스탯 (죽은자의 부적·무지개색 달팽이·양초). period 0 = 한 번 */
  timed?: { start: number; period: number; dur: number; mods: [OptionKey, number][]; buff?: boolean }[]
  /** 버프 지속시간 raw (무녀의 구슬, 스탯 87) */
  buffDur?: number
  /** 전투 중 공속으로 다시 계산하는 것 (200·300ms마다): 감정의 물병 최종뎀 [3%당, 상한], 헬레나 장갑 공속 x배 최대 배율 */
  asFx?: { fd?: [number, number]; max?: number }
  /** 고대의 책: 크뎀 = 전투 중 최종 크확 × 이 배율 (300ms마다 다시 계산) */
  critFx?: number
  /** 공격 시 확률로 보스 받는 피해 증가 (은 펜던트·천도나무용 명약). 시전 빈도로 평균 중첩 */
  procs?: { chance: number; dur: number; v: number; max: number }[]
  /** 공격 시 확률로 보스 HP 회복력 감소 (은 펜던트). v = 중첩당 raw ‰ */
  healCut?: { chance: number; dur: number; v: number; max: number }[]
  openWeak?: { v: number; dur: number }
  /** 뿔피리: 동료 소환 중 최종 데미지 (자신·동료) */
  horn?: { self: number; comp: number }
  /** 빛나는 손목시계: 소환 후 every마다 동료 최종 데미지 +per%, 최대 max회 */
  watch?: { per: number; every: number; max: number }
  /** 아르웬의 유리구두: 소환 지속 배율 */
  summonMul?: number
  /** MP: 공격 시 확률 회복(돼지의 리본), 주기 회복(얼음의 영혼석), MP 비율 조건 크뎀(얼음의 영혼석, fight엔 MP 가득으로 들어 있음). pct = 최대 MP 대비 % */
  mp?: { onAttack?: { chance: number; cool: number; pct: number }; tick?: { every: number; pct: number }; crit?: [number, number][] }
}
type Eff = { operationType: string; stat: string | null; valueRaw: number | string | null; trigger: string | null; periodMs: number | null; durationMs: number | null
  chanceRaw: number | string; condition: string | null; showsInStatWindow: boolean | string; actor: string }
type Aw = { awake: number; effects: Eff[]; equipDescription: string }
const R = (rc as unknown as { relics: Record<string, { id: string; name: string; awakenings: Aw[] }> }).relics

const aw = (id: string, n: number) => { const a = R[id]?.awakenings ?? []; return a.find(x => x.awake === n) ?? a[a.length - 1] }
/** [성장 던전]·[레이드] 같은 콘텐츠 전용 유물 (챕터 보스·허수아비에선 효과 없음) */
export const relicLimited = (id: string) => /^\[/.test(aw(id, 0)?.equipDescription ?? '')

export interface RelicModel {
  win: [OptionKey, number][]; fight: [OptionKey, number][]; fx: RelicFx
  /** 피해를 줄 때만 붙는 몫 (스탯이 아니라 파이프라인): 파생 효과(고대의 책 등) 계산 뒤에 더함 */
  pipe: [OptionKey, number][]
  /** 전투에선 스탯창 몫 대신 fight 값 하나로 (레인디어의 창 보스 1명 방관 15%를 5%+10% 두 번 체감하던 것, B27) */
  over?: OptionKey[]
  /** 스탯창 몫(win) 중 고정 수치인 것을 게임 스탯 코드로 (세팅 변경 반영이 잠재·장착 효과 차이를 잡을 때). 파생 효과는 빠짐 */
  winCodes: [string, number][]
  /** 스탯창에 든 파생 효과: 크확의 x배 크뎀(고대의 책), 공속의 x배 최대 배율(헬레나), 공속 60% 초과 3%마다 최종뎀(감정의 물병) */
  critDmgOfCrit: number; maxOfAs: number; fdOfAs: [number, number] | null
}
/** 버프 지속시간(87)으로 늘어나는 유물 상태 + 그걸 감시해 같이 끝나는 상태 (Codex 정리) */
const BUFF = new Set(buffDur.relicBuffStates.flatMap(x => [x.state, ...((x as { watchFollowers?: string[] }).watchFollowers ?? [])]))
const opt = (stat: string, v: number): [OptionKey, number] | null => optionOf(stat, v, 0, 0)
const num = (v: Eff['valueRaw']) => typeof v === 'number' ? v : null

/** 유물 하나의 모델. campaignBoss = 챕터 보스 (뿔피리 2배). 잠재는 콘텐츠와 무관하게 장착 중 적용 */
export function relicModel(id: string, awake: number, campaignBoss: boolean, pots: (PotentialLine | null)[] = []): RelicModel {
  const m: RelicModel = { win: [], fight: [], pipe: [], fx: {}, critDmgOfCrit: 0, maxOfAs: 0, fdOfAs: null, winCodes: [] }
  for (const l of pots) { const c = l && code(l.stat, l.unit), o = c && opt(c, l.value); if (o) { m.win.push(o); m.winCodes.push([c, l.value]) } }
  const a = aw(id, awake)
  if (!a || relicLimited(id)) return m
  const desc = a.equipDescription
  const maxStack = +(desc.match(/최대 (\d+)회/)?.[1] ?? 1)
  const name = R[id].name
  let lastDur = 0
  for (const e of a.effects) {
    const v = num(e.valueRaw), s = e.stat ?? '', str = typeof e.valueRaw === 'string' ? e.valueRaw : ''
    const code = e.operationType === 'ModStatR' && s === 'Attack' ? 'AttackR' : s
    const div = s === 'HitChance' ? 1 : 10
    if (e.durationMs && e.durationMs < 9e7) lastDur = e.durationMs
    if (e.actor !== 'player') { // 동료에게 붙는 것: 빛나는 손목시계
      if (s === 'FinalDamage' && e.trigger === 'OnTimer' && v) m.fx.watch = { per: v / 10, every: e.periodMs ?? 3000, max: maxStack }
      continue
    }
    let mm: RegExpMatchArray | null
    if (e.operationType === 'GetMpR' && e.trigger === 'OnAttack' && v) { (m.fx.mp ??= {}).onAttack = { chance: +e.chanceRaw / 1000, cool: (e as Eff & { coolTimeMs?: number }).coolTimeMs ?? 0, pct: v / 10 }; continue }
    if (e.operationType === 'GetMotR' && v) { (m.fx.mp ??= {}).tick = { every: (e as Eff & { tickTimeMs?: number }).tickTimeMs ?? 2000, pct: v / 10 }; continue }
    if (v && (mm = (e.condition ?? '').match(/MpRatio\)>=(\d+)/))) ((m.fx.mp ??= {}).crit ??= []).push([+mm[1] / 10, v / div]) // [MP % 이상, 크뎀]
    if (e.trigger === 'OnMiss' && s === 'HitChance' && v) { (m.fx.doll ??= { fd: 0, acc: 0, dur: 0 }).acc = v; m.fx.doll.dur = e.durationMs ?? 5000; continue }
    if (s === 'FinalDamage' && v && /_Missed\) == 0/.test(e.condition ?? '')) { (m.fx.doll ??= { fd: 0, acc: 0, dur: 0 }).fd = v / 10; continue }
    if (s === 'BuffDurationRatio' && v) { m.fx.buffDur = (m.fx.buffDur ?? 0) + v; continue } // 무녀의 구슬
    if (name === '육각 수정 목걸이' && v) m.fx.hexa = { period: e.periodMs!, dur: e.durationMs!, pct: v / 10, max: maxStack }
    else if (name === '순환의 고리') {
      const c = m.fx.cycle ??= { low: 0, skill: 0, per: 0, max: 0 }
      if (s === 'SkillPower' && v) c.skill = v / 10
      else if (s === 'CriticalChance' && v) c.low = v / 10
      if (e.periodMs) c.period = e.periodMs // 첫 발동은 주기 뒤 (B10)
      if ((mm = str.match(/Artifact_5_23\((\d+);(\d+)\)/))) { c.per = +mm[1] / 10; c.max = Math.round(+mm[2] / +mm[1]) }
    } else if (name === '양초' && v) { // 시작 시 최종뎀, n초 후 보스뎀, 40초에 모두 사라짐
      const end = +(desc.match(/(\d+)초 후 모든 효과/)?.[1] ?? 40) * 1000, mid = +(desc.match(/(\d+)초 후 보스/)?.[1] ?? 20) * 1000
      const o = opt(code, v / div)
      if (o) (m.fx.timed ??= []).push(s === 'FinalDamage' ? { start: 0, period: 0, dur: end, mods: [o] } : { start: mid, period: 0, dur: end - mid, mods: [o] })
    } else if (s === 'FinalDamage' && e.trigger === 'OnSpawnSupporterSkill' && v) { // 뿔피리: 동료는 소환 순간 기본 +v를 복사, 챕터 보스면 그 뒤(큐 100ms, 무시) 플레이어만 2배로 교체 (Codex 확인)
      if (m.fx.horn) continue
      m.fx.horn = { self: v / 10 * (campaignBoss ? 2 : 1), comp: v / 10 }
    } else if (s === 'SupporterDurationRatio' && v) m.fx.summonMul = 1 + v / 1000
    else if (s === 'Weakness' && e.trigger === 'OnAttack' && v) (m.fx.procs ??= []).push({ chance: +e.chanceRaw / 1000, dur: e.durationMs ?? 5000, v, max: maxStack })
    else if (s === 'HpRecoverPower' && e.trigger === 'OnAttack' && v) (m.fx.healCut ??= []).push({ chance: +e.chanceRaw / 1000, dur: e.durationMs ?? 30000, v: -v, max: maxStack })
    else if (s === 'Weakness' && e.trigger === 'OnTryAttack' && v) m.fx.openWeak = { v, dur: e.durationMs ?? 5000 } // 천도나무용 명약: 버프 있는 보스를 처음 칠 때 한 번 (B08)
    else if ((mm = str.match(/IfBuffExceptShield\((\d+)/))) (m.fx.lava ??= { buff: 0, debuff: 0, shield: 0 }).buff = +mm[1] / 10
    else if ((mm = str.match(/IfDebuff\((\d+)/))) (m.fx.lava ??= { buff: 0, debuff: 0, shield: 0 }).debuff = +mm[1] / 10
    else if ((mm = str.match(/IfShield\((\d+)/))) (m.fx.lava ??= { buff: 0, debuff: 0, shield: 0 }).shield = +mm[1] / 10
    else if ((mm = str.match(/GetFinalStatRatio\((\w+);(\d+)\)/))) { if (mm[1] === 'CriticalChance') m.fx.critFx = m.critDmgOfCrit = +mm[2] / 1000; else if (mm[1] === 'AttackSpeed') (m.fx.asFx ??= {}).max = m.maxOfAs = +mm[2] / 1000 }
    else if ((mm = str.match(/BottleOfEmotion\((\d+);(\d+)\)/))) (m.fx.asFx ??= {}).fd = m.fdOfAs = [+mm[1] / 10, +mm[1] * +mm[2] / 10]
    else if ((mm = str.match(/IsBoss\(TargetCreature\) \* (\d+)/))) { const o = opt(s, +mm[1] / 10); if (o) { m.pipe.push(o); if (s === 'CriticalChance') m.fx.pipeCrit = o[1] } } // 어둠의 계약서: 보스 타격 때만
    else if ((mm = str.match(/Artifact_MushmomHead\((\d+)\)/))) m.fx.mush = { per: +mm[1] / 200, cap: +mm[1] / 10 }
    else if ((mm = str.match(/GetEnemyCountMax10\((\d+)\)/))) { const o = opt(s, +mm[1] / 10); if (o) m.fight.push(o) } // 화염초: 보스 1명
    else if (v != null && e.trigger === 'OnWaveStart') { // 무지개색 달팽이: 시작 n초
      const o = opt(code, v / div)
      if (o) (m.fx.timed ??= []).push({ start: 0, period: 0, dur: e.durationMs ?? lastDur, mods: [o], buff: BUFF.has((e as { state?: string }).state ?? '') })
    } else if (v != null && e.trigger === 'OnTimer' && !e.condition && e.periodMs && e.periodMs >= 1000 && e.durationMs) { // 죽은자의 부적
      const o = opt(code, v / div)
      if (o) (m.fx.timed ??= []).push({ start: e.periodMs, period: e.periodMs, dur: e.durationMs, mods: [o], buff: BUFF.has((e as { state?: string }).state ?? '') })
    } else if (v != null && (e.trigger === 'OnStart' || e.trigger === 'OnTimer')) {
      const c = e.condition ?? ''
      // 조건: 보스 1명 상대로 참인 것만 (레인디어의 창 보스 3배·세이람 1명·얼음의 영혼석 MP 가득 가정·저주받은 인형 회피 안 당함)
      const ok = !c || /BossCount\(false\) == 1/i.test(c) || /EnemyCount\(FALSE\) == 1/.test(c) || /MpRatio/.test(c) || /_Missed\) == 0/.test(c)
      const lobby = /EnemyCount\(FALSE\) == 0/.test(c) // 레인디어의 창: 스탯창(적 0명)엔 기본값
      const o = opt(code, v / div)
      if (!o) continue
      if (lobby) { m.win.push(o); m.winCodes.push([code, v / div]) }
      else if (!ok) continue
      else if (/BossCount/.test(c)) { m.fight.push(o); (m.over ??= []).push(o[0]) }
      else if (!c && e.trigger === 'OnStart' && e.showsInStatWindow !== false) { m.win.push(o); m.winCodes.push([code, v / div]) }
      else m.fight.push(o)
    }
  }
  return m
}
// ponytail: 성배(처치 시)·낡은 오르골(디버프 시)은 0으로 봄. 무녀의 구슬은 fx.buffDur → 시뮬 buffRaw (B13)

/** 상한 있는 스탯(공속·방관)을 되돌려 빼기 */
const CAP: Partial<Record<OptionKey, number>> = { attackSpeed: 150, piercePower: 100 }
export function subOption(s: Stats, key: OptionKey, d: number): Stats {
  const cap = CAP[key]
  if (!cap) return applyOption(s, key, -d)
  return { ...s, [key]: ((s[key as keyof Stats] ?? 0) - d) / (1 - d / cap) }
}
export const bottle = (s: Pick<Stats, 'attackSpeed'>, f: [number, number] | null) => f ? Math.max(0, Math.min(f[1], (s.attackSpeed - 60) / 3 * f[0])) : 0

/** from(스탯창에 든 유물)의 스탯창 몫을 빼고 to의 스탯창+전투 몫을 더한 전투 스탯 (빼기는 파생 먼저, 더하기는 고정 몫 먼저) */
export function swapRelicStats(s: Stats, from: RelicModel[], to: RelicModel[], evasion?: number): Stats {
  for (const m of from) {
    if (m.critDmgOfCrit) s = applyOption(s, 'critDamage', -s.critChance * m.critDmgOfCrit)
    if (m.maxOfAs) s = applyOption(s, 'maxDamageRatio', -s.attackSpeed * m.maxOfAs)
    if (m.fdOfAs) s = applyOption(s, 'finalDamage', -bottle(s, m.fdOfAs))
  }
  for (const m of from) for (const [k, v] of m.win) s = subOption(s, k, v)
  for (const m of to) for (const [k, v] of [...m.win.filter(([k]) => !m.over?.includes(k)), ...m.fight]) s = applyOption(s, k, v)
  for (const m of to) {
    if (m.critDmgOfCrit) s = applyOption(s, 'critDamage', s.critChance * m.critDmgOfCrit)
    if (m.maxOfAs) s = applyOption(s, 'maxDamageRatio', s.attackSpeed * m.maxOfAs)
    if (m.fdOfAs) s = applyOption(s, 'finalDamage', bottle(s, m.fdOfAs))
  }
  for (const m of to) for (const [k, v] of m.pipe) s = applyOption(s, k, v) // 피해 파이프라인 몫은 파생 효과 뒤 (B18)
  // 저주받은 인형: 빗나간 뒤 dur 동안(최종뎀 없음·명중 +acc)을 시간 비율로 섞어 최종뎀 하나로 (평소 명중 기준 적중률에 곱해지게)
  // ponytail: 공격 시도 초당 5번으로 봄 (첫 빗나감까지 1/(5·빗나감 확률)초). 실제 공속별로 하려면 시전 빈도를 넘겨받기
  for (const m of to) {
    const d = m.fx.doll
    if (!d) continue
    const p = evasion == null ? 0 : avoidChance(s.accuracy, evasion), p2 = evasion == null ? 0 : avoidChance(s.accuracy + d.acc, evasion)
    const f = p ? d.dur / (d.dur + 1000 / (5 * p)) : 0
    s = applyOption(s, 'finalDamage', (((1 - f) * (1 + d.fd / 100) * (1 - p) + f * (1 - p2)) / (1 - p) - 1) * 100)
  }
  for (const m of to) { const u = m.fx.mush; if (u && evasion != null) s = applyOption(s, 'damage', Math.min(u.cap, Math.max(0, s.accuracy - evasion) * u.per)) }
  return s
}

/** 지속 중 붙은 횟수 ~ 포아송(λ)일 때 평균 중첩 E[min(N, max)] (개별 지속, 최대 max) */
export const avgStacks = (lam: number, max: number) => {
  let p = Math.exp(-lam), short = 0
  for (let k = 0; k < max; k++) { short += (max - k) * p; p *= lam / (k + 1) }
  return max - short
}

/** 시뮬 시각별 유물 효과. actsPerMs = 내 공격 빈도 (확률 받는 피해 증가의 평균 중첩용) */
export function relicClock(rf: RelicFx | undefined, actsPerMs: number, buffRaw = 0) {
  const timed = (rf?.timed ?? []).map(x => x.buff ? { ...x, dur: extendBuff(x.dur, buffRaw) } : x)
  const hx = rf?.hexa && { ...rf.hexa, dur: extendBuff(rf.hexa.dur, buffRaw) } // 육각 30초도 Buff (중첩 갱신 방식은 미확정)
  return {
    /** 정해진 시간에 켜지는 스탯 (부적·달팽이·양초) */
    timedAt: (t: number) => timed.filter(x => x.period ? t >= x.start && (t - x.start) % x.period < x.dur : t >= x.start && t < x.start + x.dur).flatMap(x => x.mods),
    /** 육각 수정 목걸이 데미지 배율. 새 중첩이 쌓일 때 지속시간 갱신 (docs/calc-notes.md) → 주기 < 지속이면 안 빠지고 쌓이기만 함 */
    hexaAt: (t: number) => {
      const h = hx
      if (!h) return 1
      const n = Math.floor(t / h.period), alive = n > 0 && t - n * h.period < h.dur
      return 1 + h.pct / 100 * (!alive ? 0 : h.period < h.dur ? Math.min(n, h.max) : 1)
    },
    /** 불타는 용암: 보스가 버프(보호막 제외) 상태일 때·디버프(받피증·기절·방깎) 중일 때 최종뎀 (B06: CC 면역·공격력 증가는 버프 아님) */
    lava: (buffed: boolean, debuffed: boolean) => rf?.lava ? 1 + ((buffed ? rf.lava.buff : 0) + (debuffed ? rf.lava.debuff : 0)) / 100 : 1,
    /** 순환의 고리가 켜진 때 (첫 발동은 주기 뒤) */
    cycleOn: (t: number) => !!rf?.cycle && t >= (rf.cycle.period ?? 0),
    /** 보스 받는 피해 증가 구간 [시작, 끝, raw]. ponytail: 확률 발동은 전투 내내 평균 중첩 (시작 몇 초 과대) */
    weak: (T: number, buffAt?: number): [number, number, number][] => [
      ...(rf?.procs ?? []).map(p => [0, T, p.v * avgStacks(actsPerMs * p.chance * p.dur, p.max)] as [number, number, number]),
      ...(rf?.openWeak && buffAt != null ? [[buffAt, buffAt + rf.openWeak.dur, rf.openWeak.v] as [number, number, number]] : []),
    ],
  }
}

/** 여러 유물의 시뮬 효과 합치기 */
export function mergeFx(ms: RelicModel[]): RelicFx {
  const fx: RelicFx = {}
  for (const { fx: f } of ms) {
    if (f.hexa) fx.hexa = f.hexa
    if (f.cycle) fx.cycle = f.cycle
    if (f.lava) fx.lava = f.lava
    if (f.mush) fx.mush = f.mush
    if (f.pipeCrit) fx.pipeCrit = (fx.pipeCrit ?? 0) + f.pipeCrit
    if (f.horn) fx.horn = f.horn
    if (f.watch) fx.watch = f.watch
    if (f.openWeak) fx.openWeak = f.openWeak
    if (f.summonMul) fx.summonMul = f.summonMul
    if (f.mp) fx.mp = { ...fx.mp, ...f.mp }
    if (f.timed) (fx.timed ??= []).push(...f.timed)
    if (f.buffDur) fx.buffDur = (fx.buffDur ?? 0) + f.buffDur
    if (f.asFx) fx.asFx = { ...fx.asFx, ...f.asFx }
    if (f.critFx) fx.critFx = (fx.critFx ?? 0) + f.critFx
    if (f.procs) (fx.procs ??= []).push(...f.procs)
    if (f.healCut) (fx.healCut ??= []).push(...f.healCut)
  }
  return fx
}
