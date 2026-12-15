import { expect, test } from 'vitest'
import { withHunt } from './gearData'

test('사냥 비중: 일몬뎀은 보뎀 가치를 비중만큼, 보뎀은 그만큼 깎임', () => {
  const m = withHunt(new Map([['AttackPowerToBoss', 2], ['CriticalPower', 3]]), 0.25)
  expect(m.get('AttackPowerExcludeBoss')).toBe(0.5)
  expect(m.get('AttackPowerToBoss')).toBe(1.5)
  expect(m.get('CriticalPower')).toBe(3)
})
