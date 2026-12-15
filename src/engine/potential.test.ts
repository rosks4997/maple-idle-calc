import { expect, test } from 'vitest'
import { cubeOutlook, sumDist } from './potential'

test('세 줄 합 분포와 큐브 전망', () => {
  const line = [{ w: 1, p: 0.5 }, { w: 0, p: 0.5 }]
  const d = sumDist([line, line, line])
  expect(d.reduce((t, x) => t + x.p, 0)).toBeCloseTo(1)
  expect(d.find(x => x.w === 3)?.p).toBeCloseTo(0.125)
  const o = cubeOutlook(d, 2, 0.1)
  expect(o.pBetter).toBeCloseTo(0.125)
  expect(o.keepGain).toBeCloseTo(0.125) // 3이 나올 때만 +1
  expect(o.t).toBe(3)
  expect(o.tries).toBeCloseTo(8)
  expect(o.gain).toBeCloseTo(1)
})

test('모든 스킬 레벨: Lv150 바이퍼 +8', async () => {
  const { allSkillEffect, jobLevel } = await import('./skillLevel')
  expect(jobLevel(150, 4)).toBe(120)
  expect(jobLevel(112, 4)).toBe(36) // 레벨업마다 3포인트, 100에 4차 → 12레벨 × 3 (인게임 확인)
  expect(jobLevel(50, 3)).toBe(0)
  const e = allSkillEffect(150, 8)
  expect(e.coef).toBeGreaterThan(1)
  expect(e.deltas.attackPctLine).toBeGreaterThan(0) // 멘탈 클리어리티 공격력%
  expect(allSkillEffect(150, 0).coef).toBe(1)
})

test('주문서: 스탯별 수치는 따로 뽑힘', async () => {
  const { scrollOutcomes } = await import('./scrollOptimizer')
  const s = { effects: { Attack: [{ raw: 1, p: 0.5 }, { raw: 2, p: 0.5 }], AttackPower2: [{ raw: 10, p: 0.5 }, { raw: 20, p: 0.5 }] } }
  const o = scrollOutcomes(s as never, (_k, v) => v) // 가치 = 수치 그대로 (증폭은 /10)
  expect(o.map(x => [x.value, x.p])).toEqual([[2, 0.25], [3, 0.5], [4, 0.25]]) // 1+1, (2+1|1+2), 2+2
})

test('스탯 변경 반영: 어빌 보스뎀 +5, 잠재 STR% −3', async () => {
  const { applyDiff } = await import('../tabs/StatSync')
  const { DEFAULT_STATS } = await import('./damage')
  const s = { ...DEFAULT_STATS, attack: 1000, mainStat: 1300, mainStatPct: 30, bossDamage: 100 }
  const n = applyDiff(s, [['어빌|AttackPowerToBoss', 5], ['잠재|StrR', -3], ['잠재|MaxHpR', 10]], 100)
  expect(n.bossDamage).toBe(105)
  expect(n.mainStatPct).toBe(27)
  expect(n.mainStat).toBe(1270) // 1300 / 1.3 × 0.97
  const m = applyDiff({ ...s, mp: { max: 100, regen: 5 }, skillBonus: [1, 2] } as never, [['어빌|AttackPowerToBoss', 5]], 100) as unknown as Record<string, unknown>
  expect(m.mp).toEqual({ max: 100, regen: 5 }) // 숫자 아닌 값은 그대로
  expect(m.skillBonus).toEqual([1, 2])
})

test('세팅 합계: 동료 장착·보유, 유물 보유 문구', async () => {
  const { collect } = await import('../tabs/StatSync')
  const { emptyStore } = await import('../store')
  const d = emptyStore()
  d.inventory.companions = { 'hero:normal': 1 }
  ;(d.presets.companion[0].data as { main: string | null }).main = 'hero:normal'
  d.inventory.relics = { '머미독의 붕대': { awakening: 0, potentials: [] } }
  const c = collect(d, d.presets.stats[0].id)
  expect(c['동료 장착|Attack']).toBe(60)
  expect(c['동료 보유|Attack']).toBeGreaterThan(0)
  expect(c['유물 보유|방어력']).toBe(10)
})

test('옵션 빼기: 최종 데미지는 나누기, 공속·방관은 상한 누적의 역연산 (장비 교체 B19)', async () => {
  const { applyOption, DEFAULT_STATS } = await import('./damage')
  const s = { ...DEFAULT_STATS, finalDamage: 10, attackSpeed: 50, piercePower: 30 }
  const fd = applyOption(applyOption(s, 'finalDamage', -10), 'finalDamage', 20)
  expect((1 + fd.finalDamage / 100) / 1.1).toBeCloseTo(1.2 / 1.1, 9)
  for (const k of ['attackSpeed', 'piercePower'] as const) expect(applyOption(applyOption(s, k, 20), k, -20)[k]).toBeCloseTo(s[k], 9)
})
