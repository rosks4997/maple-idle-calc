// 레벨업 계산기용으로 src/data/leveling.json(코덱스 추출, 17MB)에서 필요한 값만 뽑아 src/data/leveling-calc.json 생성
// 실행: node scripts/slim-leveling.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('src/data/leveling.json', 'utf8'))
const num = s => (s == null || s === '미확인' ? null : Number(s))
const burn = new Map(j.burningField.stages.map(b => [`${b.ChapterIndex}-${b.DungeonIndex}`, b.ExpRatio / j.burningField.expRatioDivisor]))
const stages = {}
for (const s of j.campaign.stages) {
  const exp = num(s.normalMonsterExpRaw)
  if (s.isTrial || !exp) continue
  const k = `${s.chapter}-${s.stage}`
  stages[k] = [exp, Math.round(s.idealSpawnThroughputPerMinute ?? 0), burn.get(k) ?? null]
}
const out = {
  version: j.version,
  // levels[L] = L → L+1 필요 경험치 (double로 충분: 클라이언트도 double)
  levels: [0, ...j.levels.rows.map(r => num(r.nextLevelExpRaw))],
  maxLevel: j.levels.maxLevel,
  stages, // '챕터-스테이지' → [일반 몬스터 1마리 경험치, 공급량 추정(마리/분), 버닝 배율]
  dungeon: j.experienceDungeon.stages.map(s => num(s.sweepExpItems[0]?.AmountHolder) ?? 0), // 단계 1~ 소탕 1회
  offline: { perMin: j.offline.baseKillsPerMinute, maxH: j.offline.table.RewardableOfflineRewardMaxSeconds / 3600, specialAddH: 12, minMin: j.offline.table.RewardableOfflineRewardMinSeconds / 60 },
  burningPerBooster: j.burningField.idealTenMinuteCount.value,
}
writeFileSync('src/data/leveling-calc.json', JSON.stringify(out))
console.log('stages', Object.keys(stages).length, 'bytes', JSON.stringify(out).length)
