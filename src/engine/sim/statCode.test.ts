import { expect, test } from 'vitest'
import { dealStat, setJobStats } from './statCode'

test('잠재 합 정렬: 보스 딜에 드는 스탯만 앞으로 (스킬 레벨 포함, 일반 몹 뎀·HP·다른 직업 스탯 제외)', () => {
  setJobStats('Str', 'Dex')
  expect(['FinalDamage', 'StrR', 'Dex', 'AllSkillLevel', 'MainStatPerLevel1'].every(dealStat)).toBe(true)
  expect(['AttackPowerExcludeBoss', 'MaxHpR', 'DefenceR', 'Int', 'LukR'].some(dealStat)).toBe(false)
})
