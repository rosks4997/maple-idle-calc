import { expect, test } from 'vitest'
import { gainText } from './ComboCard'
import { DEFAULT_STATS } from '../../engine/sim/damage'

test('조합 카드: 현상수배는 딜 총합이 아니라 깎은 HP로 (총합이 줄어도 삭감이 늘면 늘었다고, Codex 2차 ③)', () => {
  const w = { guild: 'wolf', guildLevel: 1, stats: DEFAULT_STATS, sim: { total: 100, hitLog: [[1000, 1e9, 0]] } } as never
  const t = gainText({ total: 90, score: 0.4, kill: null, done: 0.4 }, w)
  expect(t).not.toMatch(/딜/)
  expect(t).toMatch(/→ 40\.00% 깎음/)
})

test('판정 괄호(보스 탭·홈 공용): 깎은 비율 → 남은 HP, 클리어 점수 → 초, 섞이면 운 따라 실패', async () => {
  const { luckText } = await import('./SimCharts')
  expect(luckText([0.85, 0.9])).toBe(' (10.0%~15.0%)')
  expect(luckText([1.5, 1.75])).toBe(' (250~500초)')
  expect(luckText([0.95, 1.94])).toBe(' (운 따라 실패 · HP 5.0% 남음 ~ 60초 클리어)')
  expect(luckText([0.978, 1.9399])).toBe(' (운 따라 실패 · HP 2.2% 남음 ~ 61초 클리어)')
})
