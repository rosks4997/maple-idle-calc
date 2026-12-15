# 챕터 보스 프리셋 예상 전투력과 일반 전투력

클라이언트 1.19.0 · 테이블 133 · [판정 데이터](../src/data/preset-power.json) · [공통 전투력 공식](combat-power-verification.md)

**두 화면은 같은 전투력 계산 본문에 서로 다른 입력을 보낸다.** 일반 정보 패널은 Campaign 프리셋을 기준으로 만든 캐시를 읽는다. 챕터 보스 예상 화면은 CampaignBoss에 연결된 장비·어빌리티·동료·유물을 읽고 능력치를 다시 합산한다. 현재 정보 창에서 표시값을 복사해 교체분을 빼고 더하는 처리는 확인되지 않았다.

| 화면 | 제보 표시값 | 일반 / 예상 |
|---|---:|---:|
| 일반 스탯창 | 1151조 2810억 | 1.1121820187 |
| 챕터 보스 예상 능력치 | 1035조 1552억 | 1 |

차액은 **116조 1258억**, 예상값 대비 **11.2182%**다. 동일 시점의 두 프리셋 연결 ID와 길드 스킬 레벨, 계산 직전 원시 입력이 없어 수치 재현은 **미확인**이다. 이 비율을 보정 상수로 사용하지 않는다.

## 화면에서 계산 본문까지

아래 주소는 GameAssembly.dll RVA다. 비동기 함수는 실제 분기가 있는 MoveNext 주소를 우선 표기했다. 두 경로의 표는 주요 호출 순서이며 일부 비동기 래퍼는 생략했다.

### 보스 프리셋

| 함수 | RVA |
|---|---|
| `PresetStatInfoContent.OnOpenAsync` | 0x7580680 |
| `OnOpenAsync.MoveNext` | 0x7580900 |
| `GetPresetAsyncExt.MoveNext` | 0x7e8a840 |
| `CreatePartyUserInfoAsync.MoveNext` | 0x78ecf70 |
| `InitHeroStatPanelByPartyUserInfoDTOAsyncExt.MoveNext` | 0x7312c50 |
| `PartyHeroInfoDTO.CalculateBattlePower` | 0x78ea2e0 |
| `PartyHeroInfoDTO.CreateStatCalculationInput` | 0x78ea1c0 |
| `CalculateBattlePower(dungeonType)` | 0x748b6b0 |

- 화면이 PresetType으로 던전 종류와 시련 여부를 구한다. `GetDungeonTypeOfPresetTypeExt` 0x7ebea80과 `IsTrialOfPresetTypeExt` 0x7ebed70은 16(CampaignBoss)을 각각 1(Campaign), true로 처리한다. ChapterPresetTable만 읽으면 이 특례가 빠진다.
- 0x75818dc에서 프리셋을 요청한다. 0x75810b8~0x758110d에서 어빌리티·동료·유물·스킬·장비 인덱스를 읽고 0x75811f0에서 CreatePartyUserInfoAsync를 호출한다. 길드 정보도 0x7580c9d에서 요청한다.
- 0x78ed9eb에서 플레이어 입력, 0x78edc0a에서 던전 입력, 0x78ee481에서 영웅 입력을 만든다. 0x78ee59b에서 습득 마스터리 링크를 읽는다. 생성 중 0x78f0780의 PartyUserInfoDTO.CalculateBattlePower는 파티 단위 계산이다.
- **화면 숫자의 직접 출처**는 0x7313331의 PartyHeroInfoDTO.CalculateBattlePower다. 반환값을 0x7313357에서 SetCreatureBattlePowerAsync에 넘긴다. 0x7581294에서도 일반 입력 생성 함수를 호출하나 0x75812e1에서 받은 반환값은 패널 호출 0x758133b의 인자로 전달되지 않는다.
- 상세 스탯에는 임시 BattleField를 만든 뒤 TriggerBattleStartSkills(0x7313284), UpdateTick(0x73132a3), RecalculateOperationValues(0x73132c5), UpdateBattleCache(0x7313314)를 거친 결과를 사용한다. 전투력 입력 생성자는 영웅 레벨·습득 마스터리 링크·BuffInput 등을 읽는다. 실행된 스킬의 최종 스탯을 통째로 전달하지 않는다.

### 일반 정보 패널

| 함수 | RVA |
|---|---|
| `TrySetCreatureBattleCacheAsyncExt.MoveNext` | 0x7315190 |
| `GetHeroBattlePowerAsyncExt.MoveNext` | 0x7953ce0 |
| `GetHeroBattlePowerAsync.MoveNext` | 0x85867e0 |
| `GetBattlePowerInternalAsync.MoveNext` | 0x85861d0 |
| `CalculateBattlePowerAsync.MoveNext` | 0x8585e40 |
| `UserModelExtension.GetMainCreatureStatCalculateInputAsyncExt.MoveNext` | 0x7962620 |
| `IPlayerExtension.GetMainCreatureStatCalculateInputAsyncExt.MoveNext` | 0x7e4fe20 |
| `CreateStatCalculationInputExt.MoveNext` | 0x7e401a0 |
| `CalculateBattlePower(presetType)` | 0x748b6e0 |

GearStatInfoContent(0x6e160cf)와 MiniGrowthHeroContent(0x744c73f)가 공통 패널을 호출한다. 패널은 0x73154bd에서 영웅 전투력을 요청하고 0x7315712에서 표시한다. 캐시를 갱신할 때 0x8585ed5에서 PresetType을 1(Campaign)로 설정하고 0x8585f14에서 입력을 만든다. 0x7e4ffab에서 해당 프리셋을 조회한다. 장비 인덱스 별도 지정이 없으면 0x7e50207에서 프리셋 값을 읽는다.

이전 문서의 BattleCreature.CalculateBattlePower(0x6ef3730)는 전투 개체의 별도 진입점이다. 위 두 일반 패널은 BattlePowerCacheContent를 거친다. 제보 당시 열린 창의 실제 인스턴스와 캐시 갱신 시점은 미확인이다.

### 공통 처리와 제외 규칙

| 함수 | RVA |
|---|---|
| `CreatePlayerBuffInputAsyncExt.MoveNext` | 0x7e76210 |
| `CreateHeroBuffInputAsyncExt.MoveNext` | 0x7e729d0 |
| `CalculateBattlePower body` | 0x7475450 |
| `CalculateCreatureBaseStat` | 0x748b490 |
| `IPartyHeroBuffInput.GetStatCalculateResults` | 0x78e6d70 |
| `SetCreatureBattlePowerAsync` | 0x72e6ad0 |

두 경로 모두 점수 산출 단계에서는 Campaign을 사용한다. 일반 경로는 0x748b700에서 프리셋을 던전 종류로 변환하고, 예상 경로는 이미 구한 던전 종류를 전달한다. 두 래퍼는 0x7475450으로 합류한다. **그 전에 버프를 만드는 단계**에서 던전 인자가 다르다.

| 버프 입력 인자 | 일반 캐시 재계산 | 챕터 보스 예상 |
|---|---|---|
| dungeonType / isTrial | None(0) / false | Campaign(1) / true |
| applyBoosterStat / checkBoosterExpireTime | true / false | true / false |
| 근거 | 0x8585f0e, 0x79629c5~0x79629fa, 0x7e50292~0x7e502e5, 0x7e4089a | 0x758114d~0x75811f0, 0x78ed9bf~0x78ed9eb |

**전투력 제외표** BattleScoreExceptBuffTypeTable의 유일한 행은 Index 1, ExceptBuffTypes = [Booster, GameEventStat]이다. 0x747d430에서 TableManager + 0x430의 표를 참조하고 0x747df52에서 행을 읽는다. 0x7486719에서 +0x18의 목록을 꺼내 0x747b538 또는 0x7484773의 CalculateCreatureBaseStat에 넘긴다. 0x78e7177~0x78e717e에서 목록에 든 버프를 건너뛰고 나머지만 0x78e719e에서 StatCalculateResult로 변환한다. DTO는 첫 계산 결과를 0x78e7d00에서 캐시한다.

## 항목별 전투력 반영

‘포함’은 해당 효과의 직접 스탯이 계산 입력에 들어갈 수 있다는 뜻이다. 실제 기여량은 BattleScoreTable 가중치, 활성 상태와 보유 내역에 따라 달라진다. 스킬 등록과 직접 스탯 추가는 분리된다.

| 항목 | 일반 | 예상 | 근거 | RVA |
|---|---|---|---|---|
| 버프 아이템 Booster | 제외 | 제외 | 양쪽에서 수집해도 전투력 제외표가 제거한다. 다른 분류의 아이템은 해당 분류로 판정한다. | 0x7e7841e, 0x78e7177 |
| 이벤트 GameEventStat | 제외 | 제외 | 활성 이벤트 능력치를 수집한 뒤 제외한다. 이벤트로 얻은 영구 장비나 보상 전체를 지우는 규칙은 없다. | 0x7e7a8d5, 0x78e7177 |
| 길드원·마스터리·노블레스 | 조건부 | 조건부 | 길드 정보와 해금 상태에 따라 직접 스탯을 넣는다. 던전·시련 조건 차이는 아래 표에 정리했다. | 0x7e7a3cf, 0x7e7a42e, 0x7e7a48c |
| 그룹 챌린지 등급 | 조건부 | 조건부 | 활성 등급 버프를 별도 수집한다. 모든 기간제 효과에 동일한 제외 규칙을 적용할 수 없다. | 0x7e7abbf |
| 현재 켜진 액티브 버프 | 제외 | 제외 | 현재 전투의 실행 상태나 남은 시간을 전투력 입력으로 복사하지 않는다. | 0x78ea277, 0x78ea27b |
| 유물 보유·옵션 직접 스탯 | 일반 프리셋 | 보스 프리셋 | 보유 목록과 선택한 장착 정보, 활성 옵션을 사용한다. | 0x7e79e60, 0x6c46c41, 0x7e7a251, 0x6c4715f |
| 유물 OnStart 표시 효과 | 제외 | 제외 | 고대의 책·장갑 등에서 패시브 스킬 실행으로 생긴 증가분은 전투력에 직접 더하지 않는다. 별도 고정 옵션은 위 행에 해당한다. | 0x6c46b74, 0x7313284 |
| 전투 중 유물 발동·중첩 | 제외 | 제외 | OnTimer·OnAttack 등으로 생성된 현재 중첩이나 발동 상태는 가져오지 않는다. | 0x78ea1c0 |
| 메인 동료 장착 옵션 | 일반 프리셋 | 보스 프리셋 | 보유 옵션에 더해 메인 또는 서브로 등록한 동료의 EquipOptionIndices를 처리한다. | 0x6c4c55d, 0x6c4c5c1, 0x6c4c89a |
| 서브 동료 장착 옵션 | 일반 프리셋 | 보스 프리셋 | 보유 옵션에 더해 메인 또는 서브로 등록한 동료의 EquipOptionIndices를 처리한다. | 0x6c4c55d, 0x6c4c5c1, 0x6c4c89a |
| 동료 소환 버프·발동 패시브 | 제외 | 제외 | 소환 상태나 스킬 실행 효과는 플레이어 직접 스탯과 분리된다. | 0x6c4c602, 0x78ea1c0 |
| 장비 | 일반 프리셋 | 보스 프리셋 | 장비 프리셋 인덱스로 부위별 장착 모델을 다시 읽는다. | 0x758110d, 0x7e74211, 0x78e6fc2 |
| 어빌리티 | 일반 프리셋 | 보스 프리셋 | 선택된 능력치 프리셋을 직접 스탯으로 변환한다. | 0x75810b8, 0x7e77c56 |
| 스킬 슬롯 교체 자체 | 제외 | 제외 | 예상 화면은 선택 슬롯을 읽는다. 슬롯 목록 자체는 전투력 생성자에 전달되지 않는다. | 0x75810f6, 0x78ee2c3, 0x78ea1c0 |
| 용사의 힘 | 포함 | 포함 | 단계와 슬롯 레벨을 적용한다. | 0x7e778d5 |
| 여정 | 포함 | 포함 | 단계 옵션과 추가 옵션을 합친다. | 0x7e7af9e, 0x7e7b1fc, 0x7e7b23d |
| 유물 공명 증폭 | 포함 | 포함 | ArtifactPowerLevel을 이용하는 직접 스탯이다. | 0x6c46810, 0x6c46dfc |
| 스킬 마스터리 | 포함 | 포함 | 습득 링크별 전투력 행과 직접 스탯을 구분한다. | 0x78ee59b, 0x7e75aa4, 0x78ea277 |
| 스킬 강화 | 포함 | 포함 | 적용 차수·강화 레벨에 따른 직접 스탯만 반영한다. | 0x7e75d10, 0x7e75d3e |

## 길드 효과로 차이가 생길 수 있는 이유

StatTypeValueExtension.IsEnableStatByDungeonTypeExt(0x7f0c090)는 유효한 스탯에서 dungeonType이 0이면 0x7f0c136~0x7f0c138에서 조건 검사를 통과시킨다. 0이 아니면 EnableInTrial·DisableInTrial과 던전 목록을 검사한다. 길드원·마스터리·노블레스의 직접 스탯은 각각 0x6c4a5f0, 0x6c4a3e0, 0x6c4a800에서 이 필터를 사용한다.

아래는 길드 정보에 해당 스킬이 전달됐을 때의 판정이다. 레벨 1 / 2 / 3 순서로 raw를 적었다. JSON에 조건이 달린 24개 원본 행의 StatData를 수록했다.

| 종류와 ID | 조건 | 스탯 | raw | 일반 | 보스 예상 |
|---|---|---|---|---|---|
| 길드원 101 | WorldBoss | FinalDamage | 10 / 20 / 30 | 통과 | 제외 |
| 길드원 71 | Campaign 시련 전용 | AttackPower | 60 / 120 / 200 | 통과 | 통과 |
| 길드원 51 | Campaign 시련 제외 | AttackPower | 60 / 120 / 200 | 통과 | 제외 |
| 길드원 31 | GrowthDungeon | AttackPower | 60 / 120 / 200 | 통과 | 제외 |
| 마스터리 82 | GuildBoss | BuffDurationRatio | 60 / 120 / 200 | 통과 | 제외 |
| 마스터리 81 | GuildBoss | CoolTimeReduceRatio | 30 / 60 / 100 | 통과 | 제외 |
| 마스터리 61 | GuildBoss | AttackPower | 60 / 120 / 200 | 통과 | 제외 |
| 마스터리 41 | WorldBoss | AttackPower | 60 / 120 / 200 | 통과 | 제외 |

일반에서만 통과할 수 있는 항목은 데미지(1번 줄), 최종 데미지(21), 쿨 감소 비율(17), 버프 지속시간(15)에 걸쳐 있다. 예를 들어 마스터리 81·82가 모두 3레벨로 전달되고 다른 15·17번 줄 기여분이 0이라면 두 항목만의 일반 / 예상 비율은 `(1 + 100 × 25000 / 10⁸) × (1 + 200 × 25000 / 10⁸) = 1.07625`다. 이는 조건부 예시다. 길드원 71은 두 화면에서 모두 통과하므로 동일 레벨이면 단독 차이를 만들지 않는다.

먼저 Campaign과 CampaignBoss의 장비·동료·어빌리티·유물 연결을 비교하고, 같다면 위 길드 스킬의 실제 전달 레벨과 적용 전 묶음별 합을 대조하는 순서가 적합하다. 이전에 확보한 계산기 ‘챕터 보스’ 프리셋만으로는 게임 내 두 연결이 같은지 판정할 수 없다. 정적 분석으로 확인한 범위이며 실행 중 입력을 캡처하지 않았다.
