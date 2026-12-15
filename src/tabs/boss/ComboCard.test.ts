import { expect, test } from 'vitest'
import { gainText } from './ComboCard'
import { DEFAULT_STATS } from '../../engine/sim/damage'

test('조합 카드: 현상수배는 딜 총합이 아니라 깎은 HP로 (총합이 줄어도 삭감이 늘면 늘었다고, Codex 2차 ③)', () => {
  const w = { guild: 'wolf', guildLevel: 1, stats: DEFAULT_STATS, sim: { total: 100, hitLog: [[1000, 1e9, 0]] } } as never
  const t = gainText({ total: 90, score: 0.4, kill: null, done: 0.4 }, w)
  expect(t).not.toMatch(/딜/)
  expect(t).toMatch(/→ 40\.00% 깎음/)
})
