import type { OptionKey } from './damage'

/**
 * 게임 스탯 코드 + 화면 수치 → 계산기 옵션. 장비·잠재·어빌리티·유물·동료 버프·스킬 패시브 공통 (스탯 매핑은 이 표 하나).
 * 딜과 무관하거나 모르는 스탯은 null. ModStatR Attack(공격력 %)은 'AttackR'로 넘길 것
 */
// ponytail: 직업 주·부스탯 코드는 모듈 전역 (화면에 직업 하나뿐). App·bossWorth가 setJobStats로 맞춤
let MAIN = 'Str', SUB = 'Dex'
export const setJobStats = (main: string, sub: string) => { MAIN = main; SUB = sub }
export function optionOf(stat: string, v: number, level: number, subStat: number): [OptionKey, number] | null {
  if (stat === MAIN) return ['mainStat', v]
  if (stat === `${MAIN}R`) return ['mainStatPctLine', v]
  if (stat === SUB) return ['subStat', v]
  if (stat === `${SUB}R`) return ['subStat', subStat * v / 100] // ponytail: 부스탯 상세(고정·%) 없어 최종값 비례 근사
  switch (stat) {
    case 'Attack': return ['attackFlatLine', v]
    case 'MainStat': return ['mainStat', v]
    case 'MainStatR': return ['mainStatPctLine', v]
    case 'MainStatPerLevel1': return ['mainStat', v * level]
    case 'MainStatRPerLevel4': return ['mainStatPctLine', v * Math.floor(level / 4)]
    case 'AttackPower': return ['damage', v]
    case 'AttackPowerToBoss': return ['bossDamage', v]
    case 'AttackPowerExcludeBoss': return ['normalDamage', v]
    case 'CriticalChance': return ['critChance', v]
    case 'CriticalPower': return ['critDamage', v]
    case 'MinDamageRatio': return ['minDamageRatio', v]
    case 'MaxDamageRatio': return ['maxDamageRatio', v]
    case 'FinalDamage': return ['finalDamage', v]
    case 'PiercePower': return ['piercePower', v]
    case 'BaseAttackPower': return ['baseAttackDamage', v]
    case 'SkillPower': return ['skillDamage', v]
    case 'AttackSpeed': return ['attackSpeed', v]
    case 'HitChance': return ['accuracy', v]
    case 'AttackR': return ['attackPctLine', v]
    case 'StatusDamage': return ['statusDamage', v]
    case 'CoolTimeReduce': return ['coolSec', v]
    case 'CoolTimeReduceRatio': return ['coolPct', v]
    default: return null
  }
}

/** 보스 딜에 드는 스탯 코드인지 (화면 정렬용): 피해 공식 옵션 + 스킬 레벨(시뮬 계수). 일반 몬스터 데미지는 보스엔 무관 */
export const dealStat = (stat: string) => /SkillLevel$/.test(stat) || (stat !== 'AttackPowerExcludeBoss' && optionOf(stat, 1, 1, 1) != null)

/** 동료·유물 자료는 한글 스탯 이름 → 게임 코드 (없는 건 이름 그대로 = 계산 무관) */
const KO: Record<string, string> = {
  '데미지': 'AttackPower', '보스 몬스터 데미지': 'AttackPowerToBoss', '일반 몬스터 데미지': 'AttackPowerExcludeBoss',
  '크리티컬 확률': 'CriticalChance', '크리티컬 데미지': 'CriticalPower', '최소 데미지 배율': 'MinDamageRatio', '최대 데미지 배율': 'MaxDamageRatio',
  '최종 데미지': 'FinalDamage', '방어 관통력': 'PiercePower', '기본 공격 데미지': 'BaseAttackPower', '스킬 데미지': 'SkillPower',
  '공격 속도': 'AttackSpeed', '명중': 'HitChance', '상태이상 데미지': 'StatusDamage',
}
export const code = (name: string, unit: string) =>
  name === '공격력' ? (unit === '%' ? 'AttackR' : 'Attack') : name === '주 스탯' ? (unit === '%' ? 'MainStatR' : 'MainStat') : KO[name] ?? name
