import { expect, test } from 'vitest'
import { DEFAULT_STATS } from './damage'
import { simulate } from './viperSim'
import companions from '../data/companions.json'

test('현상수배: 메인 → 서브 1 → 서브 2를 35초 간격 + 늦게 부르기만큼 (Codex 1.19.0 대조)', () => {
  const ids = (companions as unknown as { id: string }[]).slice(0, 3).map(c => c.id)
  const run = (delay: number[]) => simulate({ job: 'viper', stats: { ...DEFAULT_STATS, attack: 1e6 }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(), slots: [], ccImmune: true, durationMs: 120000,
    companion: { id: ids[0], level: 100, at: 10000, gapMs: 35000, next: ids.slice(1).map((id, i) => ({ id, level: 100, delay: delay[i] })) } })
  const at = (r: ReturnType<typeof run>) => r.events.filter(e => e[1] === -1).map(e => e[0])
  expect(at(run([0, 0]))).toEqual([10000, 45000, 80000]) // 111초 등 메인 재소환 없음
  expect(at(run([4000, 0]))).toEqual([10000, 49000, 84000]) // 서브 1을 늦추면 서브 2도 밀림
})
