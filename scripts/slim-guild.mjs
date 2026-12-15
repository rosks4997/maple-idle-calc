// 길드 토벌전·현상수배 시뮬용으로 src/data/guild-content.json(코덱스 정리)에서 필요한 값만 뽑아 src/data/guild-calc.json 생성
// 실행: node scripts/slim-guild.mjs
import { readFileSync, writeFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('src/data/guild-content.json', 'utf8'))
const B = j.GuildBoss, W = j.InfernoWolf
// 콘텐츠 전용 길드 스킬: [키, 이름, 콘텐츠, 스탯, 레벨별 raw]
const rows = (t, id) => j.guildSkills[t].filter(r => r.id === id).sort((a, b) => a.level - b.level)
const skill = (t, id, name, content) => { const r = rows(t, id); return [`${t}:${id}`, name, content, r[0].stat, r.map(x => x.raw)] }
const out = {
  version: j.version,
  boss: {
    timeMs: B.timeLimitMs, firstReadyMs: B.supporterFirstReadyMs,
    tiers: B.tierStats.map(t => [t.hp, t.defense, t.evasion]),
    steps: B.scoreSteps.map(s => [s.root, s.ratio, s.limit]),
    death: { bonusMs: B.events.onDeath.timeBonusMs, bonusDeaths: B.events.onDeath.timeBonusWhileStacksBelow, tierDeaths: B.events.onDeath.tierChangeWhileStacksBelow, immuneMs: B.events.onDeath.immuneUnlessBossDownMs },
    defUp: { raw: B.events.defenseUp.defenseRatioRaw, max: B.events.defenseUp.maxStacks },
    down: { everyMs: B.events.projectileTimerMs, ms: B.events.bossDown.durationMs, extraMs: B.events.bossDown.extraMsByMasteryLevel, defencePower: B.events.bossDown.defencePowerRaw },
  },
  wolf: {
    timeMs: W.timeLimitMs, firstReadyMs: W.supporterFirstReadyMs, gapMs: W.subSupporterSpawnCoolTimeMs,
    levels: W.levels.map(l => [l.hp, l.defense, l.evasion, l.defenseBelowHalf]),
    weakness: W.events.supporterWeakness.raw, phaseWeakness: W.events.phase.supporterWeaknessDelta,
    orbMs: W.orbScheduleMs, downMs: W.events.orb.bossDownMs, orbDefencePower: W.events.orb.defencePowerRawByWave, orbCompDamage: W.events.orb.supporterDamageRaw,
  },
  skills: [
    skill('mastery', 61, '토벌전 데미지', 'boss'),
    skill('member', 1001, '현상수배 데미지', 'wolf'), skill('mastery', 51, '현상수배 데미지 (마스터리)', 'wolf'),
    skill('member', 1002, '현상수배 최대 배율', 'wolf'), skill('member', 1003, '현상수배 최소 배율', 'wolf'),
    skill('mastery', 1004, '현상수배 방어 관통', 'wolf'), skill('mastery', 2001, '현상수배 최종 데미지 (실적)', 'wolf'),
  ],
}
writeFileSync('src/data/guild-calc.json', JSON.stringify(out))
console.log('bytes', JSON.stringify(out).length, out.skills.map(s => [s[0], s[3], s[4].length]))
