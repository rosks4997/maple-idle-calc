# 메이플 키우기 스탯 목록

PC 1.19.0 · 테이블 133 · [원본 키와 분류 JSON](../src/data/stat-catalog.json) · [장비 한 줄 계산식](gear-data.md)

클라이언트의 StatType은 0~122다. 미지정인 0을 제외한 **122개** 중 88개에 표시 설정이 있다. 이 중 61개에 로비 표시, 48개에 동료 스탯 플래그가 있다. 두 집합은 겹친다. 스탯 수치가 0이거나 조건이 맞지 않으면 실제 목록은 달라질 수 있다.

계산기에 쓰려면 JSON의 bySource로 후보를 조회하고 stats 또는 ratioVariants로 단위를 확인한다. 이름은 계산용 한글 표기이며 ID와 영문 키를 기준으로 연결한다. 표시 설정이 없는 항목은 내부 키만으로 작동 방식이나 단위를 추정하지 않았다.

## 장비와 성장 수단별 항목

장비와 잠재, 마법 부여에서 확인한 서로 다른 키는 42개다. 다음 표는 부위와 등급을 합친 목록이다. 실제 장비는 gear-options.json의 ID별 목록을 사용한다. 길드 스킬 두 항목은 StatData에 직접 명시된 효과만 포함한다.

| 출처 | 개수 | 스탯 |
|---|---:|---|
| 장비 주 옵션 | 7 | 최대 HP, 최대 MP, 공격력, 방어력, 주 스탯, 명중, 회피 |
| 무작위 부 옵션 | 20 | 최대 HP, 최대 MP 비율, 공격력, 방어력, 데미지, 크리티컬 확률, 크리티컬 데미지, 방어 관통력, 보스 몬스터 데미지, 일반 몬스터 데미지, 기본 공격 데미지, 스킬 데미지, 최소 데미지 배율, 최대 데미지 배율, 명중, 회피, 1차 스킬 레벨, 2차 스킬 레벨, 3차 스킬 레벨, 4차 스킬 레벨 |
| 고정 부 옵션 | 4 | 데미지, 주 스탯 비율, 최종 데미지, 모든 스킬 레벨 |
| 마법 부여 | 23 | 최대 HP, 최대 MP 비율, 공격력, 방어력, 데미지, 크리티컬 확률, 크리티컬 데미지, 방어 관통력, 보스 몬스터 데미지, 일반 몬스터 데미지, 기본 공격 데미지, 스킬 데미지, 주 스탯 비율, 최소 데미지 배율, 최대 데미지 배율, 명중, 회피, 최종 데미지, 1차 스킬 레벨, 2차 스킬 레벨, 3차 스킬 레벨, 모든 스킬 레벨, 4차 스킬 레벨 |
| 잠재·에디셔널 | 28 | 최대 HP 비율, 최대 MP 비율, 방어력 비율, 데미지, 공격 속도, 크리티컬 확률, 크리티컬 데미지, 방어 관통력, 기본 공격 데미지, 스킬 데미지, STR, STR 비율, DEX, DEX 비율, INT, INT 비율, LUK, LUK 비율, 최소 데미지 배율, 최대 데미지 배율, 최종 데미지, 동료 소환 지속시간 증가, 버프 지속시간 증가, 기본 공격 대상 수 증가, 스킬 재사용 대기시간 감소, 모든 스킬 레벨, 1레벨당 주 스탯, 4레벨당 주 스탯 비율 |
| 주문서작 | 4 | 최대 HP, 공격력, 주 스탯, 데미지 증폭 |
| 스타포스 별도 효과 | 1 | 최종 데미지 |
| 용사의 힘 어빌리티 | 19 | 최대 HP, 최대 MP, 데미지, 공격 속도, 크리티컬 확률, 크리티컬 저항, 받는 피해 감소, 초당 MP 회복, 방어 관통력, 보스 몬스터 데미지, 일반 몬스터 데미지, 주 스탯, 경험치 획득량, 메소 획득량, 최소 데미지 배율, 최대 데미지 배율, 명중, 회피, 디버프 내성 |
| 유물 옵션 | 20 | 최대 HP, 공격력, 방어력, 방어력 비율, 데미지, 공격 속도, 크리티컬 확률, 크리티컬 데미지, 받는 피해 감소, 방어 관통력, 보스 몬스터 데미지, 일반 몬스터 데미지, 기본 공격 데미지, 스킬 데미지, 최소 데미지 배율, 최대 데미지 배율, 명중, 회피, 최종 데미지, 디버프 내성 |
| 유물 잠재 옵션 | 12 | 방어력 비율, 데미지, 크리티컬 확률, 받는 피해 감소, 방어 관통력, 보스 몬스터 데미지, 일반 몬스터 데미지, 주 스탯 비율, 상태이상 데미지, 최소 데미지 배율, 최대 데미지 배율, 명중 |
| 여정의 발자취 | 15 | 최대 HP, 최대 MP, 공격력, 방어력, 데미지, 크리티컬 데미지, 보스 몬스터 데미지, 일반 몬스터 데미지, 주 스탯, 경험치 획득량, 메소 획득량, 최소 데미지 배율, 최대 데미지 배율, 명중, 최종 데미지 |
| 발자취 추가 능력치 | 9 | 데미지, 크리티컬 데미지, 보스 몬스터 데미지, 일반 몬스터 데미지, 주 스탯 비율, 경험치 획득량, 최소 데미지 배율, 최대 데미지 배율, 최종 데미지 |
| 길드원 스킬 직접 효과 | 13 | 최대 HP 비율, 데미지, 이동 속도 비율, 크리티컬 데미지, 받는 피해 감소, 보스 몬스터 데미지, 일반 몬스터 데미지, 경험치 획득량, 최소 데미지 배율, 최대 데미지 배율, 최종 데미지, 빠른 전투 추가 처치 수, 주문서 성공 확률 증가 |
| 길드 마스터리 직접 효과 | 10 | 최대 HP 비율, 방어력 비율, 데미지, 보스 몬스터 데미지, 일반 몬스터 데미지, 메소 획득량, 최종 데미지, 버프 지속시간 증가, 스킬 재사용 대기시간 감소율, 데미지 증폭 |

## 비율형 키 9개

비율형은 기본 ID에 연결된 별도 값이다. 아래에서 이동 속도 비율은 길드원 스킬에서 확인했고 나머지 8개는 장비·잠재에 등장한다. 예를 들어 MaxMp는 고정 최대 MP, MaxMpR은 최대 MP 비율이다. 이름에 R이 들어간 MainStatRPerLevel4는 독립된 ID 115다.

| 키 | 한글명 | 기본 키 | 기본 ID |
|---|---|---|
| MaxHpR | 최대 HP 비율 | MaxHp | 5 |
| MaxMpR | 최대 MP 비율 | MaxMp | 6 |
| DefenceR | 방어력 비율 | Defence | 8 |
| RunSpeedMmsR | 이동 속도 비율 | RunSpeedMms | 12 |
| MainStatR | 주 스탯 비율 | MainStat | 56 |
| StrR | STR 비율 | Str | 60 |
| DexR | DEX 비율 | Dex | 61 |
| IntR | INT 비율 | Int | 62 |
| LukR | LUK 비율 | Luk | 63 |

## 표시 설정이 있는 스탯 88개

퍼센트는 raw ÷ 10, 초는 raw ÷ 1,000이다. %p는 퍼센트포인트를 뜻한다. 상한은 StatTypeTable의 MaxValue 값만 표시 단위로 환산했다. 빈칸은 해당 표에 상한이 지정되지 않은 경우다.

| ID | 키 | 한글명 | 표시 단위 | 상한 | 로비 | 동료 |
|---:|---|---|---|---:|:---:|:---:|
| 1 | Hp | 현재 HP | 수치 |  |  |  |
| 2 | HpRatio | 현재 HP 비율 | % |  |  |  |
| 3 | Mp | 현재 MP | 수치 |  |  |  |
| 4 | MpRatio | 현재 MP 비율 | % |  |  |  |
| 5 | MaxHp | 최대 HP | 수치 |  | ✓ | ✓ |
| 6 | MaxMp | 최대 MP | 수치 |  | ✓ | ✓ |
| 7 | Attack | 공격력 | 수치 |  | ✓ | ✓ |
| 8 | Defence | 방어력 | 수치 |  | ✓ | ✓ |
| 9 | AttackPower | 데미지 | % |  | ✓ | ✓ |
| 10 | DefencePower | 받는 피해 조정 | % |  |  |  |
| 11 | AttackSpeed | 공격 속도 | % | 150% | ✓ | ✓ |
| 12 | RunSpeedMms | 이동 속도 | mm/s |  |  | ✓ |
| 13 | CriticalChance | 크리티컬 확률 | % |  | ✓ | ✓ |
| 14 | CriticalPower | 크리티컬 데미지 | % |  | ✓ | ✓ |
| 15 | CriticalResist | 크리티컬 저항 | % |  | ✓ | ✓ |
| 16 | Toughness | 받는 피해 감소 | % | 95% | ✓ | ✓ |
| 24 | Weakness | 받는 피해 증가 | % |  |  |  |
| 32 | HpRegen | 초당 HP 회복 | 수치 |  |  | ✓ |
| 33 | HpRegenRatio | HP 회복 비율 | % |  |  | ✓ |
| 34 | MpRegen | 초당 MP 회복 | 수치 |  | ✓ | ✓ |
| 35 | MpRegenRatio | MP 회복 비율 | % |  |  | ✓ |
| 36 | HpRecoverPower | HP 회복 효과 | % |  |  | ✓ |
| 37 | MpRecoverPower | MP 회복 효과 | % |  |  | ✓ |
| 38 | HealPower | 치유량 | % |  |  | ✓ |
| 39 | DebuffAvoidChance | 디버프 회피 | 수치 |  | ✓ | ✓ |
| 40 | DebuffHitChance | 디버프 명중 | 수치 |  | ✓ | ✓ |
| 41 | BreakPower | 브레이크 위력 | % |  | ✓ | ✓ |
| 42 | PiercePower | 방어 관통력 | % | 99.9% | ✓ | ✓ |
| 43 | HpSteal | HP 흡수 | % |  |  |  |
| 44 | AttackPowerToBoss | 보스 몬스터 데미지 | % |  | ✓ | ✓ |
| 45 | AttackPowerExcludeBoss | 일반 몬스터 데미지 | % |  | ✓ | ✓ |
| 46 | BaseAttackPower | 기본 공격 데미지 | % |  | ✓ | ✓ |
| 47 | SkillPower | 스킬 데미지 | % |  | ✓ | ✓ |
| 48 | MpConsumeRatio | MP 소모 비율 | % |  |  | ✓ |
| 50 | BaseAttackToughness | 받는 기본 공격 피해 감소 | % |  |  | ✓ |
| 51 | BaseAttackWeakness | 받는 기본 공격 피해 증가 | % |  |  | ✓ |
| 52 | SkillToughness | 받는 스킬 피해 감소 | % |  |  | ✓ |
| 53 | SkillWeakness | 받는 스킬 피해 증가 | % |  |  | ✓ |
| 54 | CoolTimeSpeed | 재사용 대기시간 회복 속도 | % |  | ✓ | ✓ |
| 56 | MainStat | 주 스탯 | 수치 |  |  | ✓ |
| 57 | AttackPowerInCc | 상태이상 데미지 | % |  | ✓ | ✓ |
| 58 | BonusExpPercent | 경험치 획득량 | % |  | ✓ |  |
| 59 | BonusGoldPercent | 메소 획득량 | % |  | ✓ |  |
| 60 | Str | STR | 수치 |  | ✓ | ✓ |
| 61 | Dex | DEX | 수치 |  | ✓ | ✓ |
| 62 | Int | INT | 수치 |  | ✓ | ✓ |
| 63 | Luk | LUK | 수치 |  | ✓ | ✓ |
| 64 | MinDamageRatio | 최소 데미지 배율 | % |  | ✓ | ✓ |
| 65 | MaxDamageRatio | 최대 데미지 배율 | % |  | ✓ | ✓ |
| 66 | HitChance | 명중 | 수치 |  | ✓ | ✓ |
| 67 | AvoidChance | 회피 | 수치 |  | ✓ | ✓ |
| 68 | MainDamagePower | 스탯 비례 데미지 | % |  | ✓ | ✓ |
| 78 | WeaponEquipOptionRatio | 무기 장착 효과 배율 | % |  |  |  |
| 79 | WeaponCollectionOptionRatio | 무기 보유 효과 배율 | % |  |  |  |
| 80 | FinalDamage | 최종 데미지 | % |  | ✓ | ✓ |
| 81 | SupporterCoolTimeReduceRatio | 동료 소환 대기시간 감소 | % |  | ✓ |  |
| 82 | SupporterDurationRatio | 동료 소환 지속시간 증가 | % |  | ✓ |  |
| 83 | HpPotionCoolTimeReduceRatio | HP 물약 대기시간 감소 | % |  | ✓ |  |
| 84 | MpPotionCoolTimeReduceRatio | MP 물약 대기시간 감소 | % |  | ✓ |  |
| 85 | HpPotionPower | HP 물약 효과 | % |  | ✓ |  |
| 86 | MpPotionPower | MP 물약 효과 | % |  | ✓ |  |
| 87 | BuffDurationRatio | 버프 지속시간 증가 | % |  | ✓ |  |
| 88 | DebuffResist | 디버프 내성 | 수치 |  | ✓ | ✓ |
| 89 | DebuffResistIgnore | 디버프 내성 무시 | 수치 |  | ✓ | ✓ |
| 90 | BaseAttackMaxHitCount | 기본 공격 대상 수 증가 | 수치 |  | ✓ |  |
| 91 | CoolTimeReduce | 스킬 재사용 대기시간 감소 | 초 |  | ✓ |  |
| 92 | MainStatPerLevel5 | 5레벨당 주 스탯 | 수치 |  | ✓ |  |
| 93 | MainStatPerLevel10 | 10레벨당 주 스탯 | 수치 |  | ✓ |  |
| 94 | JobStep1SkillLevel | 1차 스킬 레벨 | 수치 |  | ✓ |  |
| 95 | JobStep2SkillLevel | 2차 스킬 레벨 | 수치 |  | ✓ |  |
| 96 | JobStep3SkillLevel | 3차 스킬 레벨 | 수치 |  | ✓ |  |
| 97 | AllSkillLevel | 모든 스킬 레벨 | 수치 |  | ✓ |  |
| 98 | BonusItemPercent | 아이템 획득량 | % |  | ✓ |  |
| 99 | JobStep4SkillLevel | 4차 스킬 레벨 | 수치 |  | ✓ |  |
| 100 | AddQuickBattleKillCount | 빠른 전투 추가 처치 수 | 수치 |  |  |  |
| 101 | AddScrollSuccessProb | 주문서 성공 확률 증가 | %p |  |  |  |
| 103 | CoolTimeReduceRatio | 스킬 재사용 대기시간 감소율 | % | 99.9% | ✓ |  |
| 104 | AttackPower2 | 데미지 증폭 | % |  | ✓ | ✓ |
| 109 | MainStatPerLevel1 | 1레벨당 주 스탯 | 수치 |  | ✓ |  |
| 110 | ShieldAmountRatio | 보호막량 배율 | % |  |  |  |
| 111 | FinalHpRecoverPower | 최종 HP 회복 효과 | % |  |  |  |
| 112 | MainStatRPerLevel1 | 1레벨당 주 스탯 비율 | % |  | ✓ |  |
| 113 | MainStatRPerLevel2 | 2레벨당 주 스탯 비율 | % |  | ✓ |  |
| 114 | MainStatRPerLevel3 | 3레벨당 주 스탯 비율 | % |  | ✓ |  |
| 115 | MainStatRPerLevel4 | 4레벨당 주 스탯 비율 | % |  | ✓ |  |
| 116 | MainStatRPerLevel5 | 5레벨당 주 스탯 비율 | % |  | ✓ |  |
| 117 | MainStatRPerLevel10 | 10레벨당 주 스탯 비율 | % |  | ✓ |  |
| 119 | SupporterDamage | 동료 데미지 | % |  |  | ✓ |

## 표시 설정이 없는 내부 스탯 34개

아래 한글명은 내부 키의 뜻을 옮긴 것이다. 장비나 유저가 직접 올릴 수 있는 옵션으로 자동 등록하지 않는다.

| ID | 키 | 참고용 한글명 |
|---:|---|---|
| 17 | PhysicalToughness | 받는 물리 피해 감소 |
| 18 | MagicalToughness | 받는 마법 피해 감소 |
| 19 | FireElementalToughness | 받는 불 속성 피해 감소 |
| 20 | WaterElementalToughness | 받는 물 속성 피해 감소 |
| 21 | WindElementalToughness | 받는 바람 속성 피해 감소 |
| 22 | LightElementalToughness | 받는 빛 속성 피해 감소 |
| 23 | DarkElementalToughness | 받는 어둠 속성 피해 감소 |
| 25 | PhysicalWeakness | 받는 물리 피해 증가 |
| 26 | MagicalWeakness | 받는 마법 피해 증가 |
| 27 | FireElementalWeakness | 받는 불 속성 피해 증가 |
| 28 | WaterElementalWeakness | 받는 물 속성 피해 증가 |
| 29 | WindElementalWeakness | 받는 바람 속성 피해 증가 |
| 30 | LightElementalWeakness | 받는 빛 속성 피해 증가 |
| 31 | DarkElementalWeakness | 받는 어둠 속성 피해 증가 |
| 49 | MpConsumeValue | MP 소모 고정값 |
| 55 | MinHpRatio | 최소 HP 비율 |
| 69 | GiveDamagePower1 | 주는 피해 계수 1 |
| 70 | GiveDamagePower2 | 주는 피해 계수 2 |
| 71 | GiveDamagePower3 | 주는 피해 계수 3 |
| 72 | GiveDamagePower4 | 주는 피해 계수 4 |
| 73 | GiveDamagePower5 | 주는 피해 계수 5 |
| 74 | GiveDamagePower6 | 주는 피해 계수 6 |
| 75 | GiveDamagePower7 | 주는 피해 계수 7 |
| 76 | GiveDamagePower8 | 주는 피해 계수 8 |
| 77 | GiveDamagePower9 | 주는 피해 계수 9 |
| 102 | BonusGoldAdd | 메소 추가 획득량 |
| 105 | FinalDamage2 | 최종 데미지 2 |
| 106 | FinalDamage3 | 최종 데미지 3 |
| 107 | FinalDamage4 | 최종 데미지 4 |
| 108 | FinalDamage5 | 최종 데미지 5 |
| 118 | SupporterWeakness | 동료 공격에 대한 취약도 |
| 120 | ExceptBurningFieldBonusExpPercent | 버닝 필드 제외 경험치 획득량 |
| 121 | FinalDamageExcludeBoss | 일반 몬스터 최종 데미지 |
| 122 | FinalDamageToBoss | 보스 몬스터 최종 데미지 |

## 바이퍼 기본 수치

HeroTable의 바이퍼는 11번이다. 주 스탯은 STR, 부 스탯은 DEX이며 환산 원본값은 1,000과 250이다. 아래 수치는 CreatureStatTable에서 확인한 캐릭터 기본값이다.

| 스탯 | raw | 표시 수치 |
|---|---:|---:|
| 최대 HP | 100 | 100 |
| 최대 MP | 500 | 500 |
| 공격력 | 10 | 10 |
| 방어력 | 10 | 10 |
| 이동 속도 | 2000 | 2000mm/s |
| 크리티컬 데미지 | 300 | 30% |
| 초당 MP 회복 | 5 | 5 |
| 최소 데미지 배율 | 650 | 65% |
| 최대 데미지 배율 | 1000 | 100% |
