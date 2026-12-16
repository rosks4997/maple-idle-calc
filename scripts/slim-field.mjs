// 챕터 사냥·일반 도전 (몬스터 여럿) 자료 → 앱용 src/data/content-field.json (Codex 추출 content-monsters.json, multi-target-119.json)
// 실행: node scripts/slim-field.mjs  (규칙: docs/monster-sim-119.md)
// maps: 이름 → [시작 x, y, 캠프 [x, y, InitTimeMs]...], fams: 가족 → [절대 주기?, [hp, 방어, 회피, 수, 보스?]...]
// stages: hunt/rush 키 → [맵, 캠프별 가족(배열 위치, 없거나 NoAutoSpawn = 0), 캠프별 적용 주기, 처치 경험치, 누적 상한, 제한 ms]
// area: 직업 → 스킬 → [대상 수, 앞, 뒤, 위, 아래] (RectAreaMm 순서는 미확인 가정), mods: 직업 → [마스터리, 스킬, 대상 수 +]
import { readFileSync, writeFileSync } from 'node:fs'
const d = JSON.parse(readFileSync('src/data/content-monsters.json', 'utf8'))
const mt = JSON.parse(readFileSync('docs/multi-target-119.json', 'utf8'))
const pos = (p) => p.split(',').slice(0, 2).map(Number)
const maps = {}, fams = {}, stages = { hunt: {}, rush: {} }
for (const kind of ['hunt', 'rush']) for (const [k, s] of Object.entries(d[kind])) {
  const m = d.maps[s.map]
  if (!m || !s.familyIds) continue // 맵·편성 없는 도전 (1-2·1-3·2-2·2-3)
  maps[s.map] ??= [...pos(m.StartingPoints[0].Position), ...m.Camps.flatMap(c => [...pos(c.Position), c.InitTimeMs ?? 0])]
  const ids = s.familyIds.map(id => {
    const f = d.families[id]
    if (!f || f.NoAutoSpawn) return 0
    fams[id] ??= [f.AbsoluteCoolTime ? 1 : 0, f.Monster.map(x => { const st = d.monsters[`${x.CreatureIndex}:${x.TierIndex}`]; return [Number(st.hp), st.defense, st.evasion, x.SpawnCount, x.IsBoss ? 1 : 0] })]
    return id
  })
  stages[kind][k] = [s.map, ids, s.effectiveCoolTimeMs, s.KillExp ?? 0, s.CampSpawn?.MaxAccMonsterCount ?? 0, s.ClearCondition?.[0]?.TimeLimitMs?.[0] ?? 0]
}
const area = {}, mods = {}
for (const [job, j] of Object.entries(mt.jobs)) {
  area[job] = {}
  for (const [sid, sk] of Object.entries(j.skills)) {
    const op = Object.values(sk.operations ?? {}).find(o => o.Type === 'GetDamageR' && o.RectAreaMm)
    if (op) area[job][sid] = [+op.MaxHitCount || 1, ...op.RectAreaMm.map(Number)]
  }
  for (const p of Object.values(j.projectiles ?? {})) for (const sid of p.SkillIndex ?? []) if (p.RectAreaMm) area[job][sid] = [p.MaxTargetCount || 1, ...p.RectAreaMm.map(Number)]
  mods[job] = (j.modifiers ?? []).filter(([, , o]) => o.Type === 'ModSkill' && o.Values?.[2] === 'MaxHitCount').map(([m, , o]) => [m, +o.Values[0], +o.Values[3]])
}
const out = { maps, fams, stages, area, mods }
writeFileSync('src/data/content-field.json', JSON.stringify(out))
console.log(Object.keys(maps).length, Object.keys(fams).length, Object.keys(stages.hunt).length, Object.keys(stages.rush).length, JSON.stringify(out).length)
