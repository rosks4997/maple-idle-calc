# 유물 장착 효과와 캐릭터 정보 창

클라이언트 **1.19.0 / 테이블 133** 기준. [relic-combat.json](../src/data/relic-combat.json)에 유물 39종, 각성 단계 286행, 장착 및 후속 스킬 418개, 투사체 16개를 정리했다. `ArtifactTable`의 등급과 장착 효과를 [기존 유물 목록](../src/data/relics.json)과 대조해 `id`를 연결했다. 순환의 고리는 기존 목록에서 한 문자열에 붙어 있던 6·7각성 설명을 새 자료에서 분리했고, 실제 7각성 수치는 스킬 `9052370`으로 확인했다.

## 데이터 읽기

- `relics[id].awakenings[각성]`에 플레이어의 `equipSkillId`, 동료의 `equipSupporterSkillId`, 연결된 스킬·투사체 ID와 `effects`가 있다. 0은 미각성이다. 에픽·유니크는 0~5, 레전드리는 0~7이다.
- `effects`의 `operationType`과 `stat`을 함께 읽는다. `ModStatR`의 `Attack: 100`은 공격력 10%이고, `ModStat`의 `HitChance: 5`는 명중 5다. `AttackPower`는 데미지, `AttackPowerToBoss`는 보스 몬스터 데미지다. 항목별 단위는 [스탯 목록](stat-catalog.md)을 따른다. `ModDamagePipelineStat`은 특정 공격의 피해 계산에 들어간다. 예를 들어 어둠의 계약서는 보스 상대 크리티컬 확률에만 `+80`, 즉 +8%p를 준다.
- `valueRaw`와 `chanceRaw`는 정수 또는 클라이언트 식이다. 고정 확률 `150`은 15%다. 성배의 `#Artifact_HolyGrail(20)`은 일반 몬스터 처치 시 2%, 보스 처치 시 100%다. 유물 식에 쓰인 매크로 9개의 원문은 `expressionMacros`에 있다.
- `trigger`는 해당 스킬의 원래 이벤트다. `null`인 후속 스킬은 `UseSkill`이나 투사체 등 호출 경로를 따라야 한다. `condition`에는 스킬 발동 조건과 연산 활성화 조건을 담았다. 원문은 `triggerCondition`과 `operationCondition`에 각각 있다. `ParentOperationNo`와 `WatchOperationNo`로 연결된 작업은 부모의 적용 여부나 활성 상태도 따라야 한다. `skills[id].Operations`는 원본 위치와 빈 슬롯을 보존한다.
- 시간은 밀리초다. `periodMs`는 주기가 고정일 때 채운다. 범위 원문은 `periodRangeMs`에 있다. `delayMs`, `queueDelayMs`, `tickTimeMs`, `watchDeltaMs`는 별개 필드다. `null`은 표에 해당 값이 없다는 뜻이다. `99999999`는 클라이언트의 긴 지속·대기 값이다. 같은 틱에서의 선후 및 지연의 런타임 처리 순서는 **미확인**이다.
- `actor`는 스킬 실행 주체, `target`은 해당 연산의 적용 대상이다. `targetType`은 원본이고 `resolvedTargetType`은 부모 작업을 따라간 값이다. `triggerTarget`은 이벤트 대상을 가리킨다. `states`의 `MaxStack`·`StackRule`을 `addStateCount` 및 개별 작업과 함께 읽는다.
- `collectionStats`는 `ArtifactOptionTable`의 기본값에 `ArtifactLevelStatFactorTable`의 해당 각성 계수를 곱해 계산했다. 장착 조합을 바꿔도 보유한 유물의 보유 효과는 그대로다. 잠재 옵션과 다른 성장 효과를 포함한 NAS 기록의 구성은 **미확인**이다.

## 정보 창 반영과 조합 교체

`showsInStatWindow`는 **현재 장착 프리셋으로 초기화한 캐릭터 정보 창의 플레이어 스탯**을 기준으로 한다. 클라이언트의 `InitHeroStatPanelByPartyUserInfoDTOAsyncExt`는 임시 전장을 만들고 `AddHero`에서 `StartPassiveSkill`을 호출한다. 이어서 `TriggerBattleStartSkills`, `UpdateTick`, `RecalculateOperationValues`, `UpdateBattleCache`를 거친 값을 정보 창에 표시한다. 표시 가능한 능력치는 `StatTypeTable.ShowLobbyHero`에서 확인했다. NAS에 기록된 화면이나 동일 캐릭터의 장착 전후 값은 직접 대조하지 못했다.

| 값 | 조합 변경 시 의미 |
| --- | --- |
| `true` | 초기 정보 창에 반영되는 정적 근거가 있는 항목. 기존 프리셋에 장착돼 있었다면 그 기여분을 제거한 뒤 새 조합을 계산한다. |
| `false` | 초기 플레이어 스탯에 직접 들어가지 않는다. 타격별 연산, 전투 이벤트, 대상 디버프, 동료 자체 버프 등이 해당한다. |
| `"미확인"` | 프리셋의 전장 조건, 웨이브, 감시 조건 등에 따라 달라진다. 기록값에서 공제하기 전에 해당 화면의 장착 전후 값을 확인한다. |

| 유물 | 미각성 수치와 정보 창 반영 |
| --- | --- |
| 고대의 책 | `9050500`. 크리티컬 확률 +10%p, 크리티컬 데미지에 **최종 크리티컬 확률의 30%** 추가. 둘 다 `true`. 계산식은 `CriticalChance × 300 / 1000`이고 300ms 재계산이 있다. |
| 헬레나의 오래된 장갑 | `9040600`. 공격 속도 +8% 효과, 최대 데미지 배율에 **최종 공격 속도의 25%** 추가. 둘 다 `true`. 계산식은 `AttackSpeed × 250 / 1000`이고 300ms 재계산이 있다. |
| 감정의 물병 | `9051500`. 공격력 +15%와 공속 조건부 최종 데미지. 둘 다 `true`. 현재 공속으로 계산하며, 미각성 기준 60%를 넘는 공속 3%마다 0.5%, 최대 10%다. |
| 머쉬맘의 갓 | 상시 명중 +5는 `true`. 타격 대상의 회피와 비교해 계산하는 추가 데미지는 `false`. |
| 별의 돌 | 보스 몬스터 데미지 +50%는 `true`. 자신에게 붙는 `Weakness +200`은 `false`로 분류했으며 받는 피해 계산에 사용한다. |
| 레인디어의 창 | 상시 공격력 +5%는 `true`. 표에 방어 관통력 +5%·+10%·+15% 분기가 있으며 정보 창의 감시 조건 처리 결과는 **미확인**이다. |
| 무지개색 달팽이 등껍질·양초 | `OnWaveStart`의 시작 효과가 초기 정보 창에 잡히는지는 **미확인**이다. 양초의 보스 데미지 +30%에는 20초 지연이 있다. 0각성 양초의 최초 상태는 40초 지속이다. |

크리티컬 확률이나 공속을 바꾸면 책·장갑의 파생 수치도 다시 계산해야 한다. 공속은 [현재 값과 상한 150%의 차이에 적용](official/02-능력치사전.md#공격-속도)되므로 화면에서 8%p를 그대로 빼면 장갑이 없는 값이 나오지 않는다. 최종 데미지도 효과별 배율을 곱한다. NAS 숫자만으로 원래 구성 요소가 구분되지 않는 항목은 동일 프리셋의 변경 전후 값을 짝으로 기록하거나, 장착 효과를 빼고 만든 기준 스탯부터 다시 계산하는 편이 안전하다. [최종 데미지 합산 규칙](official/02-능력치사전.md#최종-데미지)

## 콘텐츠 조건

| 유물 | 클라이언트 키와 조건 |
| --- | --- |
| 뿔피리 | `CheckDungeonFlag(IsCampaignBoss) == 1`일 때 플레이어 쪽 효과 증폭. `Campaign`만 확인하면 범위가 넓어진다. |
| 봉인된 항아리 | `CheckDungeonType(Campaign) > 0 && CheckIsTrial() > 0`에서 중첩 상한 변경. |
| 영혼의 계약서 | `CheckDungeonType(Campaign) > 0 && CheckIsTrial() == 0`. |
| 맑은 샘물·비밀 지도 | `GrowthDungeon`. 비밀 지도는 적 10명 이상 조건도 필요하며, 다른 콘텐츠의 같은 조건과 보너스가 다르다. |
| 불이 켜진 램프 | `WorldBoss`. |
| 영혼의 주머니 | `Arena` 또는 `WorldArena`. |
| 고대문서 조각 | `GuildBoss`(길드 토벌전). |
| 자쿰의 돌조각 | `BossRaid_Zakum` 또는 `GuildRaid_Zakum`. |
| 혼테일의 비늘 | `BossRaid_Horntail` 또는 `GuildRaid_Horntail`. |
| 핑크빈의 왕갈비 | `BossRaid_PinkBean` 또는 `GuildRaid_PinkBean`. |

레이드 유물 3종은 `CheckBattleDefineCode`로 보스와 모드를 같이 확인한다. 초기 정보 창에서 콘텐츠 한정 효과가 숫자에 반영되는지는 해당 프리셋의 전장 설정별로 **미확인**이다.

## 동료와 챕터 보스 타이밍

| 유물 | 플레이어 | 동료 |
| --- | --- | --- |
| 뿔피리 | `9051900`의 `OnSpawnSupporterSkill`이 소환 전에 자신에게 최종 데미지 +10%. 챕터 보스에서는 100ms `QueueDelayMs`를 거쳐 기존 상태를 제거하고 +20%로 교체한다. `9051901`은 200ms마다 소환 여부를 확인하고 종료 후 정리한다. | 소환 전에 붙은 플레이어의 +10%를 스냅샷으로 한 번 계승한다. 챕터 보스의 +20% 교체는 스냅샷 이후에 처리된다. |
| 빛나는 손목시계 | `9052501`의 상시 공격력 +10%는 정보 창에 반영된다. 동료 상태를 따라 표시하는 플레이어 작업은 `State`다. | `9052500`이 동료를 실행 주체로 `9052502`를 등록한다. 동료 자신의 최종 데미지가 소환 후 3초마다 미각성 +4%씩, 최대 10중첩이다. |
| 봉인된 항아리 | `9052400`의 상시 최종 데미지 +6%. 플레이어·동료가 적을 처치하면 플레이어의 일반 몬스터 데미지 +1%, 보스 몬스터 데미지 +2%가 중첩된다. 기본 상한은 10이고 챕터 도전의 설명상 상한은 30이다. | 동료의 `9052402`는 `OnKill`로 `Friend`를 선택한 뒤 플레이어의 장착 스킬을 확인한다. 버프를 받는 쪽은 플레이어다. 상한 보정 연산 `ModStateMaxStack`의 원값은 20이다. |
| 아르웬의 유리구두 | 플레이어의 `SupporterDurationRatio` +20%. | 소환 지속시간에 쓰이는 값이다. |

- **육각 수정 목걸이**는 20초 주기, 적용 지속 30초, `AttackPower`에 대한 `ModStatR` 연산이다. 미각성 `150`, 최대 3중첩, 상태의 `StackRule`은 `Override`다. 새 중첩이 붙을 때 전체 지속 30초가 다시 시작된다 (인게임 확인, 2026-12-15). 주기 20초 < 지속 30초라 한 번 붙으면 안 빠지고 3중첩까지 쌓인다 (engine/relic.ts hexaAt). 버프 지속시간(87)으로 30초가 늘어도 결과는 같다. 두 번째 발동과 동료 소환이 같은 전투 틱이면 동료는 소환 직전의 1중첩을 복사한다.
- **순환의 고리**는 5초 주기로 자기 효과를 지우는 세 작업 뒤 크리티컬 확률을 검사한다. 미각성 기준 100% 미만은 크리티컬 확률 +30%p, 100% 이상은 스킬 데미지 +40%다. 110% 이상이면 100%를 초과한 10%p당 기본 공격 데미지 +6%를 최대 +60%까지 부여한다. 7각성은 각각 +72%p, +96%, 10%p당 +14.4%다. `#Artifact_5_23` 원문을 JSON에 보존했다. 상태 해제 직후 같은 틱의 확률을 읽는 순서는 **미확인**이다.
- 목걸이나 고리 효과가 소환 시점의 계승 가능 스탯에 들어가 있으면 동료 스냅샷에도 반영된다. [동료 스탯 계승 자료](companion-combat.md#4-소환-순간-능력치와-공격력-계승)

### 뿔피리의 소환 스냅샷 순서

클라이언트 1.19.0의 `GameAssembly.dll`과 IL2CPP 메타데이터에서 확인했다. 아래는 살아 있는 소환 동료가 없는 상태에서 소환 스킬 5를 실행하는 경로다.

1. `UseSkillImmediately`는 소환 스킬 작업을 넣기 전에 `TriggerExt<OnSpawnSupporterSkill>`을 호출한다(`0x7307cf3`). 뿔피리의 1번 작업은 지연 없이 플레이어의 `FinalDamage`에 기본 효과를 등록한다. 챕터 보스용 2번 작업은 `QueueDelayMs: [100]`으로 예약된다.
2. 이어서 소환 스킬 작업으로 `SpawnSupportCreature.OnBegin`이 `SupporterManager.SpawnMainSupporter`를 실행한다. 동료를 만든 호출 안에서 `SetSupporterCreatureStatContainer`가 플레이어의 `IsSupporterStat` 항목을 읽어 동료에 복사한다(`0x7ba6403`). `FinalDamage`가 포함되고, 뿔피리 1번 작업은 이미 스탯 계산에 등록돼 있다.
3. 이후 `QueuedOperationQueue.UpdateTick`이 지연을 처리한다. `IsCampaignBoss` 플래그가 있으면 뿔피리 2번 작업이 플레이어의 기존 상태를 지운다. 그 자식인 3번 작업이 플레이어에게 같은 기본 효과를 2중첩으로 적용한다. 이미 생성된 동료는 앞에서 복사한 값을 유지한다.

미각성 챕터 보스 시뮬에서는 **플레이어 +10% 적용 → 그 값으로 동료 스냅샷 → 플레이어만 +20%로 교체** 순으로 처리한다. 동료는 스냅샷에 들어간 +10%를 한 번 사용한다. 1~7각성에서도 같은 순서이며, 기본 원값은 `120, 140, 160, 180, 200, 220, 240`이다. 100ms는 데이터에 적힌 큐 지연값이다. 실제 클라이언트에서 어느 틱에 처리되는지는 실측하지 않았다.

### 육각 수정 목걸이 2중첩과 동료 소환의 같은 틱 처리

1.19.0 로컬 전투의 `GameAssembly.dll` 호출 순서에서 **동료 생성과 스탯 복사가 목걸이 `OnTimer` 처리보다 먼저**다. 소환 스킬 5의 `SpawnSupportCreature` 작업에는 큐 지연이 없고, `SetSupporterCreatureStatContainer`는 소환 호출 안에서 실행된다. 목걸이의 대상 스탯인 `AttackPower`는 `StatTypeTable.IsSupporterStat`에 포함된다.

| 소환 방식 | 클라이언트 처리 순서 |
| --- | --- |
| 수동 | `AdvanceBattleTick`이 `BattleLogManager.UpdateTick`을 먼저 호출한다(`0x6c3e9e1`). `ToggleUseSpawnSupportSkillLog.Run`은 소환 스킬을 실행한다(`0x6d92674`). 이후 `BattleField.UpdateTick`이 실행된다(`0x6c3ea00`). |
| 자동 | `BattleField.UpdateTickInternal`이 `UpdatePlayers`를 `UpdateCreatures`보다 먼저 호출한다. 플레이어 갱신에서 `SupporterManager.Update`가 실제 소환을 처리한다(`0x7ba5721`). |
| 목걸이 | 두 경로 모두 동료 스탯 복사(`0x7ba6403`) 후에 캐릭터 갱신의 `UpdateTimerSkill`이 `TriggerExt<OnTimer>`를 호출한다(`0x72ff8fe`). |

20초의 첫 중첩이 살아 있는 상태에서 40초의 두 번째 발동과 소환이 겹치면 동료는 **1중첩**을 계승한다. 소환 시 **2중첩**을 받으려면 두 번째 발동을 처리한 다음 전투 틱에 소환한다. 적용 기준은 소환 스킬의 실제 실행 틱이다. 화면의 40초 표기와 전투 틱의 대응은 실측하지 않았다. JSON의 `runtimeNotes.hexagonalCrystalNecklace.supporterSnapshotTie`에 순서를 기록했다.
