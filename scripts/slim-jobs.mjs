// 직업 전투 자료(Codex 추출 src/data/<job>-combat.json, <job>-mp.json) → 앱용 src/data/jobs/<job>.json + _curves.json
// 실행: node scripts/slim-jobs.mjs
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read = f => JSON.parse(readFileSync(f, 'utf8'))
const NOT_JOB = new Set(['companion', 'relic'])
mkdirSync('src/data/jobs', { recursive: true })
let curves = null
const list = []
for (const f of readdirSync('src/data').filter(f => f.endsWith('-combat.json'))) {
  const job = f.replace('-combat.json', '')
  if (NOT_JOB.has(job)) continue
  const c = read(`src/data/${f}`)
  const mp = read(`src/data/${job}-mp.json`)
  const name = /^# (\S+)/.exec(readFileSync(`docs/${job}-combat.md`, 'utf8'))[1]
  if (c.levelFactorCurves['20']) curves ??= c.levelFactorCurves
  const cfg = c.configuration
  const skills = {}
  for (const [id, s] of Object.entries(c.skills)) {
    const r = s.raw ?? {}
    skills[id] = {
      // '○○ 연계 12031'의 번호는 화면에 안 보이게
      name: s.name?.replace(/ 연계 \d+$/, ' 연계') ?? null, step: s.heroSkill?.JobStep ?? null, req: s.heroSkill?.RequireLevel ?? null, type: s.heroSkill?.HeroSkillType ?? null,
      trig: r.TriggerType ?? null, cond: r.TriggerCondition ?? null, chance: s.triggerChanceRaw ?? 1000, timer: r.TriggerTimeMs?.map(x => isNaN(+x) ? x : +x) ?? null, // 식(#FastByAttackSpeed)은 문자열 그대로 (Number면 NaN → 발동 안 하던 것)
      cool: s.coolTimeMs, dur: s.durationMs, ticks: s.ticksMs,
      // 틱별 실행 작업 번호 (TickTimeMs '600[1:3]'). 목록 없는 틱 = null (전체 후보). docs/combat-timing-handoff.md 행동과 작업 선택
      tickOps: s.tickOperations?.some(x => x.operationNos) ? s.tickOperations.map(x => x.operationNos ?? null) : undefined, init: s.initialMinCoolTimeMs, flags: s.flags, src: s.levelSourceSkillId,
      mp: mp.skills?.[id]?.mpBase ?? s.mp ?? 0, mpFixed: !!mp.skills?.[id]?.disableSkillLevel,
      // 피해 큐 [q0, q1]은 합치지 않음 (q1은 거리 계수), dist = DistanceDelayMs
      dmg: s.damage.map(d => ({ op: d.operationNo, coef: d.coefficientRawLv1, dot: d.damageFlag === 'Dot', hits: d.hits, col: d.levelFactorColumn,
        delay: d.delayMs, queue: d.queueDelayMs.map(Number), dist: d.distanceDelayMs ?? 0, ticks: d.castTicksMs ?? [], flags: d.flags, mastery: d.enabledByMasteryId,
        boss: d.modStats.reduce((a, m) => a + (m.stat === 'AttackPowerToBoss' ? m.valueRaw : 0), 0),
        // 마스터리 ModStatAddValue는 이 작업의 ModStats 종류에 더해짐 → 보스 쪽인지 알아야 함 (docs/job-damage-share-four.md 신궁)
        toBoss: d.modStats.some(m => m.stat === 'AttackPowerToBoss') })),
      attr: r.AttrFlag ?? null, ops: r.Operations ?? [],
    }
  }
  const projectiles = Object.fromEntries(Object.entries(c.projectiles ?? {}).map(([id, p]) => [id, { child: p.SkillIndex ?? [], tick: p.TickTimeMs?.[0] ?? null, tick2: p.TickTimeMs?.[1] ?? null, dur: p.DurationTimeMs ?? null, fires: p.MaxFireCount ?? null, cap: p.MaxProjectileCount ?? null, speed: p.SpeedMms }]))
  const states = Object.fromEntries(Object.entries(c.states ?? {}).filter(([, s]) => (s.MaxStack ?? 1) > 1).map(([k, s]) => [k, s.MaxStack]))
  const out = {
    job, name, main: cfg.mainStat ?? 'Str', sub: cfg.subStat ?? 'Dex', base: cfg.baseAttackIds, actives: cfg.heroActiveIds,
    skills, projectiles, states, macros: c.simRules?.macros ?? {},
    masteries: c.masteries.map(m => ({ id: m.id, eff: m.effectSkillId ?? null, req: m.requireCharacterLevel, main: m.mainNode, ops: m.operations ?? [], stat: m.statData ?? null })),
    statWindow: (c.statWindow ?? []).map(w => ({ m: w.masteryId, s: w.skillId, op: w.operationNo ?? null, stat: w.stat, type: w.type, raw: w.valueRawLv1, col: w.levelFactorColumn ?? null, cat: w.category, cond: w.condition ?? null, by: w.enabledByMasteryId ?? null })),
  }
  writeFileSync(`src/data/jobs/${job}.json`, JSON.stringify(out))
  list.push([job, name, JSON.stringify(out).length])
}
writeFileSync('src/data/jobs/_curves.json', JSON.stringify(curves))
console.log(list)
