// 브라우저(localStorage) 저장. 추후 Firebase 동기화는 load/save 두 함수만 바꾸면 됨.
import type { PowerExtra } from '../engine/growth/combatPower'
import type { CustomTarget } from '../calc/worth'
import { DEFAULT_STATS, type Stats } from '../engine/sim/damage'

// 게임과 같은 단위: 종류별 프리셋을 따로 저장하고, 콘텐츠별 로드아웃이 조합을 가리킴.
// ponytail: 장비/스킬/어빌리티 프리셋 내용은 시뮬레이터 붙일 때 타입 추가.
export type PresetKind = 'stats' | 'gear' | 'skill' | 'companion' | 'ability' | 'relic'

/** links: 스탯 프리셋에만. 이 스탯을 낼 때 끼운 동료·유물·장비 프리셋 id */
// basis: 스탯 프리셋 전용. 스탯을 옮겨 적을 때의 장비·잠재·어빌리티 합 ('출처|스탯코드' → 수치). 이후 바뀐 만큼 반영할 때 씀
// rev: 개인 백업에서 값을 새로 받은 판 (스탯 프리셋). 판이 바뀌면 폰에도 새 값을 덮어씀
export interface Preset<T = unknown> { id: string; name: string; data: T; links?: Partial<Record<PresetKind, string>>; basis?: Record<string, number>; rev?: string }

export interface Loadout { id: string; content: string; presetIds: Partial<Record<PresetKind, string>> }

/** 유물 잠재 옵션 한 줄 (NEXON NOW 후보 중 하나) */
export interface PotentialLine { stat: string; value: number; unit: string }

/** 보유 유물: 각성·잠재는 유물마다 하나 (프리셋과 무관) */
export interface OwnedRelic { awakening: number; potentials: (PotentialLine | null)[] }

export interface RelicPreset { equipped: string[] }
export interface CompanionPreset { main: string | null; subs: (string | null)[]; autoSummon: boolean }

export const SUB_COMPANION_SLOTS = 6
export const MAX_RELIC_SLOTS = 5
/** 점프 한 번에 못 때리는 시간 기본값 (settings.bossJumpMs 설명 참고) */
export const JUMP_MS = 400

export interface Inventory {
  relics: Record<string, OwnedRelic>
  relicSlots: number                   // 개방된 장착 슬롯
  companions: Record<string, number>   // 동료 id → 레벨
  /** 개방된 서브 동료 칸 (없으면 SUB_COMPANION_SLOTS). 동료 추천이 이만큼 채움 */
  companionSlots?: number
  /** 보유 마법 부여 주문서: gear-options.json inscriptions id → 개수 */
  inscriptions?: Record<string, number>
  /** 장비 보관함: 프리셋에서 뺀 장비 (주·부 옵션 그대로, 다시 낄 수 있게) */
  gearBox?: BoxGear[]
}
export interface BoxGear { id: string; part: string; gear: GearItem }
/** 보관함 칸: 반지1·2는 같은 반지를 끼는 두 칸이라 보관함을 같이 씀 (사용자 지정) */
export const boxPart = (p: string) => p === 'Ring2' ? 'Ring' : p
/** 장비를 보관함에 넣기 (같은 장비가 이미 있으면 안 넣음) */
export function stash(d: StoreData, part: string, g?: GearItem) {
  if (!g?.item) return
  const box = d.inventory.gearBox ??= [], json = JSON.stringify(g)
  if (!box.some(b => boxPart(b.part) === boxPart(part) && JSON.stringify(b.gear) === json)) box.push({ id: newId(), part, gear: JSON.parse(json) })
}

export interface Settings {
  /** 동료 % 효과를 10배 작게 저장하던 기준(basis)을 고쳤는지 (2026-12-13) */
  companionFix?: boolean
  /** 스탯을 유물 해제 상태로 옮겨 적음 (기본: 연결된 유물 프리셋을 낀 스탯창) */
  relicsOff?: boolean
  /** 보스가 나에게 거는 기절·빙결: 점프로 피함(기본, 수동 플레이) · 맞음 · 뺌 (B05) */
  bossCc?: 'jump' | 'hit' | 'off'
  /** 점프로 피할 때 한 번에 못 때리는 시간 ms. 기본 400 = 바이퍼는 공중 공격 가능, 자동 예약은 상승 중(약 400ms)만 대기 (docs/jump-timing.md, Codex 확인 · 실제 재개 틱은 미확인 가정) */
  bossJumpMs?: number
  /** 회피 − 명중 차이(0~100)별 회피 확률(1000분율). 없으면 근사 곡선. */
  avoidChanceByGap?: number[]
  /** 개인 백업에서 이미 받은 장비 프리셋 id */
  seenGearPresets?: string[]
  /** 목표 보스 (챕터 보스 스테이지 'n-m'). 없으면 진행 챕터의 보스. 보스·성장 추천·효율 계산이 다 이 기준 */
  target?: string
  /** 캐릭터 탭에서 고른 스탯 프리셋. 다른 탭은 여기 연결된 프리셋으로 열림 */
  activeStats?: string
  /** 보스 탭에서 보던 콘텐츠, 콘텐츠별로 마지막에 고른 스탯 프리셋 (그 콘텐츠로 가면 활성 스탯을 그걸로) */
  bossContent?: string
  contentStats?: Record<string, string>
  /** 길드 현상수배 단계 (1부터) */
  wolfLv?: number
  /** 보스 탭 월드보스·성장 던전 단계 (콘텐츠 id → 1부터) */
  contentLv?: Record<string, number>
  /** 보스 탭 허수아비 입력 (방어력·시간·CC 면역·동료 소환) */
  dummy?: CustomTarget
  /** 레벨업 계산기 입력 */
  leveling?: LevelPlan
  /** 마법 부여·옵션 변환 추천에서 일반 몬스터 사냥 비중 (0~1, 기본 0.5) */
  huntShare?: number
  /** 큐브 추천: 가진 재료 (넣으면 그만큼 쓰는 계획, 비우면 순서만) · 순서 기준 (eff = 큐브 1개당, gain = 오르는 폭, low = 지금 잠재 가치 낮은 순) */
  cubeInv?: { pot?: number; add?: number; memorial?: number }
  cubeSort?: 'eff' | 'gain' | 'low'
}

/** 레벨업 계산기 입력. stage = '챕터-스테이지' 사냥터, 보너스는 % */
export interface LevelPlan {
  pct?: number; target?: number; stage?: string; kpm?: number; huntH?: number
  /** exp = 추가 경험치 % 합계 하나 (사용자 지정: 항목별로 나눠 넣는 게 더 불편). special은 오프라인 시간에만.
   * premium~extra는 예전 항목별 입력 — exp가 없을 때 그 합을 처음 값으로만 씀 */
  exp?: number; special?: boolean; premium?: boolean; noAd?: boolean; guild?: number; arena?: number; gwar?: number; gtrain?: number; extra?: number
  offline?: boolean; boosters?: number; dun?: number; keys?: number
}

/** 내 캐릭터 진행 상황 */
// skillEnhance: 현재 차수 스킬 강화 레벨 (없으면 캐릭터 레벨로 추정). masteryLv: 이 레벨까지 마스터리 연구 완료 (없으면 캐릭터 레벨)
export interface Profile { level: number; chapter: number; stage: number; skillEnhance?: number; masteryLv?: number
  /** 직업 (engine/jobs.ts 키, 없으면 바이퍼) */
  job?: string }
/** 스탯 프리셋 data: 스탯창 값 + 스탯창 '스킬 레벨' 추가분 [1차, 2차, 3차, 4차, 모든 스킬] */
/** power = 전투력용 능력치 (HP·방어력 등. 버프·동료 지속, 쿨감, 회피, 최대 MP는 보스 시뮬에도) */
/** 보스 시뮬 MP 추적 (있고 off가 아니면 켜짐, 끌 때 값은 남김). 최대 MP는 power.maxMp */
export interface MpPlan { off?: boolean; regen?: number; potionLv?: number; potionStep?: number; auto?: number }
/** 길드 스킬 레벨 (GUILD_OFF 키 → 0~3). 스탯창(일반 사냥)과 챕터 보스(시련)에서 다르게 붙는 것만 */
export type StatsData = Stats & { skillBonus?: number[]; power?: PowerExtra; mp?: MpPlan; guild?: Record<string, number>
  /** 이 스탯을 유물 해제 상태로 적었나 (없으면 예전 전역 설정 settings.relicsOff, B32) */
  relicsOff?: boolean
  /** 스탯을 적을 때 끼고 있던 유물 (연결 유물 프리셋을 나중에 바꿔도 스탯창 몫은 이걸로 뺌). 없으면 지금 연결 프리셋 */
  relicsAt?: string[]
  /** 스탯을 적을 때 낀 동료 [메인, ...서브] (연결 동료 프리셋을 바꿔도 스탯창 몫은 이걸로 뺌). 없으면 지금 연결 프리셋 */
  teamAt?: string[] }
export const relicsOffOf = (store: StoreData, sd: StatsData) => sd.relicsOff ?? !!store.settings.relicsOff

/** 주문서 탭 입력 (scrollJourney.ScrollPlan과 같은 모양, 레벨은 profile에서) */
export interface ScrollSettings { ids: number[]; target: number; guildLevel: number; membership: boolean; stopWhenImpossible: boolean }

/** 주문서 탭 입력. board = 진행 중인 장비의 칸별 (쓴 주문서, 성공 여부) */
// tiers: 스탯별 실제 수치 단계 (알쏭달쏭·확신처럼 수치가 갈리는 주문서). tier는 예전 기록(모든 스탯 같은 단계)
export interface ScrollEntry { id: number; ok: boolean; spent?: boolean; tier?: number; tiers?: Record<string, number> }
/** board는 예전 단일 판 (boards 도입 전). boards = 장비 부위별 판 */
export interface ScrollOpt { goal: number; goalPct?: number; owned: Record<string, number>; board: ScrollEntry[]; boards?: Record<string, ScrollEntry[]>; part?: string }

/** 장비 부위 (게임 GearPartType). 주문서·장비 기록 모두 부위별 */
export const PARTS: [string, string][] = [['Cap', '모자'], ['Clothes', '상의'], ['Pants', '하의'], ['Shoes', '신발'], ['Glove', '장갑'],
  ['Cape', '망토'], ['Shoulder', '어깨장식'], ['Belt', '벨트'], ['Ring', '반지1'], ['Ring2', '반지2'], ['Pendant', '펜던트'],
  ['BrowAccessory', '얼굴장식'], ['EyeAccessory', '눈장식'], ['EarAccessory', '귀고리'], ['Pocket', '포켓']]
export const boardsOf = (o: ScrollOpt) => o.boards ?? (o.board.length ? { Cap: o.board } : {})

/** 옵션 한 줄. stat = gear-options.json stats 키, value·ench = 게임 표시값 (raw ÷ divisor) */
export interface GearLine { stat: string; value: number; ench?: number }
/** grade = 잠재 등급 Grade1(노말)~Grade6(미스틱) */
export interface GearPot { grade: string; lines: (GearLine | null)[] }
/** 장비 슬롯 강화 (프리셋과 무관하게 부위에 남음): 스타포스·잠재·에디셔널 */
export interface GearSlot { star?: number; pot?: GearPot; add?: GearPot; memo?: string }
/** 프리셋에 끼운 장비. item = gear-options.json items[].id. main = item.main 순서대로 표시값 */
/** conv = 부 옵션 변환 기록: 변환하는 줄(처음 변환한 줄만 계속 가능)과 지금까지 횟수 */
export interface GearItem { item?: number; level?: number; main?: number[]; sub?: (GearLine | null)[]; conv?: { line: number; n: number } }
export type GearPreset = Record<string, GearItem>

/** 어빌리티 한 줄. key = 옵션 이름 + 단위 ('데미지%', '주 스탯'), ability.json stats 기준 */
export interface AbilityLine { key: string; value: number; grade?: string } // grade: Grade1(노말)~Grade6(미스틱)
export interface AbilityPreset { lines: (AbilityLine | null)[] }
export const ABILITY_LINES = 8

export interface StoreData {
  version: 1
  profile: Profile
  scroll?: ScrollSettings
  scrollOpt?: ScrollOpt
  gear?: Record<string, GearSlot>
  /** 어빌리티 변환 레벨(1~20), 열린 줄 수(용사의 힘 단계 − 1), 보유 명예의 훈장 */
  ability?: { level: number; slots: number; honor?: number; hero?: Record<string, number> } // hero: 용사의 힘 지금 단계 스탯별 레벨
  presets: Record<PresetKind, Preset[]>
  inventory: Inventory
  loadouts: Loadout[]
  settings: Settings
  /** 직업을 바꿀 때 치워 둔 스킬 프리셋 칸: 직업 → 프리셋 id → 칸 */
  jobSkills?: Record<string, Record<string, (SkillSlot | null)[]>>
  /** 직업을 바꿀 때 치워 둔 스탯 프리셋 (스탯·기준값): 직업 → 프리셋 id. 처음 가는 직업은 지금 스탯을 복사해 시작 */
  jobStats?: Record<string, Record<string, Pick<Preset, 'data' | 'basis'>>>
}

const KEY = 'maple-idle-calc'

export const newId = () => crypto.randomUUID()

/** 스킬 프리셋: 1·2페이지 × 6칸. 우선순위 = 1페이지 1→6, 2페이지 1→6. auto=자동 사용 */
export const SKILL_SLOTS = 12
export interface SkillSlot { id: number; auto: boolean }
export interface SkillPreset { slots: (SkillSlot | null)[] }

export const DEFAULT_PRESET_DATA: Partial<Record<PresetKind, () => unknown>> = {
  stats: () => ({ ...DEFAULT_STATS }),
  gear: (): GearPreset => ({}),
  skill: (): SkillPreset => ({ slots: Array(SKILL_SLOTS).fill(null) }),
  ability: (): AbilityPreset => ({ lines: Array(ABILITY_LINES).fill(null) }),
  relic: (): RelicPreset => ({ equipped: [] }),
  companion: (): CompanionPreset => ({ main: null, subs: Array(SUB_COMPANION_SLOTS).fill(null), autoSummon: false }),
}

export function emptyStore(): StoreData {
  const one = (kind: PresetKind) => [{ id: newId(), name: '기본', data: DEFAULT_PRESET_DATA[kind]!() }]
  return {
    version: 1,
    profile: { level: 1, chapter: 1, stage: 1 },
    presets: { stats: one('stats'), gear: one('gear'), skill: one('skill'), companion: one('companion'), ability: one('ability'), relic: one('relic') },
    inventory: { relics: {}, relicSlots: 4, companions: {} },
    loadouts: [],
    settings: {},
  }
}

const BROKEN = `${KEY}:broken`
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } } // 저장소 막힘 = 없음

// 따로 보관 못 한 원본 (저장소 꽉 참 등): 메모리에 들고 있고, 내려받거나 지울 때까지 자동 저장 안 함 (덮어써 사라지지 않게)
let unsaved: string | null = null

/** 저장된 데이터. 못 읽으면 원본을 따로 보관해 두고(새로 시작해도 안 사라지게) 빈 데이터로 */
export function load(): StoreData {
  const raw = get(KEY)
  if (!raw) return emptyStore()
  try { return parse(raw) } catch {
    // 이미 보관한 원본이 있으면 그건 두고 이번 것은 시각 붙여 따로 (예전 원본을 덮지 않게)
    const key = get(BROKEN) == null ? BROKEN : `${BROKEN}:${Date.now()}`
    try { localStorage.setItem(key, raw) } catch { unsaved = raw }
    return emptyStore()
  }
}
const brokenKeys = () => {
  try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter(k => k === BROKEN || k.startsWith(`${BROKEN}:`)).sort() } catch { return [] }
}
/** 못 읽어서 따로 보관한 원본 (가장 오래된 것부터 하나씩 화면에서 내려받기·지우기) */
export const brokenData = () => unsaved ?? (brokenKeys()[0] ? get(brokenKeys()[0]) : null)
/** 지우기. 남은 다음 원본이 있으면 그것 */
export const dropBroken = () => {
  if (unsaved != null) unsaved = null
  else try { localStorage.removeItem(brokenKeys()[0]) } catch { /* 저장소 막힘 */ }
  return brokenData()
}

/** 이 브라우저에 저장된 적이 있는지 (첫 방문이면 NAS의 개인 백업으로 시작) */
export const hasSaved = () => get(KEY) != null

/** 저장. 저장소가 막혔거나 꽉 차면 false (화면에서 내보내기 백업 안내) */
export function save(data: StoreData): boolean {
  if (unsaved != null) return false // 못 보관한 원본이 저장소 자리에 아직 있음: 덮지 않음
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true } catch { return false }
}

/** 내보내기/불러오기(PC ↔ 폰). 예전 파일에 없는 항목은 기본값으로 채움. 잘못된 파일이면 예외. */
export function parse(text: string): StoreData {
  const data = JSON.parse(text)
  if (data?.version !== 1 || !data.presets) throw new Error('maple-idle-calc 저장 파일이 아닙니다')
  const base = emptyStore()
  const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
  for (const kind of Object.keys(base.presets) as PresetKind[]) {
    const list = Array.isArray(data.presets[kind]) ? (data.presets[kind] as unknown[]).filter(obj) as unknown as Preset[] : []
    // 프리셋 모양 맞추기: id·이름, data의 배열 칸이 배열이 아니면 기본값 (손상·예전 파일에서 화면이 안 열리던 것 방지)
    const def = DEFAULT_PRESET_DATA[kind]!() as Record<string, unknown>
    data.presets[kind] = list.length ? list.map(p => {
      const d = obj(p.data) ? { ...def, ...p.data } : def
      for (const [k, v] of Object.entries(def)) if (Array.isArray(v) && !Array.isArray(d[k])) d[k] = v
      return { ...p, id: typeof p.id === 'string' ? p.id : newId(), name: typeof p.name === 'string' ? p.name : '기본', data: d }
    }) : base.presets[kind]
  }
  data.presets.stats = (data.presets.stats as Preset<Partial<Stats>>[]).map(p => ({ ...p, data: { ...DEFAULT_STATS, ...p.data } }))
  data.inventory = { ...base.inventory, ...(obj(data.inventory) ? data.inventory : {}) }
  if (!obj(data.inventory.relics)) data.inventory.relics = {}
  if (!obj(data.inventory.companions)) data.inventory.companions = {}
  // 동료 레벨은 0 이상 정수 (0 = 미보유). 소수·문자열이면 계승률·장착값이 없는 칸을 읽음
  for (const [k, v] of Object.entries(data.inventory.companions)) data.inventory.companions[k] = Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0
  data.profile = { ...base.profile, ...(obj(data.profile) ? data.profile : {}) }
  if (!Array.isArray(data.loadouts)) data.loadouts = []
  if (!obj(data.settings)) data.settings = {}
  if (data.gear != null && !obj(data.gear)) delete data.gear
  // 예전 장비 기록 data.gear (부위당 한 덩어리) → 슬롯 강화는 그대로, 장비는 첫 프리셋으로
  const firstGear = data.presets.gear[0].data as GearPreset
  for (const [k, g] of Object.entries((data.gear ?? {}) as Record<string, GearSlot & GearItem & { grade?: unknown }>)) {
    const old = g.grade !== undefined || typeof g.main?.[0] === 'object' || (g.pot && !/^Grade/.test(g.pot.grade)) // 하루 배포된 첫 형식
    if (!old && g.item && !firstGear[k]) firstGear[k] = { item: g.item, level: g.level, main: g.main, sub: g.sub }
    data.gear[k] = old ? { star: g.star, memo: g.memo } : { star: g.star, pot: g.pot, add: g.add, memo: g.memo }
  }
  return data
}

/** 활성 스탯 프리셋 바꾸기 + 보스 탭에서 보던 콘텐츠의 프리셋으로 기억 (캐릭터·보스·내 세팅 공용) */
export function selectStats(d: StoreData, id: string) {
  d.settings.activeStats = id; (d.settings.contentStats ??= {})[d.settings.bossContent ?? 'chapter'] = id
}

/** 지금 쓰는 프리셋 id: 활성 스탯 프리셋, 또는 그 스탯 프리셋에 연결된 kind 프리셋 (없으면 첫 프리셋) */
export function activeId(d: StoreData, kind: PresetKind): string {
  const stats = findPreset(d, 'stats', d.settings.activeStats ?? '')
  const id = kind === 'stats' ? stats.id : stats.links?.[kind]
  return findPreset(d, kind, id ?? '').id
}

/** 장비 프리셋은 기본(첫 프리셋) 위에 덧입음: 이 프리셋에 없는 부위는 기본 프리셋 장비 */
export function gearOf(d: StoreData, id: string): GearPreset {
  const base = d.presets.gear[0] as Preset<GearPreset>, p = findPreset<GearPreset>(d, 'gear', id)
  return p === base ? base.data : { ...base.data, ...p.data }
}
/** 장비 값 고치기: 이 프리셋이 덧입은 부위면 그 장비, 아니면 기본 프리셋의 같은 장비 */
export function gearSlot(d: StoreData, id: string, part: string): GearItem {
  return findPreset<GearPreset>(d, 'gear', id).data[part] ?? ((d.presets.gear[0] as Preset<GearPreset>).data[part] ??= {})
}
export const isBaseGear = (d: StoreData, id: string) => findPreset(d, 'gear', id) === d.presets.gear[0]

export function findPreset<T>(d: StoreData, kind: PresetKind, id: string): Preset<T> {
  const list = d.presets[kind] as Preset<T>[]
  return list.find(p => p.id === id) ?? list[0]
}

/** 공용 스킬 (모든 직업): 민첩한 몸놀림·엘리멘탈 하모니 */
const SHARED_SKILLS = new Set([9000, 9001])
/**
 * 직업 바꾸기: 스킬 프리셋 칸을 직업별로 치워 두고 새 직업 것을 꺼냄 (되돌아오면 그대로).
 * owner = 스킬 id → 그 스킬의 직업 (공용 스킬은 지금 직업 쪽에 둠)
 */
export function switchJob(d: StoreData, job: string, owner: (id: number) => string | undefined, cur: string) {
  if (job === cur) return
  const box = (d.jobSkills ??= {})
  for (const p of d.presets.skill as Preset<SkillPreset>[]) {
    const slots = p.data.slots ?? []
    // 칸마다 주인 직업으로 (예전 버전에서 남은 다른 직업 스킬도 제 직업 상자로)
    const byJob = new Map<string, (SkillSlot | null)[]>()
    slots.forEach((x, i) => {
      if (!x) return
      const o = SHARED_SKILLS.has(x.id) ? cur : owner(x.id) ?? cur
      const arr = byJob.get(o) ?? byJob.set(o, Array(slots.length).fill(null)).get(o)!
      arr[i] = x
    })
    for (const [o, arr] of byJob) if (o === cur || !box[o]?.[p.id]) (box[o] ??= {})[p.id] = arr
    p.data.slots = box[job]?.[p.id] ?? []
  }
  delete box[job]
  // 스탯: 지금 직업 것을 치워 두고, 가는 직업 것이 있으면 꺼냄 (없으면 지금 스탯 그대로 = 복사해서 시작)
  const sbox = (d.jobStats ??= {})
  sbox[cur] = Object.fromEntries(d.presets.stats.map(p => [p.id, structuredClone({ data: p.data, basis: p.basis })]))
  for (const p of d.presets.stats) { const x = sbox[job]?.[p.id]; if (x) { p.data = x.data; p.basis = x.basis } }
  delete sbox[job]
  d.profile.job = job
}
