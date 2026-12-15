import { expect, test } from 'vitest'
import { GUILD, guildBossRun, guildScore } from './guild'
import { DEFAULT_STATS } from '../sim/damage'
import type { SimResult } from '../sim/sim'

test('토벌전 점수: 코덱스 검증값 (docs/guild-content.md)', () => {
  expect(guildScore(1e6)).toBeCloseTo(284803.586844, 4)
  expect(guildScore(1e7)).toBeCloseTo(1710140.211925, 4)
  expect(guildScore(1e9)).toBeCloseTo(37348160.302526, 3)
})

test('토벌전: 위상마다 처치·무적을 따로 판정 (합친 로그면 한 위상의 처치 무적이 다른 위상 타격까지 지움, Codex 점검 ②)', () => {
  const H = GUILD.boss.tiers[0][0], y = 1000
  const a: [number, number, number][] = [[1000, H, 0], [2000, y, 0]], b: [number, number, number][] = [[2000, y, 0]] // a: 1초 처치 → 2초 타격은 무적에 빠짐
  const merged = [...a, ...b].map(([t, d, c]) => [t, d / 2, c] as [number, number, number]).sort((p, q) => p[0] - q[0])
  const r = guildBossRun({ hitLog: merged, phaseLogs: [a, b] } as unknown as SimResult, DEFAULT_STATS)
  expect(r.dealt).toBeCloseTo((H + y) / 2)
})
