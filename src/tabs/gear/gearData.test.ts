import { expect, test } from 'vitest'
import { itemAt } from './gearData'

test('등급만 고르면 그 등급에 있는 가장 가까운 티어 (포켓 레전드리는 3티어뿐)', () => {
  expect(itemAt('Pocket', 'Grade5', 1)?.tier).toBe(3)
  expect(itemAt('EarAccessory', 'Grade5', 1)?.tier).toBe(2)
  expect(itemAt('Pocket', 'Grade5_1', 2)?.tier).toBe(2)
  expect(itemAt('Pocket', 'Grade1', 1)).toBeUndefined()
})
