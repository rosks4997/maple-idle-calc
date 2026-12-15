# 레벨업 계산기용 클라이언트 자료

Windows 클라이언트 **1.19.0 / 테이블 133**, 번들 SHA-256 `024a56396a7809f293f61d671bd4f78133683b2f327a9952cb4cc8e2a6b2911f` 기준이다. [leveling.json](../src/data/leveling.json)에 수치와 원본 표 참조를 담았다. 364개 `*Table` 본문 112,847행을 M1TC v2에서 읽고 각 `.line.txt` 행 수와 대조했다. 표의 존재는 현재 서버에서의 활성 여부를 보장하지 않는다.

JSON에서 `미확인`은 값이나 런타임 적용을 확정하지 못한 항목이다. `추정`은 표의 상수로 계산한 모델이다. 상태가 없는 표 수치와 원본 참조는 설치본에서 직접 추출했다.

## 필요 경험치와 정밀도

`levels.rows`는 `HeroLevelTable`의 레벨 1~140이다. 각 행의 `nextLevelExpRaw`는 현재 레벨에서 다음 레벨까지 필요한 경험치다. 140행에는 `ReqExp`가 없으므로 다음 필요량은 `null`이다. 로컬 표상 최대 레벨은 140이다.

| 현재 레벨 | 다음 레벨까지 필요 경험치 |
| --- | --- |
| 1 | 25 |
| 50 | 4,242,128,285 |
| 100 | 915,907,513,551,302 |
| 139 | 9,525,458,015,843,620,000 |
| 140 | 다음 경험치 값 없음 |

큰 경험치는 **10진 정수 문자열**로 저장했다. 원본 JSON의 지수·소수 값을 `Decimal`로 읽어 변환했으며, 먼저 JavaScript Number로 읽어서 정수로 바꾸는 손실을 피했다. `sourceNumericLiteralValue`는 원문 숫자의 Decimal 표현이다. 클라이언트 `HeroLevelData.get_ReqExp`는 `movsd`로 double 값을 반환한다. 실제 binary64 값을 정수로 변환한 결과도 `binary64IntegerValue`에 별도로 보존했다. 화면의 축약 단위 표기에서 반올림·절사하는 세부 규칙은 **미확인**이다.

`OfflineRewardContent.CalculateLevelByExp`는 레벨별 `ReqExp`를 차감하고 다음 레벨을 반복해서 계산한다. `0x75078c3`의 `subsd`를 확인했다. 남는 경험치를 다음 레벨 계산에 사용하는 클라이언트 예상 동작을 확인했으며, 서버 확정 저장·최대 레벨에서의 잔여 경험치 처리는 **미확인**이다.

## 사냥터 경험치와 스폰

`campaign.stages`는 `ChapterTable.DungeonType=Campaign`에 연결되는 1~50챕터의 `DungeonTable` 행이다. 일반 진행 662행과 도전 612행을 `isTrial`로 구분한다. 일반 진행에서 `KillExp`가 있는 사냥터는 612개다. 보스 행은 `KillExp`가 생략돼 있으며 별도 지급량을 **미확인**으로 표시했다. 엘리트의 별도 경험치도 **미확인**이다.

`normalMonsterExpRaw`는 사냥터의 `DungeonTable.KillExp` 원값이다. 예를 들어 32-1은 일반 몬스터 1마리 기준 `1423467890`이다. 캐릭터 레벨에 따른 보정이 적용되기 전 사냥터 기준값으로 읽는다. `killExpAbsent=true`인 행을 사냥터 경험치 0으로 강제 해석하지 않는다.

몬스터·티어 연결은 `families`에 있다. `CreatureTable`과 `MonsterTierTable`에는 몬스터 레벨 필드가 없고, 후자는 `TierIndex`와 `StatRatio`로 구성된다. `StatGapValueTable`에도 경험치 보정 항목이 없다. **몬스터 레벨 및 레벨 차 경험치 보정 곡선은 미확인**이다. 티어 번호를 몬스터 레벨로 대입하지 않는다.

스폰은 `MapDefines/*.json`의 `Camps`와 `DungeonTable.OverrideFamilyIndex`, `CampFamilyTable`을 연결했다. 각 캠프에 다음 값을 담았다.

- `familyId`와 가족의 `monsters`에서 몬스터 ID, 티어 ID, `SpawnCount`, 보스 여부를 읽는다.
- `effectiveCoolTimeMs`는 가족의 `OverrideCoolTimeMs`가 있으면 그 값, 나머지는 맵의 `CoolTimeMs`다. `absoluteCoolTime`, `absoluteCoolTimeOffsetMs`, `maxRespawnCount`, `respawnStartRemainCount`를 함께 읽는다.
- `initTimeMs`와 `waveIndex`는 맵의 최초 시간·웨이브 필드다. 생략은 `null`이다. `noAutoSpawn` 캠프는 자동 스폰 공급량에서 제외했다. 장비 엘리트 가족도 별도로 식별할 수 있다.
- `automaticSpawnGroupPopulation`은 자동 캠프의 한 그룹당 개체수를 합한 값이다. 모든 개체가 동시에 살아 있는 실측 상한은 **미확인**이다.
- `idealSpawnThroughputPerMinute`는 `Σ(그룹 개체수 × 60000 / 주기ms)`로 계산한 **장기 공급량 추정**이다. 초기 스폰, 가족의 최대 리젠 횟수, 잔존 개체 조건, 이동·처치 시간에 따른 제약을 별도로 적용해야 한다. 최초 1분의 처치 상한으로 바로 쓰면 차이가 난다.

일반 진행 662행은 모두 캠프가 연결됐다. 도전 행 중 34개는 추출된 `camps`가 빈 배열이므로 스폰 계산을 **미확인**으로 취급한다. 스테이지별 실측 처치량은 포함하지 않는다.

## 추가 경험치의 경로

능력치 코드는 `BonusExpPercent`, 비율 분모는 1000이다. `bonuses.sources`에 해당 스탯이나 `AddedExpRate`가 들어간 행을 모았고, 랭킹 보상은 `sourceLinks`, `rankingRewardTables`와 함께 조회한다.

| 출처 | 클라이언트 수치 |
| --- | --- |
| 스페셜 회원권 | `MembershipBonusTable.BONUS_MEMBERSHIP_MAPLE_1`, `AddedExpRate=100`, +10% |
| 프리미엄 회원권 | `BONUS_MEMBERSHIP_MAPLE_2`, `AddedExpRate=100`, +10% |
| 광고 제거 | `BONUS_REMOVE_AD`, `AddedExpRate=50`, +5% |
| 길드 멤버 스킬 102 | 1~3레벨 `BonusExpPercent=10,30,50`, +1%, +3%, +5% |
| 아레나 랭킹 부스터 | LV3~5가 +5%, +10%, +15%. LV1~2에는 경험치 스탯 없음 |
| 길드 대항전 랭킹 부스터 | `BOOSTER_RANKING_GUILDLEAGUE_LV1~5`, +5%, +7%, +10%, +13%, +16% |
| 길드 수련장 랭킹 부스터 | `BOOSTER_RANKING_GUILDTRAINING_LV1~5`, +5%, +7%, +10%, +13%, +16% |
| 길드 대항전 대전 부스터 | `GUILDLEAGUEVERSUS` 원본의 두 행에 +7%, +16%. 월드 랭킹 부스터도 별도로 존재 |
| 어빌리티 | Grade5 raw 50~80, Grade6 raw 90~150. 범위·OptionStep 원문 보존 |
| 여정 | `JourneyOptionTable` 21행, `JourneyAdditionalOptionTable`의 추가 옵션 25에 raw 70 |
| 코디·훈장·의자 | 보유 `CollectionStats` 경로 존재. `CostumeStatMaxTable`의 경험치 상한 raw 250도 보존 |
| 쿠폰·부스터 | `BoosterTable`에 경험치 경로 81행. 지속시간·그룹·조건·서버 종료시각 플래그 보존 |
| 이벤트 | `GameEventStatRewardLevelTable`에 경험치 28행. `GroupChallengeTierTable`의 추가 경험치 보너스도 존재 |

장비·유물·동료에 대해 검색한 표의 직접 경험치 스탯 토큰이 없었던 표 목록은 `absentStatSources`에 있다. 이 검색 결과만으로 간접 효과의 모든 경로를 배제할 수는 없다.

`MonsterKillManager.UpdateKillStatChangedAsync`에는 스탯과 별도 추가 보너스를 더하는 경로가 있다(`0x8349741`). 따라서 출처마다 독립 곱연산이라고 가정하면 차이가 생긴다. 같은 `BoosterGroupIndex`에서 교체·중복 제한을 먼저 처리해야 한다. **최종 지급량에서의 보너스 산식, 버닝 배율과의 적용 순서, 정수 절사 위치는 미확인**이다. 서버로 전달하는 `KillStatInfo`에는 `BonusExpPercentStat`과 `ExceptBurningFieldBonusExpPercentStat`가 별도로 존재한다.

## 오프라인 보상

`OfflineRewardTable`의 직접 수치는 최소 누적 300초, 기본 최대 86400초, `OfflineKillCountPerSecond=0.9`다. 분당 환산은 **54마리**다. 스페셜 회원권에는 `AddedOfflineMaxHours=12`가 있으므로 기본 한도와 더하면 36시간이 된다. 프리미엄에는 `ActivateOfflineBonus`, `IgnoreWeeklyOfflineRewardTimeLimit`가 있다.

`OfflineBonusRewardRate=700`도 존재한다. 유료 추가 보상과 프리미엄 자동 수령의 정확한 관계 및 실제 곱셈 순서는 **미확인**이다. 최고 클리어·마지막 사냥터 중 무엇을 기준으로 하는지, 쿠폰·스탯·회원권 보너스를 어느 시점의 값으로 적용하는지도 **미확인**이다.

클라이언트 `OfflineRewardContent.GetAddHeroExp`는 서버의 `RewardResult`에서 `HeroExpResult.AddAmount`를 읽는다. 그러므로 `KillExp × 초 × 0.9 × 보너스`는 현재 자료에서 **추정 모델**이다. 서버 지급 공식으로 확정할 근거는 확보하지 못했다.

## 버닝필드

`BoosterTable`의 2004·2005는 **600초** 지속이다. `BurningFieldTable`은 최대 몬스터 수 10, 최초 생성 시간 15000ms, 생성 주기 15000ms, 스폰 시간 가감 범위 -1000~1000ms다. 몬스터는 70000001이다.

`BurningFieldDungeonTable` 612개 스테이지에 `ExpRatio`가 있다. 예를 들어 1-1은 **7000, 기본 경험치의 7배**에 해당하는 원값이다. 나머지 스테이지도 JSON에서 해당 행을 조회한다. 보너스를 포함한 최종 서버 지급의 연산 순서는 **미확인**이다.

10마리 × 600초 / 15초 = **약 400마리**는 공급량 추정이다. 첫 스폰, 스폰 시간 변화, 마지막 시점 및 실제 처치가 영향을 준다. 일반 아이템 2004에는 일일 제한 필드가 없다. 이벤트 무료 2005에는 `Daily`와 `3 + (레벨>=60) + (레벨>=80) + (레벨>=100)` 조건이 있다. 60 미만 3회, 60~79는 4회, 80~99는 5회, 100 이상 6회다. 해당 행의 `RequireGameEventIndex=89`를 확인해야 한다. 현재 활성 여부는 **미확인**이다.

## 경험치 던전과 파티 퀘스트

경험치 던전은 `ChapterIndex=1001`, **160단계**다. `ClearReward`와 `SweepReward`를 `RewardTable`로 연결해 `ITEM_EXP.AmountHolder`를 보존했다. 1단계 소탕 기본값은 **50,000**, 160단계는 **53,753,921,502,172,300**이다. 단계별 고정 기본 보상이며 원문에 캐릭터 레벨 참조 식은 없다. `FirstReward`는 따로 조회한다. 추가 경험치·회원권 보너스가 이 아이템 변환에 적용되는지는 **미확인**이다.

`StaminaTable.TICKET_DUNGEON_EXP`는 초기 3개, 매일 3개 충전, 보유 상한 10개다. 입장·소탕 비용은 각각 1개다. 추가 획득·이벤트 지급은 별도다.

파티 퀘스트는 `Raid`의 던전 16행에 일반 클리어와 제한 클리어 보상 참조를 보존했다. `RaidTable`, `RaidDungeonTable`에 종류·난이도·권장 레벨이 있다. 경험치가 직접 `ITEM_EXP`인 경우 `clearExpItems`, `limitedClearExpItems`로 조회한다. 종류별 하루 제한 및 보상 그룹을 거치는 경험치의 최종 확정량은 **미확인**이다.

## 계산기 적용 시 남은 검증

- 사냥 경험치는 직접 추출한 `KillExp`와 실제 분당 처치량을 결합할 수 있다. 몬스터 레벨차, 최종 보너스·절사는 설정 또는 미확인 상태를 유지한다.
- 오프라인은 기준 스테이지·보너스 적용·배율을 확인하기 전까지 추정 결과로 표시한다.
- 경험치 던전은 단계별 고정 기본 보상과 추가 보너스 적용 여부를 구분한다.
- `GameEventBurningTable`에는 100레벨까지 추가 1레벨의 버닝 이벤트가 있다. 경험치 배율 이벤트와 구분해 읽는다. 경험치 부스터·시즌 훈장·이벤트 스탯은 JSON에 보존했다. 현재 이벤트 활성과 서버 덮어쓰기 값은 미확인이다.
