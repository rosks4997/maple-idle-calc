import { expect, test } from 'vitest'
import { guildScore } from './guild'

test('토벌전 점수: 코덱스 검증값 (docs/guild-content.md)', () => {
  expect(guildScore(1e6)).toBeCloseTo(284803.586844, 4)
  expect(guildScore(1e7)).toBeCloseTo(1710140.211925, 4)
  expect(guildScore(1e9)).toBeCloseTo(37348160.302526, 3)
})
