// 몬스터 여럿 콘텐츠 (챕터 사냥·일반 도전): 보스 시뮬의 타격 흐름(hitLog)을 몬스터 여럿에게 나눠 맞힘.
// 스폰·대상·이동 규칙: docs/monster-sim-119.md (Codex 정리, 클라이언트 1.19.0). 자료: src/data/content-field.json (scripts/slim-field.mjs)
// ponytail: 발판·점프 없이 평면 이동 (x 먼저, 그다음 y, 초당 2000mm), 캠프 퍼짐 무시(가운데 생성), 몬스터는 제자리,
// 이동하는 동안은 공격 안 함 (스킬 흐름이 멈췄다가 이어짐). 실측과 크게 다르면 발판 경로부터
import FD_JSON from '../../data/content-field.json'
export const TICK = 100
export const RUN_MMS = 2000 // CreatureStatTable 1~16 기본 RunSpeedMms (이동 버프는 미반영)
export const HUNT_SIM_MS = 120000 // 사냥 시뮬 길이 (이 흐름을 되풀이해 처치 수를 셈)

/** [대상 수, 앞, 뒤, 위, 아래] mm. RectAreaMm 순서 = 앞·뒤·위·아래 (미확인 가정) */
export type Area = [number, number, number, number, number]
export interface FieldMob { hp: number; mul: number; n: number }
export interface FieldCamp { x: number; y: number; init: number; cool: number; abs: boolean; mobs: FieldMob[] }
export interface FieldStage { start: [number, number]; camps: FieldCamp[]; maxAcc: number; endMs: number }
export interface FieldResult { kills: number; spawned: number; clearMs: number | null; left: number; walkMs: number }

/** log = [ms, 1타 피해, 동료, 스킬] (보스 시뮬 hitLog, 기준 몬스터 피해). 몬스터마다 mul(방어·회피·보스 피해 차이)을 곱함 */
export function fieldRun(st: FieldStage, log: [number, number, number, number][], logMs: number, areaOf: (sid: number) => Area, main: Area): FieldResult {
  type Mob = { x: number; y: number; hp: number; mul: number; camp: number }
  const alive: Mob[] = [], campAlive = st.camps.map(() => 0), wipedAt = st.camps.map(() => -1), done = st.camps.map(() => false)
  let px = st.start[0], py = st.start[1], face = 1, clock = 0, li = 0, kills = 0, acc = 0, walkMs = 0
  const inRect = (m: Mob, a: Area) => { const dx = (m.x - px) * face, dy = m.y - py; return dx <= a[1] && dx >= -a[2] && dy <= a[3] && dy >= -a[4] }
  const spawn = (i: number) => {
    const c = st.camps[i]
    for (const m of c.mobs) for (let k = 0; k < m.n; k++) alive.push({ x: c.x, y: c.y, hp: m.hp, mul: m.mul, camp: i })
    campAlive[i] += c.mobs.reduce((a, m) => a + m.n, 0); acc += c.mobs.reduce((a, m) => a + m.n, 0)
  }
  for (let t = 0; t <= st.endMs; t += TICK) {
    // 스폰: 절대 주기 캠프 = (t % 주기 = 0)이고 비어 있을 때. 상대 캠프 = 첫 회 InitTimeMs, 이후 전멸 + 주기 (주기 0 = 한 번만). 한 틱에 상대 캠프 3곳까지
    let rel = 0
    st.camps.forEach((c, i) => {
      if (st.maxAcc && acc >= st.maxAcc) { if (!c.abs) done[i] = true; return }
      if (c.abs) { if (t >= c.init && c.cool > 0 && t % c.cool === 0 && !campAlive[i]) spawn(i); return }
      if (done[i] || rel >= 3) return
      const ready = wipedAt[i] < 0 ? c.init : wipedAt[i] + c.cool
      if (t >= ready && !campAlive[i] && (wipedAt[i] < 0 || c.cool > 0)) { spawn(i); rel++; if (!c.cool) done[i] = true }
    })
    if (st.camps.every((c, i) => !c.abs && done[i]) && !alive.length) return { kills, spawned: acc, clearMs: t, left: 0, walkMs }
    if (!alive.length) continue
    // 대상: |dx| + trunc(1.25 |dy|)가 가장 작은 몬스터 (GetNearScore). 주 스킬 범위 밖이면 그쪽으로 걸어감
    const near = alive.reduce((b, m) => Math.abs(m.x - px) + Math.trunc(1.25 * Math.abs(m.y - py)) < Math.abs(b.x - px) + Math.trunc(1.25 * Math.abs(b.y - py)) ? m : b)
    if (near.x !== px) face = Math.sign(near.x - px)
    if (!inRect(near, main)) {
      let step = RUN_MMS * TICK / 1000
      const sx = Math.min(step, Math.max(0, Math.abs(near.x - px) - main[1] / 2)); px += face * sx; step -= sx
      if (step > 0) py += Math.sign(near.y - py) * Math.min(step, Math.abs(near.y - py))
      walkMs += TICK
      continue
    }
    // 스킬 흐름을 한 틱 진행: 타격마다 범위 안 가까운 순으로 대상 수만큼. ponytail: 흐름 끝(logMs)에 닿으면 처음부터 반복
    clock += TICK
    for (; ; li++) {
      if (li >= log.length) { li = 0; clock -= logMs; if (clock <= 0) break }
      const h = log[li]
      if (h[0] >= clock) break
      const a = areaOf(h[3])
      const hit = alive.filter(m => m.hp > 0 && inRect(m, a)).sort((p, q) => Math.abs(p.x - px) + Math.abs(p.y - py) - Math.abs(q.x - px) - Math.abs(q.y - py)).slice(0, a[0])
      for (const m of hit) m.hp -= h[1] * m.mul
    }
    for (let k = alive.length - 1; k >= 0; k--) if (alive[k].hp <= 0) {
      const c = alive[k].camp; alive.splice(k, 1); kills++
      if (!--campAlive[c]) wipedAt[c] = t
    }
  }
  return { kills, spawned: acc, clearMs: null, left: alive.length, walkMs }
}

type FD = { maps: Record<string, number[]>; fams: Record<string, [number, number[][]]>; stages: Record<FieldKind, Record<string, [string, number[], number[], number, number, number]>>
  area: Record<string, Record<string, Area>>; mods: Record<string, [number, number, number][]> }
const D = FD_JSON as unknown as FD
export type FieldKind = 'hunt' | 'rush'
const order = (k: string) => k.split('-').reduce((a, x) => a * 100 + +x, 0)
/** 단계 키 (챕터-번호) 순서대로 */
export const FIELD_KEYS: Record<FieldKind, string[]> = { hunt: Object.keys(D.stages.hunt).sort((a, b) => order(a) - order(b)), rush: Object.keys(D.stages.rush).sort((a, b) => order(a) - order(b)) }
/** 시뮬 기준 몬스터 = 첫 일반 몬스터 (방어·회피), 처치 경험치, 제한 시간 (사냥은 0) */
export function fieldRef(kind: FieldKind, key: string) {
  const [, ids, , exp, , timeMs] = D.stages[kind][key]
  const m = ids.flatMap(id => id ? D.fams[id][1] : []).find(x => !x[4]) ?? D.fams[ids.find(Boolean)!][1][0]
  return { def: m[1], eva: m[2], exp, timeMs }
}
/** mulOf(방어, 회피, 보스?) = 기준 몬스터 대비 1타 피해 배율 */
export function fieldStage(kind: FieldKind, key: string, endMs: number, mulOf: (def: number, eva: number, boss: boolean) => number): FieldStage {
  const [map, ids, cools, , maxAcc] = D.stages[kind][key], m = D.maps[map]
  const camps = ids.flatMap((id, i) => id ? [{ x: m[2 + i * 3], y: m[3 + i * 3], init: m[4 + i * 3], cool: cools[i], abs: !!D.fams[id][0],
    mobs: D.fams[id][1].map(([hp, def, eva, n, boss]) => ({ hp, n, mul: mulOf(def, eva, !!boss) })) }] : [])
  return { start: [m[0], m[1]], camps, maxAcc, endMs }
}
/** 스킬별 범위·대상 수 (연구한 마스터리의 MaxHitCount 더하기 포함). 주 범위 = 피해가 가장 큰 범위 스킬 (이동 판단).
 *  자료에 범위가 없는 타격(동료·파이널 어택 등)은 주 범위에 1마리 (미확인 가정) */
export function fieldAreas(job: string, masteries: Set<number>, log: [number, number, number, number][]) {
  const a: Record<string, Area> = Object.fromEntries(Object.entries(D.area[job] ?? {}).map(([k, v]) => [k, [...v] as Area]))
  for (const [m, sid, add] of D.mods[job] ?? []) if (masteries.has(m) && a[sid]) a[sid][0] += add
  const by = new Map<number, number>()
  for (const h of log) if (a[h[3]]) by.set(h[3], (by.get(h[3]) ?? 0) + h[1])
  const top = [...by].sort((p, q) => q[1] - p[1])[0]?.[0]
  const main: Area = top != null ? a[top] : [1, 600, 0, 300, 50]
  const one: Area = [1, main[1], main[2], main[3], main[4]]
  return { main, areaOf: (sid: number) => a[sid] ?? one }
}
