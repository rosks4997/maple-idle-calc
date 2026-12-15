import { expect, test } from 'vitest'
import { planEnchant } from './Enchant'
import { G } from './gearData'

type Ins = Parameters<typeof planEnchant>[1][number][0]
const ins = (id: number) => (G.inscriptions as unknown as Ins[]).find(s => s.id === id)!

test('마법 부여 계획: 높은 가치 줄부터, 평균 이상이면 안 씀, 남는 건 보관', () => {
  const ok = () => true
  const lines = [
    { stat: 'AttackPowerToBoss', cur: 0, pu: 0.2, ok },   // 보스 데미지 1%당 0.2%
    { stat: 'AttackPowerToBoss', cur: 7.4, pu: 0.2, ok }, // 이미 미스틱 평균(6.7) 이상
  ]
  const { steps, keep } = planEnchant(lines, [[ins(20609), 1], [ins(10207), 3]]) // 미스틱 100% 1장, 레어 3장
  expect(steps[0]).toMatchObject({ line: 0 })
  expect(steps[0].ins.id).toBe(20609)
  expect(steps.every(s => s.line === 0)).toBe(true) // 평균 이상인 줄엔 안 씀
  expect(keep).toEqual([[ins(10207), 3]]) // 미스틱 뒤 레어는 이득 없음 → 보관
})
