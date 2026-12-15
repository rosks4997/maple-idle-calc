import { describe, expect, it, test } from 'vitest'
import { DEFAULT_STATS, applyOption, avoidChance, expectedHit, marginalGain, stackDiminishing, tableAvoidCurve } from './damage'

const boss = { defense: 4000, evasion: 0, isBoss: true }
const skill = { isSkill: true }

describe('damage', () => {
  it('방어력 4000이면 방어 보정 50% (능력치 사전 예시)', () => {
    const s = { ...DEFAULT_STATS, attack: 1000, critDamage: 0, minDamageRatio: 100 }
    expect(expectedHit(s, boss, skill)).toBeCloseTo(500)
  })

  it('최종 데미지·데미지는 곱으로, 크리 기댓값 반영', () => {
    const s = { ...DEFAULT_STATS, attack: 1000, minDamageRatio: 100, damage: 50, finalDamage: 20, critChance: 50, critDamage: 40 }
    const t = { defense: 0, evasion: 0, isBoss: true }
    expect(expectedHit(s, t, skill)).toBeCloseTo(1000 * 1.5 * 1.2 * 1.2)
  })

  it('체감 누적: 30% + 40% (상한 100) → 58%', () => {
    expect(stackDiminishing(30, 40, 100)).toBeCloseTo(58)
  })

  it('명중 ≥ 회피면 회피 0, 차이 100 이상은 70%', () => {
    expect(avoidChance(600, 593)).toBe(0)
    expect(avoidChance(400, 593)).toBeCloseTo(0.7)
    expect(avoidChance(583, 593, tableAvoidCurve([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]))).toBeCloseTo(0.1)
  })

  it('데미지 10% → 20%가 데미지 0 → 10%보다 효율 낮음', () => {
    const s = { ...DEFAULT_STATS, attack: 1000 }
    const low = marginalGain(s, 'damage', 10, boss, skill)
    const high = marginalGain({ ...s, damage: 100 }, 'damage', 10, boss, skill)
    expect(low).toBeCloseTo(10)
    expect(high).toBeCloseTo(5)
  })
})

describe('실제 스펙 (2026-12-13 스크린샷)', () => {
  const me = {
    ...DEFAULT_STATS, attack: 267_840_000, attackFlat: 638_828, attackPct: 26_828.6, mainStat: 100_029, mainStatPct: 161.7,
    subStat: 100, damage: 829.8, damageAmp: 56.8, bossDamage: 285.4, normalDamage: 86.9, skillDamage: 111.2,
    baseAttackDamage: 42.9, statusDamage: 21.8, critChance: 179.2, critDamage: 284.9, minDamageRatio: 154.8,
    maxDamageRatio: 249, finalDamage: 47.6, piercePower: 19, attackSpeed: 92, accuracy: 370,
  }
  const t = { defense: 4300, evasion: 0, isBoss: true }
  const base = { isSkill: false }

  it('최종 데미지 +10%는 그대로 10% (독립 곱), 보스뎀 +10%는 10/385.4', () => {
    expect(marginalGain(me, 'finalDamage', 10, t, base)).toBeCloseTo(10, 6)
    expect(marginalGain(me, 'bossDamage', 10, t, base)).toBeCloseTo(1000 / 385.4, 3)
  })

  it('크확 100% 초과분은 효율 0', () => {
    expect(marginalGain(me, 'critChance', 5, t, base)).toBe(0)
  })

  it('STR +1000: STR% 받아 +2617 → 공격력 고정 비율 + 스탯 비례 데미지', () => {
    const str = 1000 * 2.617
    const expected = ((1 + str / 638_828) * (1 + (100_029 + str) / 10000 + 100 / 40000) / (1 + 100_029 / 10000 + 100 / 40000) - 1) * 100
    expect(marginalGain(me, 'mainStat', 1000, t, base)).toBeCloseTo(expected, 3)
  })
})

test('최종 데미지는 효과마다 곱함', () => {
  const s = { ...DEFAULT_STATS, finalDamage: 48.9 }
  expect(applyOption(s, 'finalDamage', 29).finalDamage).toBeCloseTo((1.489 * 1.29 - 1) * 100)
})
test('최종 데미지 빼기는 나누기', () => {
  const s = { ...DEFAULT_STATS, finalDamage: 48.9 }
  expect(applyOption(applyOption(s, 'finalDamage', 29), 'finalDamage', -29).finalDamage).toBeCloseTo(48.9)
})
test('고정 공격력 빼고 더하기: 상세 고정값도 같이 바뀜 (A01)', () => {
  const s = { ...DEFAULT_STATS, attack: 10000, attackFlat: 10000 }
  expect(applyOption(applyOption(s, 'attackFlatLine', -1000), 'attackFlatLine', 2000).attack).toBeCloseTo(11000)
})
