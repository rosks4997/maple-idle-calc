// 저장된 줄의 등급 (없으면 수치로 추정): 어빌리티 줄, 유물 잠재 줄. 입력 화면(Ability·Relics)과 내 세팅(MySetup)이 같이 씀
import heroAbility from '../data/hero-ability.json'
import potential from '../data/relic-potential.json'
import type { AbilityLine, PotentialLine } from './store'

const H = heroAbility as unknown as {
  statMetadata: Record<string, { name: string; divisor: number; suffix: string }>
  gradeNames: Record<string, string>
  optionsByGrade: Record<string, { stat: string; valuesRaw: number[] }[]>
}
/** 어빌리티 스탯 코드 → 이름·단위 */
export const AB_META = H.statMetadata
export const AB_GRADES = Object.keys(H.gradeNames) // Grade1~6
export const abGradeName = (g: string) => H.gradeNames[g]
const disp = (key: string, raw: number) => raw / (H.statMetadata[key]?.divisor ?? 1)
/** 등급에서 나오는 옵션별 수치 (오름차순) */
export const abGradeOpts = (g: string) => (H.optionsByGrade[g] ?? []).map(o => ({ key: o.stat, values: o.valuesRaw.map(r => disp(o.stat, r)) }))
/** 예전 기록(등급 없음)은 수치로 등급 추정 (Grade1~6, 모르면 '') */
export const abilityGrade = (l: AbilityLine) => l.grade ?? AB_GRADES.find(g => abGradeOpts(g).some(o => o.key === l.key && o.values.includes(l.value))) ?? ''

// 유물 잠재 수치 6단계 = 레어·에픽·유니크·레전드리·미스틱(2단계). 클라이언트 ArtifactHiddenForceOptionTable Grade2~6 기준
export const RELIC_POT_GRADES = ['레어', '에픽', '유니크', '레전드리', '미스틱', '미스틱']
/** 슬롯별 옵션 → { unit, 오름차순 수치 } */
export const relicPotSlots = potential.slots.map(opts => {
  const m = new Map<string, { unit: string; values: number[] }>()
  for (const o of opts) {
    const e = m.get(o.stat) ?? m.set(o.stat, { unit: o.unit, values: [] }).get(o.stat)!
    e.values.push(o.value)
  }
  for (const e of m.values()) e.values.sort((a, b) => a - b)
  return m
})
/** 유물 잠재 줄 등급 (한글 등급명, 모르면 undefined) */
export const relicPotGrade = (slot: number, l: PotentialLine) => RELIC_POT_GRADES[relicPotSlots[slot]?.get(l.stat)?.values.indexOf(l.value) ?? -1]
