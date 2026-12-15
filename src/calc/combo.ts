// 유물·동료 조합 추천. 보스 탭에서 고른 보스·동료 소환 시점 그대로, 조합만 바꿔 다시 시뮬
import { inheritRatio } from '../engine/sim/companionSim'
import { clearCheck } from '../engine/sim/sim'
import { GUILD, guildBossRun, wolfBestOrbs } from '../engine/growth/guild'
import bosses from '../../data/stage-bosses.json'
import companionsJson from '../data/companions.json'
import { SUB_COMPANION_SLOTS, type StoreData } from '../state/store'
import { bossWorth, type CustomTarget, type Override } from './worth'

type W = ReturnType<typeof bossWorth>
/** 보호막·회복까지 넣은 처치 판정 (보스 HP 없는 허수아비는 null) */
export const verdict = (w: W) => w.sim && w.guild === 'wolf' ? wolfBestOrbs(w.sim, w.stats, w.guildLevel, w.curve)
  : w.sim && w.bossHp ? clearCheck(w.sim, w.bossHp, w.bossEvents, w.shieldMul, w.healCut) : null
/**
 * 클리어에 필요한 딜 배율 (1 = 딱 클리어, 1 미만 = 여유). 피해를 k배 = HP·보호막·회복을 1/k로 놓고 실제 판정(clearCheck)으로 이분 탐색.
 * 보호막 교체·최대 HP 넘는 회복을 그대로 따라감 (전부 더하던 근사는 필요 딜을 부풀림, B01). 챕터 보스만 (HP 없으면 null)
 */
export function needMul(w: W): number | null {
  if (!w.sim || !w.bossHp || w.guild) return null
  const ok = (k: number) => clearCheck(w.sim!, w.bossHp! / k, w.bossEvents.map(e => ({ ...e, amt: e.amt / k })), w.shieldMul, w.healCut).kill != null
  // lo = 못 잡는 배율, hi = 잡는 배율이 되게 범위를 넓힘 (B22: 8192 다음 16384에서 바로 포기·하한이 잡는 쪽이던 것)
  let lo = 1, hi = 1
  if (ok(1)) { while (ok(lo)) { hi = lo; lo /= 2; if (lo < 1e-6) return hi } }
  else { while (!ok(hi)) { lo = hi; hi = Math.min(hi * 2, 1e4); if (hi === lo) return Infinity } }
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m }
  return hi
}
/** 오차 범위: 확률(파이널 어택·동료 발동·동료 FireRatio 선택·시작 위상)을 n판 굴린 10~90% 구간, 시작 위상(0·250·500·750ms)별 최소~최대, 소환 시점 ±2·4초의 최소~최대 (점수 단위, score와 같음) */
export function spread(store: StoreData, stage: string, custom: CustomTarget | undefined, relicPresetId: string, summonAt: number | undefined, w: W, n = 40) {
  if (!w.sim) return null
  const of = (sim: NonNullable<W['sim']>) => score({ ...w, sim })
  let seed = 1
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 } // ponytail: 고정 시드 → 같은 입력이면 같은 범위
  const luck = Array.from({ length: n }, () => of(w.run(w.stats, 0, w.slots, w.tgt, rng))).sort((a, b) => a - b)
  const at = summonAt ?? custom?.summonAt
  const first = custom?.guild ? GUILD[custom.guild].firstReadyMs : 0 // 길드는 동료 첫 준비 전엔 못 부름 (bestSummon과 같은 하한, Codex 2차 ⑦)
  const timing = at == null || !w.main ? null : [-4000, -2000, 2000, 4000].filter(d => at + d >= first)
    .map(d => score(bossWorth(store, stage, custom, relicPresetId, at + d))).concat(score(w))
  const phase = (w.sim.phaseLogs ?? []).map(h => of({ ...w.sim!, hitLog: h, phaseLogs: [h], total: h.reduce((t, x) => t + x[1], 0) }))
  return { luck: [luck[Math.floor(n * 0.1)], luck[Math.ceil(n * 0.9) - 1]] as const, phase: phase.length ? [Math.min(...phase), Math.max(...phase)] as const : null, timing: timing && [Math.min(...timing), Math.max(...timing)] as const }
}
/** 추천 동료 소환 시점: 6초부터 2초 간격으로 다 돌려 보고 가장 빨리 잡는/많이 깎는 시점 (메인 동료 없으면 at null) */
/**
 * 소환 후보를 2초 격자에서 100ms(1틱) 늦춤: 같은 틱이면 동료 스탯 복사가 유물 타이머(육각 중첩)보다 먼저라 (B14)
 * 40.0초 소환은 1중첩, 40.1초는 2중첩을 계승. 사람은 중첩이 뜬 걸 보고 부르므로 뒤쪽이 실제에 가까움 (2026-12-15 사용자 실측 13% ↔ 40.1초 12.9%)
 */
export const SUMMON_LAG = 100
export function bestSummon(store: StoreData, stage: string | undefined, custom: CustomTarget | undefined, relicPresetId?: string, ov?: Override) {
  const T = bossWorth(store, stage, custom).timeMs // 길드 보스는 사망 보너스까지 (custom.timeMs = 기본 50초, Codex 점검 ⑤)
  let best: { at: number | null; w: W; s: number } | null = null
  const first = custom?.guild ? GUILD[custom.guild].firstReadyMs : 6000 // 길드: 동료 첫 준비(토벌 12초)부터
  for (let at = first + SUMMON_LAG; at < T - 2000; at += 2000) {
    const w = bossWorth(store, stage, custom, relicPresetId, at, ov)
    if (!w.sim?.events.some(e => e[1] === -1)) return { at: null, w, s: score(w, true) } // 메인 동료 없음
    const s = score(w, true)
    if (!best || s > best.s) best = { at, w, s }
  }
  return best ?? { at: null, w: bossWorth(store, stage, custom, relicPresetId, undefined, ov), s: 0 }
}
/**
 * 현상수배: 메인 소환 시점을 정한 뒤 서브 1·2를 준비된 뒤 얼마나 늦게 부를지 (서브 1을 늦추면 서브 2도 밀림).
 * ponytail: 서브 1 → 서브 2 차례로 0~30초를 2초 간격으로 (한 번씩만 훑음). 서로 얽힌 효과가 크면 두 바퀴 돌리기
 */
export function bestSubDelays(store: StoreData, stage: string | undefined, custom: CustomTarget, relicPresetId: string | undefined, summonAt: number | undefined) {
  const d = [0, 0]
  for (const k of [0, 1]) {
    let best = -Infinity, pick = 0
    for (let ms = 0; ms <= 30000; ms += 2000) {
      const w = bossWorth(store, stage, { ...custom, subDelays: d.map((x, i) => i === k ? ms : x) }, relicPresetId, summonAt)
      const s = score(w)
      if (s > best + 1e-12) { best = s; pick = ms }
    }
    d[k] = pick
  }
  return d
}
/**
 * 지금 스탯으로 깰 수 있는 가장 높은 챕터 보스와 그 다음 보스 (추천 소환 시점 기준).
 * ponytail: 순서대로 어려워진다고 보고 이분 탐색. 기본 시점에 깨면 그걸로 끝, 못 깨면 소환 시점을 다 돌려 봄
 */
export function bestStage(store: StoreData, relicPresetId?: string) {
  const list = bosses.bosses
  const kills = (i: number) => verdict(bossWorth(store, list[i].stage, undefined, relicPresetId))?.kill != null
    || verdict(bestSummon(store, list[i].stage, undefined, relicPresetId).w)?.kill != null
  let lo = -1, hi = list.length // lo = 깨는 마지막, hi = 못 깨는 첫
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (kills(m)) lo = m; else hi = m }
  return { best: lo >= 0 ? list[lo].stage : null, next: hi < list.length ? list[hi].stage : null }
}
/**
 * 챕터 보스 판정을 시작 위상마다 따로 해서 가장 잘 나온 것 (무한 도전이라 추천은 고점 기준, 사용자 지정 2026-12-15).
 * 화면 판정·오차 범위는 평균(verdict) 그대로. ponytail: 토벌전·현상수배는 평균 판정 유지 (위상별 판정 함수가 따로라)
 */
export function verdictBest(w: W) {
  const ls = w.sim?.phaseLogs
  if (!w.sim || !w.bossHp || w.guild || !ls || ls.length < 2) return verdict(w)
  return ls.map(h => clearCheck({ ...w.sim!, hitLog: h, total: h.reduce((t, x) => t + x[1], 0) }, w.bossHp!, w.bossEvents, w.shieldMul, w.healCut))
    .reduce((a, b) => (b.kill != null ? a.kill == null || b.kill < a.kill : a.kill == null && b.done > a.done) ? b : a)
}
/** 클리어면 빨리 잡을수록, 아니면 많이 깎을수록 (허수아비는 총 피해). best = 추천용 (위상 중 고점) */
export function score(w: W, best = false) {
  if (w.guild === 'boss' && w.sim) return guildBossRun(w.sim, w.stats, w.curve, w.stunAt).score
  const v = best ? verdictBest(w) : verdict(w)
  return !v ? w.sim?.total ?? 0 : v.kill != null ? 2 - v.kill / 1000 : v.done
}
/** b가 a보다 나은가: 상대 오차 (HP가 아주 크면 done 차이가 1e-9보다 작아 큰 개선도 묻히던 것, B21) */
const better = (b: Combo, a: Combo) => b.s - a.s > Math.abs(a.s) * 1e-9
/** at = 이 조합의 추천 소환 시점 (자동 소환일 때만) */
export interface Combo { ov: Override; w: W; s: number; at?: number | null }

/** 이 조합의 소환 시점까지 다시 찾음 (공속·육각 중첩 등이 바뀌면 최적 시점이 바뀜). ponytail: 6초 간격으로 찾고 그 주변 2초 간격 (2초 전수 31번 대신 ~14번) */
function autoAt(store: StoreData, stage: string, custom: CustomTarget | undefined, relicPresetId: string, ov: Override, T: number): Combo {
  const at = (t: number) => { const w = bossWorth(store, stage, custom, relicPresetId, t, ov); return { ov, w, s: score(w, true), at: t } }
  const pick = (ts: number[]) => ts.map(at).reduce((a, b) => b.s > a.s ? b : a)
  const first = (custom?.guild ? GUILD[custom.guild].firstReadyMs : 6000) + SUMMON_LAG
  const coarse = pick(Array.from({ length: Math.max(1, Math.ceil((T - first - 2000) / 6000)) }, (_, i) => first + i * 6000))
  return pick([-4000, -2000, 0, 2000, 4000].map(d => coarse.at + d).filter(t => t >= first && t < T - 2000))
}

/** 유물: 지금 세트에서 한 개씩 넣기·바꾸기로 오르는 동안 반복 (ponytail: 언덕 오르기. 보유 20개·4칸이면 전수 4845번 대신 수십 번) */
export function recommendRelics(store: StoreData, stage: string, custom: CustomTarget | undefined, relicPresetId: string, summonAt?: number, auto = false): Combo {
  const T = bossWorth(store, stage, custom, relicPresetId).timeMs
  // auto: 세트마다 소환 시점도 다시 (육각 중첩이 쌓인 뒤 소환하면 동료도 그 중첩을 계승)
  const run = (relics: string[]): Combo => {
    if (auto && summonAt != null) return autoAt(store, stage, custom, relicPresetId, { relics }, T)
    const w = bossWorth(store, stage, custom, relicPresetId, summonAt, { relics }); return { ov: { relics }, w, s: score(w, true), at: summonAt }
  }
  const owned = Object.keys(store.inventory.relics) // 콘텐츠 전용 유물도 잠재는 적용돼서 후보에 둠
  const n = store.inventory.relicSlots
  let best = run(bossWorth(store, stage, custom, relicPresetId).relics.filter(id => owned.includes(id)))
  // 조합이 적으면 칸을 다 채운 조합 전수 (한 칸 교체로는 두 칸 동시 교체가 필요한 조합을 못 찾음, B21)
  const k = Math.min(n, owned.length), all: string[][] = []
  const pick = (from: number, cur: string[]) => { if (all.length > 60) return; if (cur.length === k) { all.push(cur); return } for (let i = from; i < owned.length; i++) pick(i + 1, [...cur, owned[i]]) }
  pick(0, [])
  if (all.length <= 60) best = all.map(run).reduce((a, b) => better(b, a) ? b : a, best)
  for (let it = 0; it < 10; it++) {
    const cur = best.ov.relics!
    const tries = owned.filter(id => !cur.includes(id)).flatMap(id => [
      ...(cur.length < n ? [[...cur, id]] : []),
      ...cur.map((_, i) => cur.map((x, j) => j === i ? id : x)),
    ])
    const top = tries.map(run).reduce((a, b) => better(b, a) ? b : a, best)
    if (top === best) break
    best = top
  }
  return best
}

/**
 * 동료: 서브는 하나씩 붙여 가며 시뮬(공속 → 공격 횟수·헬레나 장갑·윈드 부스터까지 다시), 메인은 보유 동료마다 소환까지 시뮬,
 * 마지막에 서브를 한 칸씩 바꿔 오르는 동안 반복. auto = 소환 시점도 조합마다 다시 찾음 (공속이 바뀌면 최적 시점이 바뀜)
 */
export function recommendCompanions(store: StoreData, stage: string, custom: CustomTarget | undefined, relicPresetId: string, summonAt?: number, auto = false): Combo {
  const owned = Object.keys(store.inventory.companions).filter(id => store.inventory.companions[id] > 0)
  const now = bossWorth(store, stage, custom, relicPresetId, summonAt)
  const nSubs = Math.min(store.inventory.companionSlots ?? SUB_COMPANION_SLOTS, Math.max(0, owned.length - 1)) // 개방된 서브 칸을 다 채움 (메인 1명 빼고)
  if (!now.sim) return { ov: {}, w: now, s: score(now, true) }
  const memo = new Map<string, Combo>()
  const evalOv = (ov: Override): Combo => {
    const k = `${ov.main}|${ov.subs!.join()}`
    let c = memo.get(k)
    if (!c) {
      // ponytail: 찾는 동안은 소환 시점 고정 (조합마다 시점을 찾으면 10배 느림). auto면 마지막 후보들만 2초 간격 전수(fine)로 다시 잼.
      // 메인 후보를 고정 시점으로 거른 위 3명 밖에 늦게 불러야 좋은 메인이 있으면 놓침 → 후보 수를 늘리면 됨
      const w = bossWorth(store, stage, custom, relicPresetId, summonAt, ov); c = { ov, w, s: score(w, true), at: summonAt }
      memo.set(k, c)
    }
    return c
  }
  // 서브 순서: 메인 없이 하나씩 붙여 가며 총딜 (유물 파생 효과는 bossWorth가 바뀐 공속·크확으로 다시 계산)
  const tot = (subs: string[]) => evalOv({ main: null, subs }).w.sim?.total ?? 0
  const order: string[] = []
  while (order.length < Math.min(owned.length, nSubs + 1)) {
    const rest = owned.filter(id => !order.includes(id))
    order.push(rest.reduce((a, b) => tot([...order, b]) > tot([...order, a]) ? b : a))
  }
  // 지금 조합도 개방 칸만큼 (빈 칸은 위 순서대로 채움, 넘치면 자름)
  const curSubs = now.team.filter(x => x !== now.main).slice(0, nSubs)
  for (const id of order) if (curSubs.length < nSubs && id !== now.main && !curSubs.includes(id)) curSubs.push(id)
  const cur: Combo = curSubs.join() === now.team.filter(x => x !== now.main).join() ? { ov: { main: now.main, subs: curSubs }, w: now, s: score(now, true), at: summonAt } : evalOv({ main: now.main, subs: curSubs })
  const job = (id: string) => id.split(':')[0]
  const lvVal = (id: string) => { const e = eqOf(id)[0], lv = store.inventory.companions[id] ?? 1; return e?.values[Math.min(Math.max(1, Math.round(lv)), e.values.length) - 1] ?? 0 }
  // 같은 직업·같은 장착 스탯에 보유 레벨 값이 같거나 큰 높은 등급이 남아 있으면 이건 볼 필요 없음 (등급만으로 거르면 에픽 30레벨 19.5% > 유니크 1레벨 10%를 놓침)
  const beaten = (id: string, used: (string | null | undefined)[]) => owned.some(o => o !== id && !used.includes(o) && job(o) === job(id) && rank(o) > rank(id) && eqStat(o) === eqStat(id) && lvVal(o) >= lvVal(id))
  // 서브 한 칸씩 바꾸기 (ponytail: 언덕 오르기)
  const climb = (start: Combo) => {
    let c = start
    for (let it = 0; it < 5; it++) {
      const { main, subs } = c.ov, used = [main, ...subs!]
      const tries = owned.filter(id => !used.includes(id) && !beaten(id, used)).flatMap(id => subs!.map((_, i) => ({ main, subs: subs!.map((x, j) => j === i ? id : x) })))
      const next = tries.map(evalOv).reduce((a, b) => better(b, a) ? b : a, c)
      if (next === c) break
      c = next
    }
    return c
  }
  // 메인 후보마다 같은 서브로 먼저 비교 → 위 3명은 메인마다 서브를 따로 맞춤 (한 메인에 맞춘 서브를 모두에 쓰면 메인+서브 조합을 놓침)
  const mains = owned.filter(m => inheritRatio(m, store.inventory.companions[m], store.profile.level))
    .map(m => evalOv({ main: m, subs: order.filter(x => x !== m).slice(0, nSubs) }))
    .sort((a, b) => b.s - a.s).slice(0, 3)
  // 자동 소환: 후보 조합마다 소환 시점을 2초 간격 전수로 찾아 비교
  const fine = (c: Combo): Combo => { if (!auto || !c.ov.main) return c; const b = bestSummon(store, stage, custom, relicPresetId, c.ov); return b.at == null ? c : { ov: c.ov, w: b.w, s: b.s, at: b.at } }
  const climbed = [cur, ...mains].map(climb)
  let best = climbed.reduce((a, b) => better(b, a) ? b : a)
  // 같은 서브에서 메인만 다시 (서브가 바뀐 뒤 더 맞는 메인, B21)
  for (const m of owned) {
    if (m === best.ov.main || !inheritRatio(m, store.inventory.companions[m], store.profile.level)) continue
    const subs = best.ov.subs!.includes(m) ? best.ov.subs!.map(x => x === m ? best.ov.main : x).filter((x): x is string => !!x) : best.ov.subs!
    if (subs.length < best.ov.subs!.length) continue // 메인이 없던 조합에서 서브가 한 칸 줄어드는 교환은 안 함
    const c = evalOv({ main: m, subs })
    if (better(c, best)) best = c
  }
  // 서브: 같은 직업·같은 장착 스탯에 보유 레벨 값이 같거나 큰 높은 등급이 남아 있으면 그걸로 (시뮬 위상 오차로 낮은 등급이 근소하게 이기던 것)
  const upgrade = (c: Combo): Combo => {
    const subs = [...c.ov.subs!]
    for (let i = 0; i < subs.length; i++) {
      const used = [c.ov.main, ...subs]
      const up = owned.filter(o => !used.includes(o) && job(o) === job(subs[i]) && rank(o) > rank(subs[i]) && eqStat(o) === eqStat(subs[i]) && lvVal(o) >= lvVal(subs[i]))
        .sort((x, y) => rank(y) - rank(x))[0]
      if (up) subs[i] = up
    }
    return subs.join() === c.ov.subs!.join() ? c : evalOv({ main: c.ov.main, subs })
  }
  // 현상수배: 장착 서브 중 앞 두 명만 차례로 참전(나머지는 장착 스탯만) → 참전 2명·순서를 장착 서브 전체에서 고름 (서브 1·2만 바꾸던 것, Codex 점검 ⑥·2차 ②)
  // ponytail: 서브 n명이면 후보마다 n(n−1)번. 장착 칸이 늘어 느려지면 상위 후보에만
  const swap = (x: Combo) => {
    const s = x.ov.subs!
    if (custom?.guild !== 'wolf' || s.length < 2) return [x]
    return s.flatMap((a, i) => s.flatMap((b, j) => i === j ? [] : [i === 0 && j === 1 ? x : evalOv({ main: x.ov.main, subs: [a, b, ...s.filter((_, k) => k !== i && k !== j)] })]))
  }
  best = [...climbed, best].map(upgrade).flatMap(swap).map(fine).reduce((a, b) => better(b, a) ? b : a)
  return best
}
const eqOf = (id: string) => (companionsJson as unknown as { id: string; equipped: { stat: string; values: number[] }[] }[]).find(c => c.id === id)?.equipped ?? []
const eqStat = (id: string) => eqOf(id).map(e => e.stat).join()
const GRADES = ['normal', 'rare', 'epic', 'unique', 'legendary']
const rank = (id: string) => GRADES.indexOf(id.split(':')[1])
