/** 독립적인 시도라고 가정한 장비 슬롯 계산. 각 옵션의 분포는 주변확률만 사용한다. */
export interface Scroll {
  id: number
  name: string
  icon: string
  kind: string
  grade: string
  viewLevel: number | null
  requireLevel: number | null
  baseP: number | null
  onlySlots: number[]
  costs: Record<string, number>
  effects: Record<string, { raw: number, p: number }[]>
}

export interface ScrollData {
  rules: {
    slotBonus: number[]
    membershipBonus: number
    guildBonus: number[]
    guildLevelRequired: number
    save: Record<string, number>
    load: Record<string, number>
  }
  scrolls: Scroll[]
}

export interface ScrollPlan {
  ids: number[]
  target: number
  guildLevel?: number // 길드 스킬 레벨
  membership?: boolean
  stopWhenImpossible?: boolean
  characterLevel?: number
}

export interface JourneyData {
  stackLevels: number
  weeklyAds: number
  weeklyPremiumExtra: number
  boosts: { gain: number, p: number }[]
  expRateByChapter: Record<string, number>
  reqExpByLevel: (number | null)[]
  cards: { id: number, code: string, name: string, icon: string, counts: number[] }[]
}

export interface MapleIcons {
  companions: Record<string, string>
  companionSlots: Record<string, string>
  companionArt: Record<string, string>
  supporters: Record<string, string>
  portraits: Record<string, string>
  relics: Record<string, string>
  artifacts: Record<string, string>
  skills: Record<string, string>
  skillSprites: Record<string, string>
  gear: Record<string, string>
  gearCodes: Record<string, string>
  parts: Record<string, string>
  weapons: Record<string, string>
  weaponSprites: Record<string, string>
  items: Record<string, string>
  scrolls: Record<string, string>
  inscriptions: Record<string, string>
  journey: Record<string, string>
}

type Totals = Record<string, number>

function addScaled(to: Totals, from: Totals, factor: number) {
  for (const [stat, value] of Object.entries(from)) to[stat] = (to[stat] ?? 0) + factor * value
}

export function successChance(data: ScrollData, scroll: Scroll, slot: number, guildLevel = 0, membership = false) {
  const r = data.rules
  if (scroll.baseP == null || scroll.kind === 'reset') throw new RangeError('초기화는 별도 처리합니다.')
  if (!Number.isInteger(slot) || slot < 1 || slot > r.slotBonus.length ||
      (scroll.onlySlots.length && !scroll.onlySlots.includes(slot))) throw new RangeError('사용할 수 없는 슬롯입니다.')
  if (!Number.isInteger(guildLevel) || r.guildBonus[guildLevel] == null) throw new RangeError('길드 스킬 레벨을 확인하세요.')
  const chance = scroll.baseP + r.slotBonus[slot - 1] + r.guildBonus[guildLevel] + (membership ? r.membershipBonus : 0)
  return Math.min(1, Math.round(chance * 1000) / 1000)
}

/** 10칸 완주 기준 분포와 기대 스탯, 목표 달성까지의 반복 비용을 분리한다. */
export function calculateScrollPlan(data: ScrollData, plan: ScrollPlan) {
  const n = data.rules.slotBonus.length
  const target = plan.target
  if (plan.ids.length !== n || !Number.isInteger(target) || target < 1 || target > n) throw new RangeError('슬롯 수와 목표 횟수를 확인하세요.')
  const reset = data.scrolls.find(x => x.kind === 'reset')
  if (!reset) throw new Error('초기화 비용이 없습니다.')
  const fullCosts: Totals = {}
  const attemptCosts: Totals = {}
  const expectedStats: Totals = {}
  const targetStats: Totals = {}
  const slots = plan.ids.map((id, index) => {
    const scroll = data.scrolls.find(x => x.id === id)
    if (!scroll) throw new RangeError('없는 주문서입니다.')
    if (plan.characterLevel != null && scroll.requireLevel != null && scroll.requireLevel > plan.characterLevel) {
      throw new RangeError('주문서 요구 레벨을 확인하세요.')
    }
    const p = successChance(data, scroll, index + 1, plan.guildLevel, plan.membership)
    const onSuccess: Totals = {}
    for (const [stat, values] of Object.entries(scroll.effects)) {
      const raw = values.reduce((sum, v) => sum + v.raw * v.p, 0)
      onSuccess[stat] = stat === 'AttackPower2' ? raw / 10 : raw
    }
    addScaled(fullCosts, scroll.costs, 1)
    addScaled(expectedStats, onSuccess, p)
    return { slot: index + 1, scroll, p, onSuccess }
  })

  // suffix[i][k]는 i부터 끝까지 정확히 k번 성공할 확률이다.
  const suffix: number[][] = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0))
  suffix[n][0] = 1
  for (let i = n - 1; i >= 0; i--) {
    const p = slots[i].p
    for (let k = 0; k <= n - i; k++) {
      suffix[i][k] = (1 - p) * suffix[i + 1][k] + p * (suffix[i + 1][k - 1] ?? 0)
    }
  }
  const sum = (a: number[]) => a.reduce((total, x) => total + x, 0)
  const distribution = suffix[0]
  const goalP = Math.min(1, sum(distribution.slice(target)))
  const prefix = Array<number>(n + 1).fill(0)
  prefix[0] = 1
  for (let i = 0; i < n; i++) {
    const { p, scroll, onSuccess } = slots[i]
    const reachP = plan.stopWhenImpossible ? sum(prefix.slice(Math.max(0, target - (n - i)))) : 1
    addScaled(attemptCosts, scroll.costs, reachP)
    let successAndGoal = 0
    for (let k = 0; k <= i; k++) {
      const needed = Math.max(0, target - k - 1)
      successAndGoal += prefix[k] * p * sum(suffix[i + 1].slice(needed))
    }
    if (goalP) addScaled(targetStats, onSuccess, successAndGoal / goalP)
    for (let k = i + 1; k >= 0; k--) prefix[k] = (1 - p) * prefix[k] + p * (prefix[k - 1] ?? 0)
  }
  const untilGoal: Totals = {}
  if (goalP) {
    addScaled(untilGoal, attemptCosts, 1 / goalP)
    addScaled(untilGoal, reset.costs, (1 - goalP) / goalP)
  }
  return { slots, distribution, goalP, expectedSuccesses: sum(slots.map(v => v.p)), expectedStats,
    fullCosts, attemptCosts, expectedRuns: goalP ? 1 / goalP : null,
    untilGoal: goalP ? untilGoal : null, targetStats: goalP ? targetStats : null }
}

/** 이미 충전된 2칸의 %를 현재·다음 필요 경험치로 각각 환산한다. 범위 밖은 추정하지 않는다. */
export function treasureProgress(data: JourneyData, level: number, percent: number) {
  const current = data.reqExpByLevel[level]
  const next = data.reqExpByLevel[level + 1]
  if (!Number.isInteger(level) || !current || !Number.isFinite(percent) || percent < 0 || percent > 100 * data.stackLevels) {
    throw new RangeError('레벨 또는 누적 게이지가 범위를 벗어났습니다.')
  }
  const first = current * Math.min(100, percent) / 100
  const second = percent <= 100 ? 0 : next == null ? null : next * (percent - 100) / 100
  const available = Math.floor(percent / 100)
  const toNext = percent < 100 ? current - first : percent === 200 ? 0 :
    next == null || second == null ? null : next - second
  return { current, next: next ?? null, first, second, available, toNext }
}

/** 게이지 한 칸 기준 가속 기댓값. 100% 초과분은 다음 칸의 필요 경험치로 환산한다. */
export function treasureBoost(data: JourneyData, level: number, percent: number) {
  const { current, next, available } = treasureProgress(data, level, percent)
  const basis = available === 0 ? current : next
  const expectedPct = data.boosts.reduce((sum, b) => sum + 100 * b.gain * b.p, 0)
  if (available >= data.stackLevels || basis == null) return { expectedPct, outcomes: null }
  const outcomes = data.boosts.map(b => {
    const gainExp = basis * b.gain
    const gauge = percent + 100 * b.gain
    const adjusted = percent < 100 && gauge > 100
      ? next == null ? null : 100 + (gauge - 100) * current / next
      : gauge
    return { ...b, gainExp, percent: adjusted == null ? null : Math.min(200, adjusted) }
  })
  return { expectedPct, outcomes }
}
