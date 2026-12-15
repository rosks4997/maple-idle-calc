import { expect, test } from 'vitest'
import { DEFAULT_STATS } from '../sim/damage'
import { combatPower } from './combatPower'

test('전투력: 기본값이면 공격력×4 + HP×0.1…, 실투력은 HP·방어력 뺌', () => {
  const s = { ...DEFAULT_STATS, attack: 1000 }
  expect(combatPower(s, {}, [], 0)).toBeCloseTo(4000, 6)
  // HP 10000: (4000 + 1000) × (1 + 9000/1e6)
  expect(combatPower(s, { maxHp: 10000 }, [], 0)).toBeCloseTo(5000 * 1.009, 6)
  expect(combatPower(s, { maxHp: 10000 }, [], 0, false)).toBeCloseTo(4000, 6)
  // 데미지 10% → ×(1 + 100×700/1e6), 메인 마스터리 12레벨 하나 → ×1.08
  expect(combatPower({ ...s, damage: 10 }, {}, [], 12)).toBeCloseTo(4000 * 1.07 * 1.08, 6)
})
