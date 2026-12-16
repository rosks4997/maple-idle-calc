import bosses from '../../data/stage-bosses.json'
import companionsJson from '../data/companions.json'
import chapterBosses from '../data/chapter-bosses.json'
import presetPower from '../data/preset-power.json'
import { allSkillEffect, jobLevel } from '../engine/sim/skillLevel'
import { combatPower, powerInput } from '../engine/growth/combatPower'
import { code, optionOf, setJobStats } from '../engine/sim/statCode'
import { jobData } from '../engine/sim/jobData'
import { applyOption, defaultAvoidCurve, stackDiminishing, expectedHit, tableAvoidCurve, type OptionKey, type Stats, type Target } from '../engine/sim/damage'
import { bossCc } from '../engine/sim/bossCc'
import { mergeFx, relicModel, subOption, swapRelicStats, type RelicFx } from '../engine/growth/relic'
import { MP_POTION_COOL, MP_REGEN_BASE, clearCheck, potionAmount, simTotal, simulateAvg, type BossEvent, type SimInput } from '../engine/sim/sim'
import { usesBossHp } from '../engine/sim/companionSim'
import { GUILD, GUILD_SKILLS, NOBLESSE, downWindows, type GuildKind } from '../engine/growth/guild'
import { activeId, findPreset, JUMP_MS, relicsOffOf, type CompanionPreset, type RelicPreset, type SkillPreset, type StatsData, type StoreData } from '../state/store'

/** 현재 챕터 보스 상대 제한시간 딜(스킬 프리셋 로테이션 시뮬) 증가율(%) — 캐릭터 탭 활성 스탯·연결된 스킬 프리셋 기준 */
/** custom: 보스 대신 허수아비 같은 직접 설정한 대상 (방어력·시간·CC 면역·동료 소환 시점) */
/**
 * 길드 스킬 보정 (docs/stat-window-vs-power.md panelVerification, Codex 정리).
 * 스탯창은 일반 사냥 중 값 → 일반 사냥 데미지(51)는 들어 있고 챕터 보스 시련 데미지(71)는 없음. 챕터 보스(시련) 실전은 그 반대라
 * 보스 시뮬에선 51을 빼고 71을 더함. 성장 던전·월드 보스·길드 보스용은 스탯창에도 보스에도 없어 무관. values = 레벨 1~3 화면 수치(%)
 * ponytail: 챕터 보스는 시련 기준 (비시련 보스면 51 그대로·71 없음)
 */
const GUILD_NAME: Record<string, [string, 1 | -1]> = {
  'GuildMemberSkillTable:51': ['일반 사냥 데미지', -1], 'GuildMemberSkillTable:71': ['챕터 보스(시련) 데미지', 1],
}
type GRow = { table: string; id: number; level: number; statData: { Type: string; Value: number } }
/** 성장 던전·월드보스 전용 길드 스킬 (스탯창엔 없음 → 그 콘텐츠에서 더함). docs/content-sim-119.md '콘텐츠별 효과' */
// hunt = 챕터 사냥: 스탯창(일반 사냥) 값 그대로. 일반 도전은 챕터 보스처럼 시련으로 봄 (Trial_ 맵, IsTrial 여부 미확인 가정)
export type ContentKind = 'world' | 'growth' | 'hunt'
export const CONTENT_GUILD: Record<ContentKind, string[]> = { hunt: [], growth: ['GuildMemberSkillTable:31'], world: ['GuildMemberSkillTable:101', 'GuildMasterySkillTable:41'] }
export const CONTENT_GUILD_NAME: Record<string, string> = { 'GuildMemberSkillTable:31': '성장 던전 데미지', 'GuildMemberSkillTable:101': '월드보스 최종 데미지', 'GuildMasterySkillTable:41': '월드보스 데미지 (마스터리)' }
export const GUILD_OFF = Object.entries(GUILD_NAME).map(([key, [name, sign]]) => {
  const rows = (presetPower.guildConditionalRows as GRow[]).filter(r => `${r.table}:${r.id}` === key).sort((a, b) => a.level - b.level)
  return { key, name, sign, stat: rows[0]?.statData.Type ?? '', values: rows.map(r => r.statData.Value / 10) }
}).filter(g => g.values.length)
/**
 * 스탯창(일반 사냥) 값 → 챕터 보스(시련) 실전 값: 길드 스킬 51 빼고 71 더함.
 * kind = 길드 콘텐츠: 51·노블레스 빼고 그 콘텐츠 전용 길드 스킬 더함 (71 없음)
 */
export function withoutGuild<S extends StatsData>(s: S, kind?: GuildKind, content?: ContentKind): S {
  if (content === 'hunt') return s
  let n: Stats = s
  const add = (stat: string, v: number, sign: number) => { const o = v > 0 && optionOf(stat, v, 0, 0); if (o) n = sign < 0 ? subOption(n, o[0], o[1]) : applyOption(n, o[0], o[1]) }
  for (const g of GUILD_OFF) {
    if ((kind || content) && g.sign > 0) continue // 시련 데미지(71)는 챕터 보스에서만
    const lv = s.guild?.[g.key] ?? 0
    if (lv > 0) add(g.stat, g.values[Math.min(lv, g.values.length) - 1], g.sign)
  }
  if (kind) {
    for (const [key, , stat] of NOBLESSE) add(stat, s.guild?.[key] ?? 0, -1)
    for (const [key, , k, stat, raw] of GUILD_SKILLS) { const lv = s.guild?.[key] ?? 0; if (k === kind && lv > 0) add(stat, raw[Math.min(lv, raw.length) - 1] / 10, 1) }
  }
  // 성장 던전·월드보스: 일반 사냥(51)은 위에서 빠지고, 그 콘텐츠 전용 길드 스킬을 더함
  for (const key of content ? CONTENT_GUILD[content] : []) {
    const rows = (presetPower.guildConditionalRows as GRow[]).filter(r => `${r.table}:${r.id}` === key).sort((a, b) => a.level - b.level)
    const lv = s.guild?.[key] ?? 0
    if (lv > 0 && rows.length) add(rows[0].statData.Type, rows[Math.min(lv, rows.length) - 1].statData.Value / 10, 1)
  }
  return { ...s, ...n }
}
/** 스탯 프리셋 → 시뮬 MP 입력. 자동 사용 기본 80% 미만 (게임 초기값) */
export const mpInput = (d: StatsData, over: StatsData['mp'] = {}): NonNullable<SimInput['mp']> => {
  const m = { ...d.mp, ...over }
  return { max: d.power?.maxMp ?? 500, regen: m.regen ?? MP_REGEN_BASE, potion: potionAmount(m.potionLv ?? 1, m.potionStep ?? 0), auto: m.auto ?? 80 }
}
/** 이전 차수 = 상한, 지금 차수 = max(1, 강화 레벨) (클라이언트 GetCurrentSkillLevelExt) */
export function jobLevels(level: number, skillEnhance?: number) {
  const cur = [4, 3, 2, 1].find(j => jobLevel(level, j) > 0) ?? 1
  return { cur, baseLevels: [1, 2, 3, 4].map(j => j < cur ? jobLevel(1000, j) : j > cur ? 0 : Math.max(1, skillEnhance ?? jobLevel(level, j))) }
}
/**
 * 활성 스탯 프리셋의 전투력: 스탯창 값에서 실행 효과를 빼서 공식으로 계산 (게임과 ~1%). real = 실투력.
 * 게임 전투력을 넣었으면 그 값을 쓰고 실투력은 같은 비율로
 */
/** 지금 직업 자료 + 주·부스탯 코드 맞추기 (statCode 전역) */
export function setupJob(store: StoreData) {
  const D = jobData(store.profile.job)
  setJobStats(D.main, D.sub)
  return D
}
export function powerOf(store: StoreData, sd: StatsData, relicPresetId = activeId(store, 'relic')) {
  const job = setupJob(store).job
  const { level, masteryLv, skillEnhance } = store.profile
  const mLv = masteryLv ?? level, b = sd.skillBonus ?? []
  const lv = jobLevels(level, skillEnhance).baseLevels.map((x, i) => x + (b[i] ?? 0) + (b[4] ?? 0))
  const on = relicsOffOf(store, sd) ? [] : equippedRelics(store, relicPresetId)
  const aw = (id: string) => on.includes(id) ? store.inventory.relics[id]?.awakening ?? 0 : -1
  const [s, x] = powerInput(sd, sd.power ?? {}, lv, mLv, { book: aw('고대의 책'), glove: aw('헬레나의 오래된 장갑') }, job)
  const calc = combatPower(s, x, b, mLv), calcReal = combatPower(s, x, b, mLv, false)
  const power = sd.power?.shown ? sd.power.shown * 1e8 : calc
  return { calc, power, real: calc ? power * calcReal / calc : 0, shown: !!sd.power?.shown }
}
/** guild = 길드 콘텐츠 (방어·시간은 무시하고 콘텐츠 자료로) */
export interface CustomTarget { defense: number; timeMs: number; ccImmune: boolean; summonAt: number; guild?: GuildKind; level?: number
  /** 월드보스·성장 던전 (src/data/content-bosses.json): 회피·HP(0 = 무한, 피해만)·전용 길드 스킬 */
  evasion?: number; hp?: number; content?: ContentKind
  /** 일반 몬스터 (챕터 사냥·도전): 보스 피해 대신 일반 몬스터 피해 */
  mob?: boolean
  /** 현상수배: 서브 1·2를 준비된 뒤 몇 ms 늦게 부를지 (combo.ts bestSubDelays) */
  subDelays?: number[] }
/** 시전 시점이 바뀌는 옵션 (공속·쿨감·명중 → 발동 확률): 묶음 재계산 대신 다시 시뮬 (쿨감 1초가 0%로 나오던 것, Codex 점검 ①) */
const SKILL_LV = /^(AllSkillLevel|JobStep[1-4]SkillLevel)$/
const SIM_KEYS = new Set<string>(['attackSpeed', 'coolSec', 'coolPct', 'accuracy'])
/** 목표 보스: 직접 고른 것, 없으면 진행 챕터의 보스 (앱 전체 공통 기준) */
export function targetStage(store: StoreData): string {
  const t = store.settings.target
  if (t && bosses.bosses.some(b => b.stage === t)) return t
  return (bosses.bosses.find(b => b.stage.startsWith(`${store.profile.chapter}-`)) ?? bosses.bosses[bosses.bosses.length - 1]).stage
}
/** ov: 유물·동료 조합을 바꿔 볼 때 (추천). 없으면 프리셋 그대로 */
/** noMp = MP 부족을 안 봄: 재화를 쓰는 곳(잠재·부여·옵션 변환·어빌리티·영웅의 힘·성장)은 유효 옵션 가치를 크게 봐야 해서 (사용자 지정) */
export interface Override { relics?: string[]; main?: string | null; subs?: string[]; noMp?: boolean }
export function bossWorth(store: StoreData, stage?: string, custom?: CustomTarget, relicPresetId?: string, summonAt?: number, ov?: Override) {
  const job = setupJob(store).job
  // 쿨감(스탯창 '스킬 재사용 대기시간 감소' 초·%)은 캐릭터 탭 추가 항목에 적음 → 시뮬 스탯으로
  const raw0 = withoutGuild(findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data, custom?.guild, custom?.content)
  const raw: StatsData = { ...raw0, coolSec: (raw0.coolSec ?? 0) + (raw0.power?.coolSec ?? 0), coolPct: stackDiminishing(raw0.power?.coolPct ?? 0, raw0.coolPct ?? 0, 100) } // 스탯창 쿨감 % 위에 토벌전 길드 쿨감을 체감 누적 (Codex 2차 ①)
  const boss = bosses.bosses.find(b => b.stage === (stage ?? targetStage(store))) ?? bosses.bosses[bosses.bosses.length - 1]
  // 길드: 첫 티어·1단계 방어·회피로 돌리고 단계별로는 engine/guild.ts가 환산
  const g0 = custom?.guild === 'boss' ? GUILD.boss.tiers[0] : custom?.guild === 'wolf' ? GUILD.wolf.levels[0] : null
  const tgt = g0 ? { defense: g0[1], evasion: g0[2], isBoss: true } : custom ? { defense: custom.defense, evasion: custom.evasion ?? 0, isBoss: !custom.mob } : { defense: boss.defense, evasion: boss.evasion, isBoss: true }
  // 챕터 보스 제한시간·HP·CC 면역 (src/data/chapter-bosses.json, Codex 정리)
  const cb = custom?.guild ? { timeLimitMs: custom.guild === 'boss' ? GUILD.boss.timeMs + GUILD.boss.death.bonusMs * GUILD.boss.death.bonusDeaths : GUILD.wolf.timeMs, bossHp: 0, ccImmune: true }
    : custom ? { timeLimitMs: custom.timeMs, bossHp: custom.hp ?? 0, ccImmune: custom.ccImmune }
    : (chapterBosses.stages as Record<string, { timeLimitMs: number; bossHp: number; ccImmune: boolean }>)[boss.stage]
  // 스탯 = 연결된 동료(+설정에 따라 연결된 유물)를 낀 스탯창. 다른 조합이면 낀 것의 몫을 빼고 새 것을 더함
  const inStats = statRelics(store, findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data, activeId(store, 'relic'))
  const relics = ov?.relics ?? equippedRelics(store, relicPresetId ?? activeId(store, 'relic'))
  const models = (ids: string[]) => ids.map(id => relicModel(id, store.inventory.relics[id]?.awakening ?? 0, !custom, store.inventory.relics[id]?.potentials))
  const cpp = findPreset<CompanionPreset>(store, 'companion', activeId(store, 'companion')).data
  const linkedTeam = [cpp.main, ...cpp.subs].filter((x): x is string => !!x)
  const inTeam = findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data.teamAt ?? linkedTeam // 스탯창에 든 동료 (스탯을 적을 때 낀 것)
  const main = ov && 'main' in ov ? ov.main ?? null : cpp.main
  const team = ov?.subs ? [main, ...ov.subs].filter((x): x is string => !!x) : linkedTeam
  // 순서: 낀 유물 빼기(파생은 지금 공속·크확 기준) → 동료 바꾸기 → 새 유물 더하기(파생은 바뀐 공속·크확 기준)
  let bare: Stats = swapRelicStats(raw, models(inStats), [])
  if (team.join() !== inTeam.join()) bare = teamStats(store, teamStats(store, bare, inTeam, -1), team, 1)
  const rm = models(relics)
  const stats: StatsData = { ...swapRelicStats(bare, [], rm, tgt.evasion), skillBonus: raw.skillBonus }
  const curve = store.settings.avoidChanceByGap ? tableAvoidCurve(store.settings.avoidChanceByGap) : defaultAvoidCurve
  const hasStats = expectedHit(stats, tgt, { isSkill: false }, curve) > 0
  const { level, masteryLv, skillEnhance } = store.profile
  // 이전 차수 = 상한, 지금 차수 = max(1, 강화 레벨) (클라이언트 GetCurrentSkillLevelExt)
  const { cur, baseLevels } = jobLevels(level, skillEnhance)
  // 스탯창 추가 스킬 레벨을 안 적었으면 장비 잠재의 모든 스킬 레벨만
  const bonus = stats.skillBonus ?? autoSkillBonus(store)
  const slots = (findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill')).data.slots ?? []).flatMap(x => x ? [x.id] : [])
    .filter(id => jobData(job).skills[id]) // 다른 직업 스킬은 무시 (직업을 바꿔도 프리셋은 남겨 둠)
  // 연결된 동료 프리셋의 메인 동료 (레벨은 보유 동료)
  // 현상수배: 메인 → 서브 1 → 서브 2가 35초 간격으로 차례로 참전
  const lvOf = (id: string) => store.inventory.companions[id] ?? 1
  const chain = custom?.guild === 'wolf' ? { next: team.filter(x => x !== main).slice(0, 2).map((id, i) => ({ id, level: lvOf(id), delay: custom.subDelays?.[i] })), gapMs: GUILD.wolf.gapMs } : {}
  const companion = main ? { id: main, level: lvOf(main), at: summonAt ?? custom?.summonAt, ...chain } : undefined
  // 동료 지속 raw = 스탯창 동료 소환 지속시간 % × 10 − 낀 유물 + 새 유물 + 현상수배 길드 마스터리 1007 (docs/guild-content.md, Codex 점검 ③). 스탯창 칸이 비어 있으면 낀 유물만 든 것으로
  const sumSd = (ms: ReturnType<typeof models>) => ms.reduce((a, m) => a + ((m.fx.summonMul ?? 1) - 1) * 1000, 0)
  const m1007 = custom?.guild === 'wolf' ? raw.guild?.['mastery:1007'] ?? 0 : 0
  const sdRaw = (raw.power?.summonDuration != null ? Math.round(raw.power.summonDuration * 10) : sumSd(models(inStats))) - sumSd(models(inStats)) + sumSd(rm) + (m1007 > 0 ? [30, 60, 100][Math.min(m1007, 3) - 1] : 0)
  const relic = { ...mergeFx(rm), summonMul: 1 + sdRaw / 1000 }
  // 버프 지속시간 raw = 스탯창 % × 10 − 낀 유물(무녀의 구슬) + 새 유물 (B13) + 토벌전 길드 마스터리 82
  const sumBd = (ms: ReturnType<typeof models>) => ms.reduce((a, m) => a + (m.fx.buffDur ?? 0), 0)
  const m82 = custom?.guild === 'boss' ? raw.guild?.['mastery:82'] ?? 0 : 0
  // 스탯창 칸이 비어 있으면 낀 유물 몫만 든 것으로 (0에서 빼서 음수가 되던 것, Codex 2차 ④)
  const buffRaw = (raw.power?.buffDuration != null ? Math.round(raw.power.buffDuration * 10) : sumBd(models(inStats))) - sumBd(models(inStats)) + sumBd(rm) + (m82 > 0 ? [60, 120, 200][Math.min(m82, 3) - 1] : 0)
  const masteries = new Set(jobData(job).masteries.filter(m => m.req <= (masteryLv ?? level)).map(m => m.id))
  /** jobs = 차수별 스킬 레벨 추가 [1차..4차] */
  // MP: 스탯 프리셋에 MP 설정이 있을 때만 추적 (물약 단계를 모르면 시뮬이 틀어져서)
  const mp = !ov?.noMp && raw.mp && !raw.mp.off ? mpInput(raw) : undefined
  // 길드 다운 구간은 시뮬에 안 넣고 engine/guild.ts가 타격에 곱함 (구슬 선택을 시뮬 한 번으로 비교하려고)
  const stunAt = custom?.guild ? downWindows(custom.guild, raw.guild?.['mastery:62'] ?? 0) : undefined
  const fight = bossFight(boss.stage, cb?.timeLimitMs ?? 60000, relic)
  const run = (s: Stats, all = 0, sl = slots, t = tgt, rng?: () => number, jobs = [0, 0, 0, 0], m: SimInput['mp'] | null = mp) => {
    const r = run1(s, all, sl, t, rng, jobs, m)
    // 메인 동료가 '보스 HP 50% 미만' 조건을 쓰면(소울마스터 4차) 한 번 돌린 딜로 처치 판정(보호막·회복 포함)을 해 50% 미만 구간을 구해 다시
    // ponytail: 두 번째 결과의 딜로 구간을 다시 구하지는 않음 (조건 효과가 동료 방관이라 구간 변화가 작음)
    if (!companion || !cb?.bossHp || custom || !usesBossHp(companion.id)) return r
    const low = clearCheck(r, cb.bossHp, fight.events, 1 + (relic.lava?.shield ?? 0) / 100, relic.healCut).low
    return low.length ? run1(s, all, sl, t, rng, jobs, m, low) : r
  }
  const run1 = (s: Stats, all: number, sl: number[], t: Target, rng: (() => number) | undefined, jobs: number[], m: SimInput['mp'] | null, bossLow?: [number, number][]) => simulateAvg({ bossLow,
    job, stats: s, target: t, curve, charLevel: level, baseLevels,
    bonus: bonus.slice(0, 4).map((b, i) => b + jobs[i]), allBonus: bonus[4] + all, masteries, slots: sl, durationMs: cb?.timeLimitMs ?? 60000, ccImmune: cb?.ccImmune, companion, relic, rng, mp: m ?? undefined, buffRaw,
    bossBuff: custom ? undefined : fight.buffs, openWeakAt: custom ? undefined : fight.openAt, // 허수아비·길드엔 챕터 보스 버프가 없음 (천도나무용 명약이 배경 스테이지 따라 켜지던 것, Codex 점검 ④)
    playerCc: custom || store.settings.bossCc === 'off' ? undefined
      : bossCc(boss.stage, cb?.timeLimitMs ?? 60000, raw.power?.avoid ?? 0, curve, store.settings.bossCc === 'hit' ? undefined : store.settings.bossJumpMs ?? JUMP_MS),
  })
  const sim = hasStats ? run(stats) : null
  const lvs = baseLevels.map((b, i) => b + (bonus[i] ?? 0)) // 차수별 실제 스킬 레벨 (모든 스킬 레벨 추가분은 extra로 따로)
  const memo = new Map<string, number>()
  // 옵션 한 줄 더한 스탯: 유물 파생(헬레나 장갑 공속→최대뎀, 크확→크뎀 등)을 바뀐 값으로 다시
  const bump = (key: OptionKey, v: number): Stats => ({ ...swapRelicStats(applyOption(bare, key, v), [], rm, tgt.evasion), skillBonus: raw.skillBonus } as StatsData)
  const gain = (key: OptionKey | 'attackSpeedLine' | 'allSkillLevel', v: number): number => {
    if (!sim || !v) return 0
    const k = `${key}|${v}`
    if (memo.has(k)) return memo.get(k)!
    let r: number
    if (key === 'allSkillLevel') {
      // 장비 비교와 같은 계산: 패시브 스탯 변화 → 유물 파생(크확→크뎀 등) 다시 → 스킬 계수 시뮬 (Codex 2차 ⑥). 음수 = 낮춘 상태 대비
      r = 1 + gainLines([['AllSkillLevel', v]]).gain / 100
    } else if (key === 'attackSpeedLine' || SIM_KEYS.has(key)) {
      r = run(bump(key === 'attackSpeedLine' ? 'attackSpeed' : key, v)).total / sim.total
    } else {
      r = simTotal(sim.groups, bump(key, v), tgt, curve) / sim.total
    }
    memo.set(k, (r - 1) * 100)
    return (r - 1) * 100
  }
  /** MP 옵션 줄 → 바뀐 MP 입력 (MP 반영이 꺼져 있으면 null). 화면 수치 기준 */
  const mpWith = (lines: [string, number][]) => {
    if (!mp) return null
    const m = { ...mp }
    let cool = 0
    for (const [k, v] of lines) {
      if (k === 'MaxMp') m.max += v // ponytail: 최대 MP % 배율은 모름 → 고정값 그대로 더함 (조금 낮게 봄)
      else if (k === 'MaxMpR') m.max += mp.max * v / 100 // 지금 최대 MP 대비 (이미 붙은 %가 있으면 조금 높게 봄)
      else if (k === 'MpRegen') m.regen += v
      else if (k === 'MpRegenRatio') m.regen += mp.max * v / 100
      else if (k === 'MpRecoverPower') { m.regen *= 1 + v / 100; m.potion *= 1 + v / 100 }
      else if (k === 'MpPotionPower') m.potion *= 1 + v / 100
      else if (k === 'MpPotionCoolTimeReduceRatio') cool += v
      else if (k === 'MpConsumeRatio') m.consume = (m.consume ?? 0) + v
    }
    if (cool) m.coolMs = Math.trunc(MP_POTION_COOL * (100 - cool) / 100)
    return m
  }
  const MP_CODES = new Set(['MaxMp', 'MaxMpR', 'MpRegen', 'MpRegenRatio', 'MpRecoverPower', 'MpPotionPower', 'MpPotionCoolTimeReduceRatio', 'MpConsumeRatio'])
  /** 게임 스탯 코드 한 줄(화면 수치) → 딜 증가율(%). 장비 잠재·어빌리티·용사의 힘 공통 */
  const gainCode = (stat: string, v: number): number => {
    // 모든·차수 스킬 레벨: 장비 비교와 같은 계산(gainLines: 패시브 변화 뒤 유물 파생까지). 차수는 optionOf에 없어 0이던 것 (Codex 점검 ①·2차 ⑥)
    if (SKILL_LV.test(stat)) { const k = `lv|${stat}|${v}`; if (!memo.has(k)) memo.set(k, gainLines([[stat, v]]).gain); return memo.get(k)! }
    if (MP_CODES.has(stat)) {
      if (!sim || !mp || !v) return 0
      const k = `mp|${stat}|${v}`
      if (!memo.has(k)) memo.set(k, (run(stats, 0, slots, tgt, undefined, undefined, mpWith([[stat, v]])).total / sim.total - 1) * 100)
      return memo.get(k)!
    }
    const o = optionOf(stat, v, level, stats.subStat)
    return o ? gain(o[0], o[1]) : 0
  }
  /**
   * 여러 줄(게임 스탯 코드, 화면 수치. 음수 = 빼기)을 한꺼번에 바꿨을 때 딜 증가율(%). 장비 바꿔 끼기 비교용.
   * 모든·차수별 스킬 레벨은 그 차수 스킬 계수(시뮬)와 상시 패시브까지. off = 딜 계산에 안 들어간 줄
   */
  const gainLines = (lines: [string, number][]) => {
    if (!sim) return { gain: 0, off: [] as string[] }
    // 유물 빼고 바꾼 뒤 유물 파생(크확→크뎀, 공속→최대뎀 등)을 다시 (gain()과 같은 순서, A03)
    let s: Stats = bare, all = 0
    const jobs = [0, 0, 0, 0], off: string[] = []
    const shift = (d: Record<string, number>) => { for (const [k, v] of Object.entries(d)) s = applyOption(s, k as OptionKey, v) }
    const mpLines = lines.filter(([k]) => mp && MP_CODES.has(k))
    for (const [k, v] of lines) {
      const j = /^JobStep([1-4])SkillLevel$/.exec(k)
      if (mp && MP_CODES.has(k)) continue
      if (k === 'AllSkillLevel') all += v
      else if (j) jobs[+j[1] - 1] += v
      else { const o = optionOf(k, v, level, s.subStat); if (o) s = applyOption(s, o[0], o[1]); else off.push(k) }
    }
    // 스킬 레벨은 정수만 (소수면 시뮬 레벨표 조회가 깨져 딜이 크게 음수로 나옴)
    all = Math.round(all); jobs.forEach((n, i) => { jobs[i] = Math.round(n) })
    if (all) shift(allSkillEffect(level, all, bonus[4], undefined, job, lvs).deltas)
    jobs.forEach((n, i) => { if (n) shift(allSkillEffect(level, n, bonus[4], i + 1, job, lvs).deltas) })
    s = { ...swapRelicStats(s, [], rm, tgt.evasion), skillBonus: raw.skillBonus } as StatsData
    return { gain: (run(s, all, slots, tgt, undefined, jobs, mpLines.length ? mpWith(mpLines) : mp).total / sim.total - 1) * 100, off }
  }
  /**
   * 몇 줄(게임 코드, 화면 수치)을 뺀 스탯을 기준으로 한 한 줄 가치. 큐브: 지금 잠재를 뺀 같은 기준에서
   * 지금 잠재와 새 잠재를 재야 공정 (지금 잠재가 든 스탯 위에서 재면 크확 상한 등에서 틀어짐, A04)
   */
  const gainCodeWithout = (removed: [string, number][]): ((stat: string, v: number) => number) => {
    if (!sim || !removed.length) return gainCode
    let b = bare
    for (const [k, v] of removed) { const o = optionOf(k, -v, level, stats.subStat); if (o) b = applyOption(b, o[0], o[1]) }
    const at = (x: Stats) => ({ ...swapRelicStats(x, [], rm, tgt.evasion), skillBonus: raw.skillBonus } as StatsData)
    const base = at(b), m = new Map<string, number>()
    let baseHit = 0, baseRun = 0, baseLv: number | undefined
    const neg = removed.map(([k, x]) => [k, -x] as [string, number])
    return (stat, v) => {
      if (!v) return 0
      if (MP_CODES.has(stat)) return gainCode(stat, v) // 잠재 다른 줄과 거의 독립
      if (SKILL_LV.test(stat)) { // 스킬 레벨: 뺀 줄을 반영한 기준에서 (이미 +5가 있으면 그걸 뺀 뒤 +5의 가치, Codex 2차 ⑥)
        const k = `lv|${stat}|${v}`
        if (!m.has(k)) { baseLv ??= gainLines(neg).gain; m.set(k, ((1 + gainLines([...neg, [stat, v]]).gain / 100) / (1 + baseLv / 100) - 1) * 100) }
        return m.get(k)!
      }
      const o = optionOf(stat, v, level, base.subStat)
      if (!o) return 0
      const k = `${stat}|${v}`
      if (!m.has(k)) {
        const n = at(applyOption(b, o[0], o[1]))
        const r = SIM_KEYS.has(o[0]) ? run(n).total / (baseRun ||= run(base).total)
          : simTotal(sim.groups, n, tgt, curve) / (baseHit ||= simTotal(sim.groups, base, tgt, curve))
        m.set(k, (r - 1) * 100)
      }
      return m.get(k)!
    }
  }
  return { job, boss, tgt, curve, stats, relics, team, main, hasStats, gain, gainCode, gainCodeWithout, gainLines, sim, run, slots, bonus, cur, baseLevels, timeMs: cb?.timeLimitMs ?? 60000, bossHp: cb?.bossHp, guild: custom?.guild, stunAt, guildLevel: custom?.level ?? 1,
    bossEvents: custom ? [] : fight.events, shieldMul: 1 + (relic.lava?.shield ?? 0) / 100, healCut: relic.healCut ?? [], masteries }
}

export const equippedRelics = (store: StoreData, presetId: string) =>
  (findPreset<RelicPreset>(store, 'relic', presetId).data.equipped ?? []).filter(id => store.inventory.relics[id]).slice(0, store.inventory.relicSlots)
/** 스탯창에 이미 든 유물: 스탯을 적을 때 끼던 것 (연결 프리셋을 바꿔 볼 때마다 그게 '지금 낀 것'이 되어 늘 최고로 나오던 것) */
export const statRelics = (store: StoreData, sd: StatsData, relicPresetId: string) =>
  relicsOffOf(store, sd) ? [] : sd.relicsAt?.filter(id => store.inventory.relics[id]) ?? equippedRelics(store, relicPresetId)

// 동료 장착 효과 (레벨별 값). sign -1 = 빼기
type CompEq = { id: string; equipped: { stat: string; unit: string; values: number[] }[] }
const compEq = new Map((companionsJson as unknown as CompEq[]).map(c => [c.id, c.equipped]))
export function teamStats<S extends Stats>(store: StoreData, s: S, team: string[], sign: 1 | -1): S {
  let n: Stats = s
  for (const id of team) {
    const lv = store.inventory.companions[id]
    if (!lv) continue
    for (const e of compEq.get(id) ?? []) {
      const o = optionOf(code(e.stat, e.unit), e.values[Math.min(lv, e.values.length) - 1] ?? 0, store.profile.level, n.subStat)
      if (o) n = sign > 0 ? applyOption(n, o[0], o[1]) : subOption(n, o[0], o[1])
    }
  }
  return { ...s, ...n }
}

// 보스 보호막·회복: 최대 HP 비율(raw ‰). 첫 사용 = 초기 쿨 최소값, 효과는 그 스킬의 첫 틱 + 작업 지연(DelayMs·QueueDelayMs) 뒤 (B11), 이후 쿨마다.
// ponytail: 초기 쿨은 최소값, 다른 행동이 끼어드는 실제 AI 순서는 미확인
type BS = { coolTimeMs: number | null; initialMinCoolTimeMs: number | null; raw?: { TickTimeMs?: (string | number)[]; Operations?: ({ Type: string; Values?: string[]; DelayMs?: number; QueueDelayMs?: (string | number)[] } | null)[] } }
/**
 * 보스 회복·보호막·자버프에 유물 해제를 반영. 천도나무용 명약: 전투 중 한 번, 버프 있는 보스를 처음 칠 때 버프 1개 제거 (+ 받피증).
 * 처음 만난 버프가 버프인 보호막(31-15)이면 그 보호막을 지움, 아니면 그 자버프를 바로 끝냄.
 * ponytail: 동시에 여러 버프면 Random이지만 먼저 걸린 것으로. 동료의 해제(섀도어·다크나이트)는 보호막엔 안 씀
 */
export function bossFight(stage: string, T: number, relic: RelicFx) {
  let events = bossEvents(stage, T), buffs = bossBuffs(stage, T), openAt: number | undefined
  if (relic.openWeak) {
    const sh = events.find(e => e.kind === 'shield' && e.buff), b0 = buffs[0]
    if (sh && (!b0 || sh.t < b0[0])) { openAt = sh.t; events = events.filter(e => e !== sh) }
    else if (b0) { openAt = b0[0]; buffs = [[b0[0], b0[0], b0[2]], ...buffs.slice(1)] }
  }
  return { events, buffs, openAt }
}

export function bossEvents(stage: string, T: number): BossEvent[] {
  const CB = chapterBosses as unknown as { stages: Record<string, { bossHp: number; skills: { active: number[] } }>; skills: Record<string, BS>; stateRows: Record<string, { Buff?: boolean }> }
  const st = CB.stages[stage]
  const out: BossEvent[] = []
  for (const id of st?.skills.active ?? []) {
    const s = CB.skills[id]
    for (const o of s?.raw?.Operations ?? []) {
      const kind = o?.Type === 'CreateShieldByMaxHpR' ? 'shield' : o?.Type === 'GetHealByMaxHpR' ? 'heal' : null
      if (!kind || !s.coolTimeMs) continue
      const lag = (parseInt(String(s.raw?.TickTimeMs?.[0] ?? 0)) || 0) + (o!.DelayMs ?? 0) + (o!.QueueDelayMs ?? []).reduce<number>((a, x) => a + Number(x), 0)
      for (let t = (s.initialMinCoolTimeMs ?? 0) + lag; t < T; t += s.coolTimeMs) out.push({ t, kind, amt: st.bossHp * Number(o!.Values?.[0]) / 1000, buff: kind === 'shield' && !!CB.stateRows[(o as { State?: string }).State ?? '']?.Buff })
    }
  }
  return out
}

/**
 * 보스가 버프(StateTable Buff, 보호막 제외) 상태인 구간: 보스 스킬이 자기에게 거는 State·ModStat 상태 (공격력 증가·강인함 등).
 * 첫 사용 = 초기 쿨 최소값 + 첫 틱 + 작업 지연, 이후 쿨마다. ponytail: 연결 스킬(UseSkill)로 거는 것·해제(Dispel)는 안 봄
 */
type BS2 = BS & { raw?: { SkillTargetType?: string; Operations?: ({ Type: string; Values?: string[]; State?: string; DurationMs?: number; DelayMs?: number; QueueDelayMs?: (string | number)[]; TargetType?: string } | null)[] } }
export function bossBuffs(stage: string, T: number): [number, number, number?][] {
  const CB = chapterBosses as unknown as { stages: Record<string, { skills: { active: number[] } }>; skills: Record<string, BS2>; stateRows: Record<string, { Buff?: boolean }> }
  const out: [number, number, number?][] = []
  for (const id of CB.stages[stage]?.skills.active ?? []) {
    const s = CB.skills[id]
    if (!s?.coolTimeMs) continue
    for (const o of s.raw?.Operations ?? []) {
      if (!o?.State || !CB.stateRows[o.State]?.Buff || o.Type === 'CreateShieldByMaxHpR') continue
      const lag = (parseInt(String(s.raw?.TickTimeMs?.[0] ?? 0)) || 0) + (o.DelayMs ?? 0) + (o.QueueDelayMs ?? []).reduce<number>((a, x) => a + Number(x), 0)
      // 강인함(Toughness, 받는 피해 감소 raw ‰): 수치가 적힌 ModStat만 (37-15 150). State()만 거는 것·ModStatR(30-15)은 수치 미확인이라 0 (Codex 정리)
      const tough = o.Type === 'ModStat' && o.Values?.[0] === 'Toughness' ? Number(o.Values[1]) || undefined : undefined
      for (let t = (s.initialMinCoolTimeMs ?? 0) + lag; t < T; t += s.coolTimeMs) out.push(tough ? [t, Math.min(T, t + (o.DurationMs ?? T)), tough] : [t, Math.min(T, t + (o.DurationMs ?? T))])
    }
  }
  return out.sort((a, b) => a[0] - b[0])
}

/** 스탯창 추가 스킬 레벨을 안 적었을 때 쓰는 값: 장비 잠재의 모든 스킬 레벨만 */
export function autoSkillBonus(store: StoreData): number[] {
  const all = Object.values(store.gear ?? {}).flatMap(g => [g.pot, g.add]).flatMap(p => p?.lines ?? [])
    .reduce((t, l) => t + (l?.stat === 'AllSkillLevel' ? l.value : 0), 0)
  return [0, 0, 0, 0, all]
}

/** 성장 추천·홈: 비교할 옵션 한 줄 (잠재·어빌리티에서 흔한 단위). 라벨의 STR/DEX는 화면에서 직업 주·부스탯 이름으로 */
export const GROWTH_STEPS: [OptionKey | 'attackSpeed', number, string][] = [
  ['damage', 10, '데미지 +10%'], ['bossDamage', 10, '보스 데미지 +10%'], ['finalDamage', 10, '최종 데미지 +10%'],
  ['critChance', 5, '크리티컬 확률 +5%'], ['critDamage', 10, '크리티컬 데미지 +10%'],
  ['minDamageRatio', 10, '최소 데미지 배율 +10%'], ['maxDamageRatio', 10, '최대 데미지 배율 +10%'],
  ['piercePower', 5, '방어 관통력 +5%'], ['mainStat', 1000, 'STR +1000'], ['mainStatPctLine', 10, 'STR +10%'],
  ['attackPctLine', 10, '공격력 +10%'], ['skillDamage', 10, '스킬 데미지 +10%'],
  ['baseAttackDamage', 10, '기본 공격 데미지 +10%'], ['attackSpeed', 5, '공격 속도 +5%'], ['accuracy', 10, '명중 +10'],
]

