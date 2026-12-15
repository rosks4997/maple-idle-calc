// 바이퍼 직업 동작 (sim.ts의 Hooks). 인게임 대조로 손으로 맞춘 것. 자료·규칙: docs/viper-combat.md
import combat from '../../../data/viper-combat.json'
import mpData from '../../../data/viper-mp-calc.json'
import { avoidChance } from '../damage'
import { MOVE_ONLY, extendBuff, masteryMods, type Op } from '../jobData'
import type { Ctx, Hooks } from '../sim'

interface Dmg { operationNo: number; coefficientRawLv1: number; damageFlag: string; hits: number; levelFactorColumn: number | null; delayMs: number; queueDelayMs: number[]; modStats: { stat: string; valueRaw: number }[] }
interface Sk { id: number; name: string; heroSkill: { RequireLevel?: number } | null; levelSourceSkillId: number; coolTimeMs: number | null; durationMs: number | null; ticksMs: number[]; initialMinCoolTimeMs: number | null; damage: Dmg[] }
interface Mastery { id: number; requireCharacterLevel: number; operations: Op[] | null; statData: unknown }
const C = combat as unknown as { skills: Record<string, Sk>; masteries: Mastery[]; levelFactorCurves: Record<string, (number | null)[]> }
export const MASTERIES = C.masteries
const SK = (id: number) => C.skills[id]
const F = (col: number | null, lv: number) => (col == null ? 1000 : C.levelFactorCurves[col]?.[Math.max(1, Math.min(lv, 1000))] ?? 1000)
const jobOf = (id: number) => Math.floor(id / 1000) % 10
const BASE_ATTACKS = [114010, 113010, 112010, 111010]
const MPD = mpData as unknown as { factor: number[]; cost: Record<string, [number, number]> }
/** 스킬 MP 소모 (유효 스킬 레벨 기준, docs/viper-mp.md). 소모 비율·고정 보정 스탯은 아직 없음 */
export const mpCost = (id: number, lv: number) => {
  const c = MPD.cost[id]; if (!c) return 0
  return c[1] ? c[0] : c[0] + Math.trunc(c[0] * ((MPD.factor[Math.max(1, Math.min(lv, 1000))] ?? 1000) - 1000) / 1000)
}

export function viperHooks({ inp, T, tr, hits, casts, ready, coolLen, buff }: Ctx): Hooks {
  const has = (m: number) => inp.masteries.has(m)
  const learned = (id: number) => (SK(id)?.heroSkill?.RequireLevel ?? 0) <= inp.charLevel
  const lvOf = (id: number) => { const j = jobOf(SK(id)?.levelSourceSkillId ?? id); return j >= 1 && j <= 4 ? inp.baseLevels[j - 1] + inp.bonus[j - 1] + inp.allBonus : 1 }
  const equipped = new Set(inp.slots.filter(learned))
  const { give, hitsAdd, bossAdd, coolAdd, coolMul, durAdd, valAdd, enabled } = masteryMods(C.masteries.filter(m => has(m.id)).map(m => m.operations ?? []))
  const cool = (id: number) => Math.max(0, ((SK(id)?.coolTimeMs ?? 0) + (coolAdd[id] ?? 0)) * (coolMul[id] ?? 1))
  // 버프 지속시간(87): Buff 상태(바이퍼지션·윈드 부스터·민첩한 몸놀림·타임 리프·주사위 2~6)만. 어썰트 모드·서펜트 마크는 아님 (B13)
  const ext = (ms: number) => extendBuff(ms, inp.buffRaw)
  const buffVal = (id: number, raw: number, op: number, col = 21) => (Math.trunc(raw * F(col, lvOf(id)) / 1000) + (valAdd[`${id}:${op}:1`] ?? 0)) / 10 // %
  // 스킬별 최종 데미지 (메이플 용사 114100, 씨 서펜트 강화 II 114070)
  const skillFd: Record<number, number> = {}
  if (learned(114100)) { skillFd[113051] = Math.trunc(600 * F(23, lvOf(114100)) / 1000) / 10; skillFd[113020] = Math.trunc(400 * F(23, lvOf(114100)) / 1000) / 10 }
  if (learned(114070)) skillFd[112034] = Math.trunc(1000 * F(22, lvOf(114070)) / 1000) / 10

  let stoneN = 0, assaultEnd = -1
  const setStones = (t: number, n: number) => { stoneN = n; tr.stones.push({ t, n }) }
  // 럭키 다이스(113060, 패시브): 7초마다 주사위 → 1초 뒤 5초간 공격력 0~5%(곡선 22). 면 평균 기대값으로
  if (learned(113060)) {
    const avg = [0, 10, 20, 30, 40, 50].reduce((a, r) => a + Math.trunc(r * F(22, lvOf(113060)) / 1000), 0) / 6 / 10
    for (let k = 7000; k < T; k += 7000) { tr.dice.push({ s: k + 1000, e: k + 1000 + ext(5000), v: avg }); buff('럭키 다이스', k + 1000, k + 1000 + ext(5000)) } // 1면(0%)만 Buff 아님: 평균 0 기여라 같이 늘려도 기대값 같음
  }

  let faAcc = 0, faReady = 0, burstAcc = 0
  const HR = 1 - avoidChance(inp.stats.accuracy, inp.target.evasion, inp.curve) // 적중 발동은 맞았을 때만 (B07)
  const finalAttack = has(110235) && equipped.has(114030) && learned(114030)
  const addDamage = (sid: number, t: number, base: boolean, c = t) => {
    for (const d of SK(sid)?.damage ?? []) {
      const coef = Math.trunc(d.coefficientRawLv1 * F(d.levelFactorColumn, lvOf(sid)) / 1000) / 10
      const n = d.hits + (hitsAdd[`${sid}:${d.operationNo}`] ?? 0)
      const g = 1 + (give[sid] ?? 0) / 1000
      const when = t + d.delayMs + d.queueDelayMs.reduce((a, b) => a + b, 0) // 행동 틱(t) 뒤 큐 지연 (노틸러스: 700/배속 → 2000ms, docs/nautilus-timing.md Codex 확인). DelayMs와 큐가 둘 다 있을 때 합산은 미확인 가정
      if (when >= T) { if (!base && d.damageFlag !== 'Dot') (tr.late ??= []).push([sid, when]); continue } // 제한시간 넘어 도착하는 큐 피해는 버림 (종료 틱 처리 순서는 미확인 가정)
      const dot = d.damageFlag === 'Dot'
      hits.push({ t: when, c, sid, pct: coef * n * g * (1 + (skillFd[sid] ?? 0) / 100), base, boss: (bossAdd[sid] ?? 0), dot })
      // 전함 노틸러스 파이널 어택: 공격(지속 피해 제외)마다 30%, 쿨 1초 → 기대 빈도로 누적
      if (finalAttack && !dot && when >= faReady) { faAcc += inp.rng ? +(inp.rng() < 0.3 * HR) : 0.3 * HR; if (faAcc >= 1) { faAcc -= 1; faReady = when + 1000; addDamage(114031, when, false) } }
    }
  }

  if (equipped.has(114060)) { ready[114060] = SK(114060).initialMinCoolTimeMs ?? 0; coolLen[114060] = ready[114060] }
  if (has(110135) && equipped.has(113030)) setStones(0, 5) // 전투 시작 스톤 5개
  const base = BASE_ATTACKS.find(id => equipped.has(id)) ?? 10000
  const burst = learned(112030)
  return {
    base, actives: inp.slots.filter(id => equipped.has(id) && !BASE_ATTACKS.includes(id) && !MOVE_ONLY.has(id)), stonePer: buffVal(113030, 20, 1),
    can: (id, t) => id !== 113030 || (stoneN >= 5 && t >= assaultEnd),
    durMs: id => SK(id).durationMs ?? 1000, cost: id => mpCost(id, lvOf(id)), cool,
    cast(id, t, r) {
      const tick = t + (SK(id).ticksMs[0] ?? 0) / r
      if (id === base) {
        addDamage(id, tick, true)
        // 씨 서펜트 버스트: 기본 공격 적중 시 (쿨 7초)
        // 회피되면 안 터짐: 맞을 확률을 누적해 1이 될 때 (rng 있으면 굴림)
        if (burst && tick >= (ready[112030] ?? 0) && (burstAcc += inp.rng ? +(inp.rng() < HR) : HR) >= 1 - 1e-9) {
          burstAcc = 0
          ready[112030] = tick + cool(112030)
          casts[112030] = (casts[112030] ?? 0) + 1
          tr.events.push([tick, 112030])
          if (tick < assaultEnd && learned(113050)) addDamage(113051, tick, false)
          else {
            addDamage(learned(114070) ? 112034 : learned(113040) ? 112033 : 112032, tick, false)
            // 스톤 획득(113032)은 어썰트 모드가 아닐 때만 (어썰트 113050을 안 배웠으면 모드 중에도 버스트는 나감)
            if (equipped.has(113030) && stoneN < 5 && tick >= assaultEnd) setStones(tick, Math.min(5, stoneN + 1 + (enabled.has('112031:5') ? 1 : 0)))
          }
        }
      } else if (id === 113030) {
        const len = 10000 + (durAdd[113030] ?? 0)
        assaultEnd = tick + len; setStones(tick, 0)
        tr.fd.push({ s: tick, e: assaultEnd, v: buffVal(113030, 250, 1) }); buff('서펜트 어썰트', tick, assaultEnd)
      } else if (id === 114040) {
        const e = tick + ext(12000)
        tr.fd.push({ s: tick, e, v: buffVal(id, 100, 1) }); tr.pierce.push({ s: tick, e, v: buffVal(id, 50, 2) }); buff('바이퍼지션', tick, e)
      } else if (id === 114050) {
        const add = buffVal(id, 200, 1) * 10
        const e = tick + ext(15000) // 최종뎀 작업은 공속 작업을 감시해 같이 끝남
        tr.as.push({ s: tick, e, v: add }); buff('윈드 부스터', tick, e)
        tr.wb = [...tr.wb ?? [], { s: tick, e, v: 0 }] // 최종뎀 = 공속 × 200/1000: 버프 도중 공속이 바뀌면 따라 바뀜 (사용자 지정)
      } else if (id === 9000) {
        tr.as.push({ s: tick, e: tick + ext(15000), v: 150 }); buff('민첩한 몸놀림', tick, tick + ext(15000))
      } else if (id === 114060) {
        tr.fd.push({ s: tick, e: tick + ext(40000), v: buffVal(id, 150, 4) }); buff('타임 리프', tick, tick + ext(40000))
        const when = tick + 500 // 다른 스킬 쿨을 처음 길이의 절반만큼 줄임
        for (const k of Object.keys(ready).map(Number)) if (k !== 114060 && ready[k] > when) ready[k] = Math.max(when, ready[k] - (coolLen[k] ?? 0) / 2)
      } else {
        addDamage(id, tick, false)
        if (id === 113020 && !inp.ccImmune) tr.stun.push({ s: tick, e: tick + 1800, v: 1 })
        if (id === 114020 && learned(114080)) {
          // 씨 서펜트 인레이지 → 어썰트 마크(받는 피해 증가), 어썰트 모드면 인레이지 투사체
          const d = SK(114080).damage[0], hitT = tick + d.delayMs + d.queueDelayMs.reduce((a, b) => a + b, 0)
          addDamage(114080, tick, false)
          tr.weak.push({ s: hitT, e: hitT + 5000, v: Math.trunc(150 * F(21, lvOf(114080)) / 1000) })
          // 투사체는 적중 0.5초 뒤 생성(CreateProjectile DelayMs 500, B16), 생성 후 1·2·3·4·5초 판정 (Codex 확인). 보스가 범위 안에 계속 있다고 가정
          if (learned(114090) && hitT < assaultEnd) for (let k = 1; k <= 5; k++) addDamage(114091, hitT + 500 + k * 1000, false, tick)
        }
      }
    },
  }
}

export default viperHooks
