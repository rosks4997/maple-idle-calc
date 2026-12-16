import { describe, expect, it } from 'vitest'
import { DEFAULT_STATS } from '../../engine/sim/damage'
import { applyPools } from './StatSync'

describe('세팅 변경 반영: 최대 HP·MP', () => {
  it('MP% 잠재가 늘면 배율만 바꾸고, 고정 MP는 배율 전에 더함 · 안 적은 HP는 그대로', () => {
    const s = { ...DEFAULT_STATS, power: { maxMp: 1100 } }
    // 기록된 MP% 10 → 20, 고정 +100: 1100/1.1 = 1000 → (1000+100)×1.2 = 1320
    const out = applyPools(s, { '잠재|MaxMpR': 10 }, { '잠재|MaxMpR': 20, '장비|MaxMp': 100, '잠재|MaxHpR': 5 })
    expect(out.power?.maxMp).toBe(1320)
    expect(out.power?.maxHp).toBeUndefined()
    // 정보창은 절사: 1000 × 1.1055 = 1105.5 → 1105 (반올림이면 1106)
    expect(applyPools({ ...DEFAULT_STATS, power: { maxMp: 1000 } }, {}, { '잠재|MaxMpR': 10.55 }).power?.maxMp).toBe(1105)
  })
})
