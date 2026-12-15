# 메이플 키우기 바이퍼 · 설치본 수치 검증

[공속 입력과 옵션 필터가 있는 엑셀](client/viper.xlsx) · [캐릭터](client/character.json) · [스킬](client/skills.json) · [어빌리티](client/ability.json) · [유물](client/artifacts.json) · [잠재](client/gear.json)

2026-12-13에 확인한 Windows 클라이언트 **1.19.0**, 테이블 **133** 기준이다. `AssetPackages/table/tables_assets_all.bundle`에서 TextAsset 4,388개, 키·행 번호 쌍 519종과 표 본문 1,952개를 확인했다. `M1TC` 버전 2 본문은 8바이트 헤더 뒤에 암호화된 압축 데이터가 있다. 요청한 표를 로컬에서 읽고, 압축 해제한 JSON 행 수를 각 `.line` 인덱스와 비교했다. 아래 자료는 설치본 스냅샷이며 서버의 현재 적용값이나 계정 스탯은 포함하지 않는다.

## 1. 공격 타이밍과 직접 피해

`Hero.Viper.json`의 일곱 행동에는 **Hit/Attack 이벤트가 없다**. 이벤트 종류는 `PlayAnimation`과 `CreateEffect`다. 아래 '애니 끝'과 '효과 끝'은 각각의 `EndFrame`이다. 발동은 `SkillTable.TickTimeMs`이고, 피해 시점은 발동에 각 작업의 지연을 더해 추정했다. 모두 공속 0%, 이전 시전 이월 0, 지연 변경 효과 없음 기준이다.

| 스킬 · ID | LastFrame | 애니 끝 | 효과 끝 | 발동 ms (환산 F) | 예상 피해 ms | 1레벨 1타 × 타수 | 강화 상한 1타 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 훅 봄버 114010 | 30 | 27 | 30 | 500 (15) | 500 | 290% × 5 | 429.2% |
| 피스트 인레이지 114020 | 30 | 24 | 26 | 400 (12) | 400, 보스 600 | 900% × 3 + 보스 2회 | 1,440% |
| 전함 노틸러스 114030 | 27 | 27 | 48 | 700 (21) | 2,700 | 1,950% × 5 | 3,120% |
| 스크류 펀치 113020 | 30 | 23 | 26 | 200 (6) | 200 | 340% × 2 | 544% |
| 써머솔트 킥 111010 | 30 | 23 | 21 | 400 (12) | 400 | 26% × 2 | 32.2% |
| 쇼크 웨이브 112010 | 30 | 26 | 29, 29 | 600 (18) | 600 | 40% × 3 | 54.4% |
| 터닝 킥 113010 | 30 | 27 | 27, 5 | 500 (15) | 500 | 80% × 5 | 118.4% |

- 피스트 인레이지 2번 작업은 1번 작업의 대상을 이어받는다. `DelayMs = 200`이고 대상이 보스일 때만 두 타가 추가된다. 30fps 환산 18F다.
- 전함 노틸러스 1번 작업에는 `QueueDelayMs = [2000]`이 있다. 행동이 900ms에 끝나도 기본 피해는 약 2,700ms(81F)에 예약된다. 별도 스킬 114031의 피해 작업에는 `Disabled`가 있으므로 항상 더하면 안 된다.
- 위 타수는 한 피해 작업의 `Values[2]`다. 타격마다 균등한 간격을 임의로 배정하지 않는다. `MaxHitCount`는 해당 범위의 최대 대상 수다.
- `GetDamageR`의 1타 원값은 `Values[0]`이다. 위 일곱 스킬은 `ValueLevelFactors = [0, 열 번호]`이며 12열 또는 21열을 쓴다. 양수 정수 계수는 `floor(원값 × Factor[열 번호] / 1000)`으로 계산하고 10으로 나누면 %다. 각 차수의 강화 키 최댓값은 60·90·120·120이며 별도 추가 레벨은 제외했다.
- [스킬 JSON](client/skills.json)은 직업 스킬 31개, 마스터리 58개, 연결 스킬과 기본 공격 등을 포함한 SkillTable 100행, 투사체 114090, 레벨 배율 1~1,000을 담고 있다. 기존 비공식 자료에서 빠진 `HeroSkillTable.ExtraSkillIndex`의 113031도 포함했다. 장착·상태 조건과 패시브를 확인하고 사용한다.

## 2. 공속 적용

`StatTypeTable.AttackSpeed.MaxValue = 1500`이고 `BattleConstant.ChainedPercentageAccumRatio2 = 1500`이다. 행동 시간 단위는 `CreatureActionEvent.Fps = 30`이다. 전투력 표의 공격 속도 가중치는 재생 배속 계산에 쓰지 않는다.

클라이언트의 `UpdateUsingSkill → GetSkillSpeed → StatUtil.MultStat → UsingSkillInfo.UpdateTick` 경로에서 스킬 진행 시간에 적용되는 연산을 확인했다. 위 7개 스킬에는 `IgnoreSkillSpeed`가 없다. 공속이 일정할 때 아래 식으로 근사할 수 있다.

```text
배속 = (1000 + 유효 공속 원값) / 1000
틱마다 증가하는 행동 시간 = 실제 경과 ms × 배속
발동 시점 = TickTimeMs / 배속
행동 길이 = DurationTimeMs / 배속
피스트 보스 후속타 = 400 / 배속 + 200 ms
전함 노틸러스 피해 = 700 / 배속 + 2000 ms
```

공속 50%이면 배속 1.5, 훅 봄버 발동 약 333.3ms, 행동 길이 약 666.7ms다. 공속 150%이면 배속 2.5가 된다. `QueuedOperationQueue.UpdateTick`은 `SyncQueueDelayBySkillSpeed`가 있을 때 큐 지연에 배속을 반영한다. 전함의 해당 작업에는 이 플래그가 없다. 피스트 후속타의 `DelayMs`도 별도 예약 시간이다. 이 수식으로 쿨타임까지 나누지 않는다.

실제 시뮬레이터는 공속 버프가 바뀔 때마다 경과 시간을 누적하고 [전투 가이드 4.1](../official/01-전투시스템.md)에 따라 정상 종료한 같은 스킬의 초과 시간을 이월한다. 엑셀은 첫 시전의 연속시간 근사다. 실제 틱 간격, 이동·취소, 버프 전환과 서버 판정은 실측하지 않았다.

## 3. 직업 스탯

`HeroTable`의 `ClassType = Viper`, `CreatureIndex = 11`, `MainStat = Str`, `StatConversion = {Str: 1000, Dex: 250}`이다. 즉 **STR이 주스탯, DEX가 부스탯**이며 가중치는 100%와 25%다. `CreatureTable`의 공격 타입은 Physical이다. 메타데이터의 `JobType.Viper = 120`은 별도 열거값이다.

## 4. 기본 전투 수치

| 항목 | CreatureStatTable[11] | BattleScoreTable.DeleteDefaultStatValue | 표시 |
|---|---:|---:|---:|
| CriticalPower | 300 | 300 | 30% |
| MinDamageRatio | 650 | 650 | 65% |
| MaxDamageRatio | 1000 | 1000 | 100% |

세 값이 모두 일치한다. `BattleConstantTable`의 10개 행에는 이 기본값이 없다. 게임 내 최종 스탯을 입력할 때 이미 포함된 기본값을 중복 가산하지 않는다.

## 5. 어빌리티

용사의 힘 단계 1~9의 누적 개방 슬롯 수는 **0, 1, 2, 3, 4, 5, 6, 7, 8개**다. `HeroPowerAbilityTable.AbilityGroupDatas`의 미션 202~209를 `MissionTable`과 연결했다. 조건은 `$GetHeroPowerLevel()`이고 요구 단계는 2~9다. 변환 레벨 1~20은 등장 등급 확률에 관여한다.

각 칸은 등급별 최소~최대 표시값이다. 빈칸은 후보에 없다. [어빌리티 JSON](client/ability.json)의 78행에 원값, OptionStep, 변환 비용과 등급 확률이 있다.

| 스탯 | 내부명 | 노말 | 레어 | 에픽 | 유니크 | 레전드리 | 미스틱 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 주 스탯 | MainStat | 40~60 | 100~150 | 200~300 | 400~700 | 800~1200 | 1500~2500 |
| 최대 HP | MaxHp | 1200~1500 | 1800~3000 | 4500~9000 | 15000~30000 | 35000~65000 | 70000~115000 |
| 최대 MP | MaxMp | 30~40 | 50~70 | 100~150 | 200~400 | 500~800 | 900~1500 |
| 명중 | HitChance | 2~3 | 4~5 | 6~8 | 10~12 | 14~16 | 20~25 |
| 회피 | AvoidChance | 2~3 | 4~5 | 6~8 | 10~12 | 14~16 | 20~25 |
| 초당 MP 회복 | MpRegen | 3~5 | 6~10 | 11~20 | 21~30 | 40~60 | 80~150 |
| 데미지 | AttackPower | — | 3%~5% | 7%~10% | 12%~15% | 18%~25% | 28%~40% |
| 디버프 내성 | DebuffResist | — | 4~5 | 6~8 | 10~12 | 14~16 | 18~25 |
| 최소 데미지 배율 | MinDamageRatio | — | — | 7%~10% | 12%~15% | 18%~25% | 28%~40% |
| 최대 데미지 배율 | MaxDamageRatio | — | — | 7%~10% | 12%~15% | 18%~25% | 28%~40% |
| 크리티컬 확률 | CriticalChance | — | — | 3%~6% | 7%~9% | 10%~14% | 15%~20% |
| 크리티컬 저항 | CriticalResist | — | — | 4.5%~9% | 10.5%~13.5% | 15%~21% | 22.5%~30% |
| 공격 속도 | AttackSpeed | — | — | — | 7%~9% | 10%~14% | 15%~20% |
| 받는 피해 감소 | Toughness | — | — | — | 2%~3% | 4%~6% | 7%~10% |
| 메소 획득량 | BonusGoldPercent | — | — | — | — | 5%~8% | 9%~15% |
| 경험치 획득량 | BonusExpPercent | — | — | — | — | 5%~8% | 9%~15% |
| 방어 관통력 | PiercePower | — | — | — | — | 8%~12% | 14%~20% |
| 보스 몬스터 데미지 | AttackPowerToBoss | — | — | — | — | 18%~25% | 28%~40% |
| 일반 몬스터 데미지 | AttackPowerExcludeBoss | — | — | — | — | 18%~25% | 28%~40% |

단일 슬롯에서 등급 확률은 `Prob / 10000`이다. 같은 등급에서 후보를 균등 선택하고, 원값은 `min + floor((max-min) × i / OptionStep)`이며 i는 0부터 OptionStep까지다. 단계별 결과 확률은 `등급 확률 / 후보 수 / (OptionStep + 1)`이다. 이 방식으로 재구성한 20레벨 12,518개 결과가 [저장된 넥슨 NOW 표](../now/육성-용사의_힘_어빌리티_변환_레벨.md)의 표시 수치 및 설정 확률과 소수점 9자리까지 일치했다.

## 6. 유물

유물 ID 39개는 **301~304, 401~409, 501~526**이다. [유물 JSON](client/artifacts.json)의 `CollectionOptionIndices`가 실제 보유 옵션 연결이다. 301~304는 모두 30101과 30102, 401~406은 모두 40101과 40102를 참조한다. 30201·30202·40201·40202·40301·40302·40401·40402는 이 목록에서 직접 참조되지 않는다.

| ID | 스탯 | 내부명 | 기본값 | Factor |
| --- | --- | --- | --- | --- |
| 30101 | 공격력 | Attack | 50 | 9 |
| 30102 | 최대 HP | MaxHp | 500 | 9 |
| 30201 | 공격력 | Attack | 50 | 9 |
| 30202 | 최대 HP | MaxHp | 500 | 9 |
| 40101 | 공격력 | Attack | 100 | 9 |
| 40102 | 방어력 | Defence | 70 | 9 |
| 40201 | 공격력 | Attack | 100 | 9 |
| 40202 | 방어력 | Defence | 70 | 9 |
| 40301 | 공격력 | Attack | 100 | 9 |
| 40302 | 방어력 | Defence | 70 | 9 |
| 40401 | 공격력 | Attack | 100 | 9 |
| 40402 | 방어력 | Defence | 70 | 9 |
| 40701 | 최종 데미지 | FinalDamage | 1% | 10 |
| 40801 | 최종 데미지 | FinalDamage | 1% | 10 |
| 40901 | 최종 데미지 | FinalDamage | 1% | 10 |
| 50101 | 데미지 | AttackPower | 30% | 10 |
| 50201 | 디버프 내성 | DebuffResist | 10 | 10 |
| 50301 | 방어 관통력 | PiercePower | 5% | 10 |
| 50401 | 방어력 | DefenceR | 10% | 10 |
| 50501 | 크리티컬 확률 | CriticalChance | 5% | 10 |
| 50601 | 받는 피해 감소 | Toughness | 5% | 10 |
| 50701 | 일반 몬스터 데미지 | AttackPowerExcludeBoss | 15% | 10 |
| 50801 | 스킬 데미지 | SkillPower | 15% | 10 |
| 50901 | 보스 몬스터 데미지 | AttackPowerToBoss | 15% | 10 |
| 51001 | 회피 | AvoidChance | 20 | 10 |
| 51101 | 최대 데미지 배율 | MaxDamageRatio | 15% | 10 |
| 51201 | 크리티컬 데미지 | CriticalPower | 10% | 10 |
| 51301 | 명중 | HitChance | 10 | 10 |
| 51401 | 기본 공격 데미지 | BaseAttackPower | 15% | 10 |
| 51501 | 최소 데미지 배율 | MinDamageRatio | 15% | 10 |
| 51601 | 공격 속도 | AttackSpeed | 5% | 10 |
| 51701 | 데미지 | AttackPower | 30% | 10 |
| 51801 | 최대 데미지 배율 | MaxDamageRatio | 15% | 10 |
| 51901 | 보스 몬스터 데미지 | AttackPowerToBoss | 15% | 10 |
| 52001 | 명중 | HitChance | 10 | 10 |
| 52101 | 데미지 | AttackPower | 30% | 10 |
| 52201 | 최종 데미지 | FinalDamage | 2% | 10 |
| 52301 | 크리티컬 데미지 | CriticalPower | 10% | 10 |
| 52401 | 일반 몬스터 데미지 | AttackPowerExcludeBoss | 15% | 10 |
| 52501 | 최종 데미지 | FinalDamage | 2% | 10 |
| 52601 | 방어력 | DefenceR | 10% | 10 |

위 수치는 `StatData.Value`의 기본 표시값이다. 각성별 배율은 `ArtifactLevelStatFactorTable`의 9·10열, 장착 스킬은 `EquipSkillIndices`, 잠재는 `ArtifactHiddenForceOptionTable`에서 분리해 확인한다. 엑셀의 유물 한글명은 [유물 상자 표](../now/소환-유물_상자.md)의 등급별 순서로 붙인 후보이며 한국어 언어 파일과 직접 대조하지 않았다.

## 7. 잠재와 에디셔널

`SlotIndex` 생략 또는 0은 화면 1번, 1은 2번, 2는 3번이다. Grade1~6은 노말·레어·에픽·유니크·레전드리·미스틱에 대응한다. 각 조합의 `Prob` 합계는 1,000,000이다.

| 필터 순서 | 내부 부위 | 넥슨 NOW | 미스틱 1번 슬롯 예시 (각 1%) |
| --- | --- | --- | --- |
| 1 | Cap | 모자 | 스킬 재사용 대기시간 감소 2초 |
| 2 | Clothes | 상의 | 기본 공격 대상 수 증가 3 |
| 3 | Pants | 하의 | 최종 데미지 12% |
| 4 | Glove | 장갑 | 크리티컬 데미지 50% |
| 5 | Cape | 망토 | 최종 데미지 12% |
| 6 | Shoulder | 어깨장식 | 방어 관통력 20% |
| 7 | Belt | 벨트 | 버프 지속시간 증가 20% |
| 8 | Shoes | 신발 | 동료 소환 지속시간 증가 20% |
| 9 | Ring | 반지 | 모든 스킬 레벨 16 |
| 10 | Ring2 | 반지2 | 기본 공격 데미지 30% |
| 11 | EyeAccessory | 눈 장식 | 1레벨당 주 스탯 50 |
| 12 | Pendant | 목걸이 | 모든 스킬 레벨 16 |
| 13 | BrowAccessory | 얼굴 장식 | 최종 데미지 12% |
| 14 | EarAccessory | 귀고리 | 스킬 데미지 30% |
| 15 | Pocket | 포켓 | 4레벨당 주 스탯% 1.2% |

두 옵션 표는 6,980개 행 전체가 같아서 [장비 JSON](client/gear.json)에 공통 결과를 한 번 저장했다. `columns`가 각 `optionRows` 열의 의미다. 등급 상승·비용 표는 따로 보존했다. [일반 잠재](../now/장비_슬롯_강화-잠재_옵션_변경.md)와 [에디셔널 잠재](../now/장비_슬롯_강화-에디셔널_잠재_옵션_변경.md) 각각 270개 조합별 옵션명, 수치, 설정 확률을 대조했다. 1초와 1.0초처럼 표기만 다른 수치를 정규화하고 중복 행도 비교했다.

## 재검증

- `python scripts/viper_tables.py`는 저장된 다섯 JSON 중 필요한 자료와 프로젝트의 넥슨 NOW 사본을 비교한다.
- `python scripts/viper_workbook.py`는 같은 검증 후 엑셀 파일을 재생성한다. XlsxWriter 3.3.5로 확인했다.
- `python scripts/inspect_viper.py`는 설치본 키·행 수와 메타데이터를 확인해 [기존 인덱스 보고서](client-inspection.json)를 갱신한다. 표 본문은 이번에 별도로 추출한 고정 스냅샷이다. 패치 후에는 `character.json`의 번들 SHA-256과 현재 인덱스 보고서를 먼저 비교한다.
