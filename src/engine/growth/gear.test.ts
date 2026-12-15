import { describe, expect, it } from 'vitest'
import formula from '../../data/gear-formula.json'
import { optionRaw, optionValues } from './gear'

describe('장비 옵션 공식', () => {
  it('Codex 검산 예시 (클라이언트 계산값) 전부 일치', () => {
    for (const e of formula.examples)
      expect(optionRaw(e.optionId, e.gearLevel, e.optionStep, e.star, e.slot === 'main' ? 'main' : 'sub', e.inscriptionRaw), JSON.stringify(e)).toBe(e.totalRaw)
  })
  it('실제 화면: 보스 프리셋 블랙 폴락스 햇 Lv.104 ★17 최대 HP 99,830 = 10단계', () => {
    const { values } = optionValues(50402, 104, 17, 'main')
    expect(values.indexOf(99830) + 1).toBe(10)
  })
})
