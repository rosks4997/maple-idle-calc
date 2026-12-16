// 장비 주·부 옵션 한 줄 수치. 공식: docs/gear-data.md '장비 한 줄의 실제 계산 순서' (클라이언트 확인)
import gear from '../../data/gear-options.json'
import sf from '../../data/starforce.json'

interface Option { stat: string; minRaw: number; maxRaw: number; steps: number; factor: number }
const options = gear.options as Record<string, Option>
const factors = gear.factors as (number[] | null)[]
/** 레벨 계수표에 있는 장비 레벨인지 */
export const knownLevel = (level: number) => !!factors[level]
const divisor = (stat: string) => (gear.stats as Record<string, { divisor: number }>)[stat]?.divisor ?? 1

/** 원본 정수 수치. step: 1~steps (고정 옵션은 0) */
export function optionRaw(optionId: number, level: number, step: number, star: number, slot: 'main' | 'sub', inscriptionRaw = 0): number {
  const o = options[optionId]
  const F = factors[level]?.[o.factor] ?? 1000
  const base = Math.trunc(o.minRaw * F / 1000) + Math.trunc((o.maxRaw - o.minRaw) * Math.max(0, step) / Math.max(1, o.steps))
  const bonus = sf.bonuses[star] ?? sf.bonuses[0]
  const mult = 10 * (slot === 'main' ? bonus.mainPct : bonus.subPct)
  return base + Math.trunc(base * mult / 1000) + inscriptionRaw
}

/**
 * 스타포스를 바꾸면 화면 값(성 보너스 포함)도 바뀜 → 이전 성에서 몇 단계였는지 찾아 새 성의 같은 단계 값으로.
 * extra = 마법 부여처럼 성과 무관하게 더해진 값. 단계를 못 찾으면(잘못 넣은 값) 그대로 둠
 */
export function restarValue(optionId: number, level: number, from: number, to: number, slot: 'main' | 'sub', value: number, extra = 0): number {
  const k = optionValues(optionId, level, from, slot).values.findIndex(v => Math.abs(v - (value - extra)) < 1e-6)
  return k < 0 ? value : optionValues(optionId, level, to, slot).values[k] + extra
}

/** 이 레벨·성에서 나올 수 있는 표시값 (단계 1~N 순서). 화면 값이 몇 단계인지 맞춰 보는 용도 */
export function optionValues(optionId: number, level: number, star: number, slot: 'main' | 'sub'): { stat: string; values: number[] } {
  const o = options[optionId]
  const steps = o.steps ? Array.from({ length: o.steps }, (_, i) => i + 1) : [0]
  return { stat: o.stat, values: steps.map(k => optionRaw(optionId, level, k, star, slot) / divisor(o.stat)) }
}
