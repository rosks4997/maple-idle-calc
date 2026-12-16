// 콘텐츠 자료(Codex 추출 src/data/content-monsters.json, 6MB) → 보스 한 마리 콘텐츠만 앱용 src/data/content-bosses.json
// 실행: node scripts/slim-content.mjs  (docs/monster-sim-119.md)
// ponytail: 몬스터 여럿(사냥·일반 도전·경험치·장비 던전·용사의 수련장)은 다중 대상 시뮬이 생기면 추가
import { readFileSync, writeFileSync } from 'node:fs'
const d = JSON.parse(readFileSync('src/data/content-monsters.json', 'utf8'))
const row = (s) => {
  const m = d.families[s.familyIds[0]].Monster[0], st = d.monsters[`${m.CreatureIndex}:${m.TierIndex}`]
  // ExtraSkill 3 = ImmuneCcBossNoIcon (CC 면역). 무한 HP(월드보스 20단계)는 hp 0 = 점수만
  return { hp: s.InfiniteBossHp ? 0 : Number(st.hp), def: st.defense, eva: st.evasion, timeMs: s.ClearCondition[0].TimeLimitMs[0], cc: m.ExtraSkill?.includes(3) ?? false }
}
const list = (src, key) => Object.keys(src).filter(k => k.startsWith(`${key}-`)).sort((a, b) => +a.split('-')[1] - +b.split('-')[1]).map(k => row(src[k]))
const out = { world: list(d.worldBoss, 3000), weapon: list(d.growth, 1000), enhance: list(d.growth, 1003) }
writeFileSync('src/data/content-bosses.json', JSON.stringify(out))
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])), JSON.stringify(out).length)
