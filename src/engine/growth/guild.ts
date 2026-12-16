// 길드 토벌전·현상수배 (src/data/guild-calc.json ← guild-content.json, Codex 정리. docs/guild-content.md)
// 시뮬은 첫 단계 방어·회피로 한 번 돌리고, 단계가 바뀌면 타격마다 방어·명중 비율만 다시 곱함 (ponytail: 타격별 방관 변화는 스탯창 방관으로 근사)
import G from '../../data/guild-calc.json'
import { avoidChance, type AvoidCurve, type Stats } from '../sim/damage'
import type { SimResult } from '../sim/sim'

export type GuildKind = 'boss' | 'wolf'
export const GUILD = G
/** 콘텐츠 전용 길드 스킬 [키, 이름, 콘텐츠, 스탯, 레벨별 raw] */
// 토벌전 마스터리 81(쿨감 %)·82(버프 지속 %)·현상수배 1007(동료 지속 %)은 docs/guild-content.md 표 값 (쿨감·버프·동료 지속 계산이 생겨서 추가)
export const GUILD_SKILLS = [...G.skills, ['mastery:81', '토벌전 재사용 대기시간 감소', 'boss', 'CoolTimeReduceRatio', [30, 60, 100]],
  ['mastery:82', '토벌전 버프 지속시간', 'boss', 'BuffDurationRatio', [60, 120, 200]], ['mastery:1007', '현상수배 동료 지속시간', 'wolf', 'SupporterDurationRatio', [30, 60, 100]]] as [string, string, GuildKind, string, number[]][]
/** 길드 콘텐츠에선 꺼지는 노블레스 (스탯창엔 있음): [키, 이름, 스탯] — 화면 % 그대로 입력 */
export const NOBLESSE: [string, string, string][] = [
  ['noble:AttackPower', '노블레스 데미지 %', 'AttackPower'], ['noble:AttackPowerToBoss', '노블레스 보스 데미지 %', 'AttackPowerToBoss'],
  ['noble:PiercePower', '노블레스 방어 관통 %', 'PiercePower'], ['noble:FinalDamage', '노블레스 최종 데미지 %', 'FinalDamage'],
]

/** 방어·회피에 따른 타격 배율 (expectedHit의 방어 보정 × 명중) */
export const factor = (s: Stats, def: number, eva: number, curve?: AvoidCurve) =>
  5000 / (def * (1 - Math.min(s.piercePower / 100, 1)) + 6000) * (1 - avoidChance(s.accuracy, eva, curve))

/** 피해 → 토벌전 점수 (BossScoreCalculator: 누적 경계 초과분을 역산해 다음 구간으로) */
export function guildScore(source: number) {
  let remaining = source, base = 0
  for (const [root, ratio, limit] of G.boss.steps as [number, number, number | null][]) {
    const v = base + ratio * remaining ** (1 / root)
    if (limit == null || v <= limit) return v
    remaining = ((v - limit) / ratio) ** root
    base = limit
  }
  return base
}

/** 보스 다운 구간 [시작, 끝, 피해 배율]: 토벌전 38·76초 투사체 접촉(+마스터리 62), 현상수배 기절 구슬. DefencePower → 피해 ×(1 − DP/1000) */
export const downWindows = (kind: GuildKind, mastery62 = 0): [number, number, number][] => kind === 'boss'
  ? [1, 2].map(i => [i * G.boss.down.everyMs, i * G.boss.down.everyMs + G.boss.down.ms + (G.boss.down.extraMs[mastery62] ?? 0), 1 - G.boss.down.defencePower / 1000])
  : G.wolf.orbMs.map((t, i) => [t, t + G.wolf.downMs, 1 - G.wolf.orbDefencePower[i] / 1000])
/** 다운 중이면 피해 배율 (내 타격은 기절 상태이상 데미지도). 시뮬엔 안 넣고 여기서 곱함 */
const downMul = (down: [number, number, number][], t: number, mine: boolean, status: number) => {
  const w = down.find(([a, b]) => a <= t && t < b)
  return w ? w[2] * (mine ? 1 + status / 100 : 1) : 1
}

/**
 * 토벌전: 죽을 때마다 다음 티어(HP·방어·회피↑)로 부활, 처음 10번은 5초 연장, 부활 직후 1.3초 무적(다운 중 아니면), 방어 +5%씩.
 * 초과 피해도 점수에 들어감 (Codex 확인). 변신(1065) 후에도 보스 데미지 적용
 */
export function guildBossRun(sim: SimResult, s: Stats, curve?: AvoidCurve, down: [number, number, number][] = []) {
  // 위상마다 처치·무적을 따로 판정하고 피해·점수를 평균 (합친 로그로 하면 위상 넷의 타격이 한 무적 창에 같이 빠짐, Codex 점검 ②). 처치 수·전투 시간은 0ms 위상 (표시용)
  const rs = (sim.phaseLogs ?? [sim.hitLog]).map(l => bossRun1(l, s, curve, down)), avg = (k: 'dealt' | 'score') => rs.reduce((a, r) => a + r[k], 0) / rs.length
  return { ...rs[0], dealt: avg('dealt'), score: avg('score') }
}
function bossRun1(log: SimResult['hitLog'], s: Stats, curve: AvoidCurve | undefined, down: [number, number, number][]) {
  const B = G.boss, T = B.tiers as [number, number, number][]
  const base = factor(s, T[0][1], T[0][2], curve)
  let tier = 0, deaths = 0, left = T[0][0], dealt = 0, end = B.timeMs, immune = 0
  let f = 1
  const setTier = () => { const [, def, eva] = T[tier]; f = factor(s, def * (1 + Math.min(deaths, B.defUp.max) * B.defUp.raw / 1000), eva, curve) / base }
  for (const [t, d, comp] of log) {
    if (t >= end) break
    if (t < immune) continue
    const x = d * f * downMul(down, t, !comp, s.statusDamage)
    dealt += x
    if (x < left) { left -= x; continue }
    deaths++
    if (deaths <= B.death.bonusDeaths) end += B.death.bonusMs
    if (deaths < B.death.tierDeaths && tier < T.length - 1) tier++
    if (!down.some(([a, b]) => a <= t && t < b)) immune = t + B.death.immuneMs
    left = T[tier][0]; setTier()
  }
  return { dealt, score: guildScore(dealt), deaths, endMs: end }
}

/** 현상수배 구슬 선택: 구슬마다 true = 기절(다운), false = 동료 강화(이후 소환 동료 피해 +100%씩) */
export type Orbs = boolean[]
const ORB_SETS: Orbs[] = Array.from({ length: 8 }, (_, i) => [0, 1, 2].map(b => !(i >> b & 1)))
export const orbText = (o: Orbs) => o.map(x => x ? '기절' : '동료').join(' · ')

/**
 * 현상수배 한 단계: 첫 단계 방어·회피로 돌린 시뮬을 그 단계 값으로 환산. HP 50% 미만이면 방어 ×2.5 (levels에 미리 계산).
 * 동료 피해 = × (1 + 강화 구슬 수) × 약점 (×2, 50% 미만 ×3.5) — 독립 곱 (Codex 확인)
 */
export function wolfRun(sim: SimResult, s: Stats, level: number, curve?: AvoidCurve, orbs: Orbs = [true, true, true]): { kill: number | null; done: number; orbs: Orbs } {
  // 위상마다 따로 판정 (토벌전과 같은 이유). 모든 위상에서 잡아야 클리어 = 평균 처치 시간, 아니면 깎은 비율 평균 (잡은 위상은 1)
  // ponytail: 위상 일부만 잡으면 실패로 봄 (보수적). 확률로 보여 주려면 rs에서 잡은 비율
  const rs = (sim.phaseLogs ?? [sim.hitLog]).map(l => wolfRun1(l, s, level, curve, orbs)), n = rs.length
  return rs.every(r => r.kill != null) ? { kill: rs.reduce((a, r) => a + r.kill!, 0) / n, done: 1, orbs }
    : { kill: null, done: rs.reduce((a, r) => a + r.done, 0) / n, orbs }
}
function wolfRun1(log: SimResult['hitLog'], s: Stats, level: number, curve: AvoidCurve | undefined, orbs: Orbs) {
  const W = G.wolf, L = W.levels as [number, number, number, number][]
  const [hp, def, eva, defHalf] = L[level - 1]
  const base = factor(s, L[0][1], L[0][2], curve)
  const f1 = factor(s, def, eva, curve) / base, f2 = factor(s, defHalf, eva, curve) / base
  const w1 = 1 + W.weakness / 1000, w2 = w1 + W.phaseWeakness / 1000
  const down = downWindows('wolf').filter((_, i) => orbs[i])
  const boost = (at: number) => 1 + W.orbCompDamage / 1000 * W.orbMs.filter((t, i) => !orbs[i] && t <= at).length
  let left = hp
  for (const [t, d, comp] of log) {
    if (t >= W.timeMs) break
    const half = left < hp / 2
    left -= d * (half ? f2 : f1) * (comp ? (half ? w2 : w1) * boost(comp - 1) : 1) * downMul(down, t, !comp, s.statusDamage)
    if (left <= 0) return { kill: t / 1000, done: 1, orbs }
  }
  return { kill: null, done: 1 - left / hp, orbs }
}
/** 구슬 8가지 조합 중 가장 빨리 잡는/많이 깎는 것 */
export function wolfBestOrbs(sim: SimResult, s: Stats, level: number, curve?: AvoidCurve) {
  const key = (r: ReturnType<typeof wolfRun>) => r.kill != null ? 2 - r.kill / 1000 : r.done
  return ORB_SETS.map(o => wolfRun(sim, s, level, curve, o)).reduce((a, b) => key(b) > key(a) ? b : a)
}

/** 잡을 수 있는 가장 높은 단계 (구슬 최적 선택, ponytail: 단계마다 어려워진다고 보고 이분 탐색) */
export function wolfBest(sim: SimResult, s: Stats, curve?: AvoidCurve) {
  let lo = 0, hi = G.wolf.levels.length + 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (wolfBestOrbs(sim, s, m, curve).kill != null) lo = m; else hi = m }
  return lo
}
