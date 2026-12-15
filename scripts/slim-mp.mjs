// 보스 시뮬 MP 추적용으로 src/data/viper-mp.json(코덱스 추출)에서 필요한 값만 뽑아 src/data/viper-mp-calc.json 생성
// 실행: node scripts/slim-mp.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('src/data/viper-mp.json', 'utf8'))
const cost = {} // 스킬 id → [기본 MP, 레벨 보정 없음]
for (const [id, s] of Object.entries(j.skills)) if (s.mpBase) cost[id] = [s.mpBase, s.disableSkillLevel ? 1 : 0]
const potions = [] // potions[레벨-1][단계] = 고정 회복량 (전 단계 최대 MP 비율 0, 쿨 12초)
for (const p of j.potions.levels) (potions[p.level - 1] ??= [])[p.step] = p.flat
const out = { version: j.version, factor: j.cost.factorByEffectiveLevel, cost, potions, potionCoolMs: j.potions.levels[0].coolTimeMs, regenBase: j.regen.baseMpRegen }
writeFileSync('src/data/viper-mp-calc.json', JSON.stringify(out))
console.log('bytes', JSON.stringify(out).length, cost)
