# 사냥·일반 도전·성장 던전·월드보스 시뮬 입력

PC 1.19.0 · 테이블 133 · 2026-12-16. [스테이지·몬스터](../src/data/content-monsters.json)와 [16직업 범위·투사체](multi-target-119.json)를 함께 사용한다. [이전 자료](content-sim-119.md)의 일반 도전 미확인 값과 22·35·36장 누락은 이 문서가 갱신한다. 챕터 최종 보스는 기존 chapter-bosses.json을 유지한다.

## 가장 먼저 반영할 규칙

**경험치 던전은 22초에서 시작한다.** 90020의 사망 패시브 14가 발동할 때마다 4,000ms를 더한다. 두 번 발동하면 30초다. 5마리를 모두 잡았다고 가정할 때 42초이며 실제로 다섯 번 발동한다는 보장은 없다. SkillTable 14의 OnDie → ModBattleTime[4000] → ModBattleTime.OnBegin 0x71AB9A0 → 0x71ABA09 → ClearConditionManager.AddTimeLimitMs 0x6EE65D0에서 남은 시간 관리 필드에 직접 더한다. 같은 작업열에 MoveSpeedUp과 AttackSpeedUp 각 2중첩, 10초가 있다. StateTable의 두 최대 중첩은 각 10이다. 전투 종료와 같은 틱의 가산 우선순위는 미확인이다.

**MinMonsterCount 20은 상한이 아니다.** 상대 시각 캠프는 생존 수가 20 미만이면 다음 캠프의 예약 시각이 오기 전에도 생성을 시도한다. 스폰부터 처치 시각, 시간 연장까지 한 루프에서 계산해야 한다.

## 데이터 연결

|키|범위|행 수|
|---|---|---:|
|hunt|1~50장 사냥|612|
|rush|최종 보스 제외 일반 도전|562|
|growth|1000~1004, 각 1~160|800|
|worldBoss|3000-1~3000-20|20|

DungeonTable의 ChapterIndex-DungeonIndex로 찾는다. 같은 32-2라도 hunt와 rush가 다르다. 다음 예시의 i는 **배열 위치**다. CampIndex를 배열 위치로 쓰면 한 칸 밀린다.

```js
const stage = data.growth["1001-1"]
const camps = data.maps[stage.map].Camps.map((camp, i) => {
  const family = data.families[stage.familyIds[i]]
  if (!family || family.NoAutoSpawn) return null
  return {
    camp, family, initMs: camp.InitTimeMs ?? 0,
    coolMs: stage.effectiveCoolTimeMs[i],
    monsters: family.Monster.map(m => ({
      ...m, stats: data.monsters[m.CreatureIndex + ":" + m.TierIndex],
      creature: data.creatures[m.CreatureIndex]
    }))
  }
}).filter(Boolean)
```

- MapDefine의 Camps 순으로 DungeonTable.OverrideFamilyIndex[CampIndex].Value를 우선 연결하고 맵 FamilyIndex로 보충했다. CoolTimeMs는 맵 기본값, CampFamilyTable.OverrideCoolTimeMs는 덮어쓰기, effectiveCoolTimeMs는 적용값이다. familyIds가 null이면 두 곳 모두 배정이 없다. 1-2·1-3·2-2·2-3 도전에만 있다. 추정 몬스터를 채우지 않았다.
- SpawnCount만큼 독립 개체를 만든다. IsBoss, ExtraSkill, ScaleM은 가족 안의 Monster 항목에 있다. autoFirstCycleCount는 자동 캠프별 한 번씩의 편성 합계다. 시각 0의 생존 수나 엔진의 강제 상한으로 쓰지 않는다. bossCampIndices는 CampIndex 목록이다. maps에 시작점·발판·캠프 좌표와 SpreadMm을 보존했다.
- creatures의 BaseAttack·ActiveSkills와 가족 ExtraSkill, 던전 DungeonPassiveSkillIndices를 skills에 연결한다. NextSkillIndex 및 작업으로 연결되는 하위 스킬과 투사체도 포함한다. states는 StateTable, monsterDefines는 MonsterDefineTable이다. 보상은 ClearReward·SweepReward·FirstReward → rewards[id].Rewards를 각각 읽는다. 큰 수는 AmountHolder를 우선한다.
- 9,047개 가족과 7,351개 몬스터·등급 조합이다. 각 스탯은 CreatureStatTable.Stat × MonsterTierTable.StatRatio / 1000으로 계산했다. hp는 정밀도 보존용 10진 문자열이며 소수도 있다. 방어는 Defence, 회피는 AvoidChance다. 런타임의 최종 소수 처리는 미확인이다. 기존 최종 보스 50곳 HP·방어·회피 150개를 상대 오차 1e-14 이내로 대조했다. 월드보스의 미기재 이동속도는 미확인이다.
- BattleCreature.Level은 일반 캠프에서 **1**이다. 0x6D97D8A에서 r9d=1 → 0x6D97D90 BattleField.AddCreature → 0x7796CA3, 0x7797258에서 +0x160에 저장 → get_Level 0x6EECE90. TierIndex는 스탯 배율 조회용이다. 화면 표시 레벨과는 구분한다.
- ApplyDungeonDefineValue 0x74B0950, 0x74B0A11 → CalcDungeonBattleDefineDamage 0x7EC5F80은 한쪽 레벨만 읽는다. GraphIndex가 양수이면 0x7EC6004~15에서 DamageLevelFactorTable 계수 / 100000을 곱한다. 이번 대상 BattleDefineCode 전부에 해당 그래프 설정이 없다. 별도 레벨 차 피해 보정은 미확인이다. leveling.json의 levelGapExpCorrection도 미확인으로 되어 있다. 경험치 표를 피해에 적용할 근거가 없다.

## 스폰과 사냥

BattleField.Start 0x7795AD3~D8에서 초기 생성을 호출한다. CampManager.UpdateCampSpawn 0x6D9CF10은 절대 시각 후 상대 시각 순이다. 아래 시간은 생성 가능 시각이고 공격 가능 시각은 별도다.

1. 사냥 자동 캠프는 AbsoluteCoolTime이 켜져 있다. 0x6D9DE24~2B에서 기존 개체가 살아 있으면 건너뛴다. 0x6D9DE63~EC1에서 주기가 양수이고 t=init 또는 t>init이며 (t+offset) % cool=0일 때 검사한다. 32-1은 자동 68곳, 맵 90초 → 34초다. 전부 제때 비우면 첫 60초에 0·34초 합계 136회 기회, 장기 평균 120회/분이다. 34초에 살아 있으면 다음 기회는 68초다. NoAutoSpawn은 제외한다.
2. 상대 시각은 GetFirstRelativeSpawnableCamp 0x6D9E260에서 그룹·최대 횟수·생존·차단을 검사하고 가장 먼저 가능한 후보를 고른다. 0x6D9E450~4DC에서 첫 회 InitTimeMs, 일반 재생성은 전멸 시각(+0xF8) + 주기다. 별도 +0x100 분기는 +0x108 기준이다. 주기 0을 매 틱 재생성으로 해석하지 않는다.
3. 0x6D9E119~132에서 메인 시간이 후보 시각 이상이거나 최소 수 미달이면 SpawnImmediately로 간다. 0x7795AD3과 0x6D9CC82의 일반 호출은 플래그 0이므로 한 호출에 최대 **3개 캠프**다(0x6D9E022~2F, 0x6D9E060). 개체 세 마리 제한과 다르다. 0x6D9DD72~8B 및 0x6D9E0EA~FF에서 양수인 MaxMonsterCount는 생존 수가 이를 초과할 때, MaxAccMonsterCount는 누적 수가 이상일 때 생성을 막는다. 필드 생략은 0마리 제한이 아니다.

## 성장 던전

|키|콘텐츠|목표|기본 시간|자동 편성 합계|
|---|---|---|---:|---:|
|1000|무기|보스 1|22초|1|
|1001|경험치|20~35 처치|22초 + 연장|55|
|1002|장비|75~120 처치|30·32·34·37·40초|94|
|1003|강화|보스 1|25초|1|
|1004|용사의 수련장|보스 1|50초|108|

- 1001의 AntCave_Exp 맵은 일반 50곳(초기 0, 기본 90초 → 25초), 특수 5곳(초기 5초, 90초 유지)이다. 54번에는 CampGroupIndex 40이 있다. 예약 시각에 50마리가 동시에 나오는 것으로 처리하지 않는다. 1단계의 70010·20160·30090은 각각 20·15·15마리, HP 800·880·1040, 방어 300, 회피 8이다. 90020은 HP 640, 방어 300, 회피 10이다. 소탕 보상은 1단계 50,000 EXP, 160단계 53,753,921,502,172,300 EXP다.
- 1002는 1단계 맵 주기 10초다. 스킬 31이 RunSpeedMms +500 및 32를 부여한다. 32는 140030 처치 시 반경 3,300mm의 GetDamageByMaxHpR와 3초 지연 SpawnCamp 10을 실행한다. 자연 재생성만으로 계산하면 누락된다.
- 1004는 보스 타이머 30초, MinMonsterCount 10이다. 23은 처치 시 ModStatR Attack 20, RunSpeedMms 10을 60초 부여한다. 보스의 20은 시작 시 자신을 제외한 RemoveCreature와 BlockCampSpawn 100초를 건다. 최소 수 예외와 보스 타이머가 충돌할 때 실제 조기 등장 여부는 미확인이다.

## 챕터 일반 도전

모두 RushDefence, Values [1], 60초다. 0x6EE5160 → IsUserWin 0x6EE5240에서 모든 캠프 전멸 또는 추가 생성 불가이면서 생존 수 0이면 승리다. IncDefenceMissCount 0x6EE506E~7C는 양수 실패 기준에 도달하면 실패 처리한다. Values의 1을 보스 1킬로 해석하지 않는다. 누적 상한과 편성 합이 같은 곳은 8곳뿐이다. 530곳은 상한보다 2마리, 24곳은 1마리 적다.

1·2장의 8곳에는 보스가 없고 나머지 554곳의 보스 예약은 19초다. 확장자가 생략된 맵 6개에 .json을 붙여 34곳의 연결을 복구했다. 22-2·35-2·36-2의 20번 캠프는 각각 가족 10220029·10350029·10360029다.

32-2의 가족 10320029 → 320020:10320029는 HP 3,623,457,401,472,820, 방어 5,740, 회피 286이다. 기본 공격 1은 계수 raw 1000, 틱 300ms, 쿨 1초, 초기 쿨 2~4초다. 추가 26은 DebuffResist +40이다. 최종 보스의 CC 면역을 자동 부여하지 않는다.

## 다중 대상·이동

multi-target-119.json의 jobs[job].skills[id]에 기존 직업별 raw에서 추린 탐색·틱·판정 정보를 넣었다. operations의 키는 기존 작업 인덱스다. modifiers는 관련 값 이름이 등장하는 [스킬 id, 작업 번호, 작업 원문] 참조 목록이다. 원래 마스터리의 습득 조건을 확인한 후 한 번만 적용한다.

- 기본 RunSpeedMms는 CreatureStatTable 1~16 모두 2,000이다. 이동 버프는 별도다. 자동 탐색 0x73013CB~E4 → FindNearestEnemy 0x6EEC5C0 → 0x6EEC87D GetNearScore 0x78E3D30은 크기가 반영된 좌표에서 |dx| + trunc(1.25 × |dy|)가 작은 적을 선호한다. 동점은 먼저 순회한 후보를 유지한다. 사각 영역 작업 0x72FB583은 높이 가중치 없이 |dx|+|dy|를 쓴다. [대상 선택 근거](guild-content.md) 참고.
- UpdateAutoMoveWhileUsingSkill 0x730A710은 0x730A89E·0x730A8B9에서 CanAutoMoveWhileUse와 CanMoveWhileUse 둘 다 확인한다. 생존·사거리 검사 후 0x730AD03 MoveToward로 간다. 자동 이동 플래그는 74020·74021·144020에서 확인했다. 수동 이동 허용만으로 자동 이동 중 공격을 보장하지 않는다.
- 훅 봄버 114010은 탐색 TargetCount 1, MaxRangeMm [4400,4400,2100,800]이다. 피해 작업 1의 RectAreaMm [4800,500,2200,900], MaxHitCount 6, 대상당 5타를 분리한다. 0x72EF59A~5DD에서 작업 보정, 0x72EF6A5~728에서 기본 공격과 대체 스킬에 BaseAttackMaxHitCount를 정수화해 더한다.
- 틱 투사체는 0x7A627AC~822에서 영역·적대성·사망·상태·타격 가능 여부로 후보를 거른다. MaxApplyCount가 양수이면 개체별 누적 적용 수가 그 값 이상인 대상을 제거한다(0x7A62254, 0x7A62827, 0x7A62A0D~6E). 54040의 1은 같은 대상 재적용 제한이다. 이어 0x7A6285E~88B에서 양수 MaxTargetCount로 한 번에 선택할 수를 제한한다. 114090은 1초 주기, 5초 수명, 최대 9대상이다. 이동하는 동안 다른 대상에게도 적용 가능하다. 모든 투사체에 동일한 관통 규칙을 부여하지 않는다. 접촉형 0x7A60700과 [튕김형](combat-share-and-lifetime.md)은 별도다.

## 월드보스

WorldBossTable 1 → 챕터 3000, WorldBossLevelTable 1~20 → WorldBossDungeonIndex로 연결했다. 전부 1008이고 티어는 3000001~3000020이다. 1~2단계 37초, 3~20단계 75초다. 1단계 HP 200,000, 방어 1,500, 회피 15다. **20단계만 InfiniteBossHp=true**다. 20단계의 표 HP 328,239,843,750,000,000을 처치 기준으로 쓰지 않는다. 방어 62,100, 회피 243이다.

- 전 단계의 DungeonFlag는 BossDamageMeter, ScoreMultiplyPercentage는 100이다. PreProcessBattleEndAsync 0x782EBA9~EBFB는 던전과 전투 캐시를 넘기고 별도 점수 키는 null이다. 0x7BB3043 → GetDungeonScoreSource 0x7BB3A90에서 보스 피해 계량값을 읽고 KillScore 플래그는 꺼져 있다. 0x7BB32BE에서 DungeonData.ScoreCalculateType(+0x198, getter 0x7FE9610)으로 대체하지만 20행 모두 미기재이고 BossScoreCalculationTable에도 WorldBoss 단계가 없다. 0x7BB4333~433F → 0x7BB524C에서 빈 보정표면 입력을 반환한다. 따라서 이 경로의 클라이언트 점수는 BossDamageMeter 그대로다. 계량값 1,000,000이면 1,000,000이다. 전 단계가 100%여서 별도 배율 적용 순서나 서버 반올림은 미확인이다.
- GetSelectableWorldBossLevelExt 0x7E67230, 0x7E67388~AB에서 DamagedBossHpRate ≥ 1000이고 최대 미만이면 다음 단계를 선택할 수 있다. 종료창 다음 단계 버튼 0x782CF49~F8E → 0x782D08F~D0B7 → EnterDungeonAsync의 0x7828B1B에서 새 입장을 구성한다. 같은 전투에 다음 단계 HP를 이어 붙이지 않는다.
- ActiveSkills는 9100800·9100840이다. NextSkillIndex는 9100800 → 9100840 → 9100810 → 9100820 → 9100830 → 9100831이다. 이 연결은 실제 고정 타임라인을 뜻하지 않는다. 9100840은 초기 6~8.9초, 쿨 35초, 2초 틱에 DefenceUp·AttackUp 15초 및 AttackDown 20초다. 9100820은 플랫폼 판정 9100821을 예약한다. 9100830에는 3.5초 Untargetable 및 적중 연계 5초 기절이 있다. 9100831은 BossDown 10초에 Weakness 150과 연동 DefencePower −700이다. 같은 작업의 AttackSpeed 1000은 10단계 미만, MpRegen 20은 무한 HP가 아닐 때라는 조건을 유지했다. 대상 생략 작업의 수혜자는 미확인이다.
- 가족 추가 3은 ImmuneCcBossNoIcon, 12는 1.5초 간격 AttackPower +10이다. 단순히 비활동 허수아비로 놓으면 패턴 손실을 반영할 수 없다.

## 검증 범위와 미확인

설치본 tables_assets_all.bundle SHA-256은 024a56396a7809f293f61d671bd4f78133683b2f327a9952cb4cc8e2a6b2911f다. 표 본문과 .line 인덱스 행 수를 비교했다. unreleased.json의 skills·stages 제외 목록은 모두 비어 있었다. 라이브 공개 여부를 별도로 보증하지 않는다.

실제 이동 경로·점프·스폰 좌표 난수·첫 공격 시각, 특수 캠프 그룹 충돌 순서, 스탯 최종 절사, 추가 레벨 차 보정, 서버 초과 피해·점수 정산은 미확인이다. 이 자료는 시뮬 입력이며 실측 클리어 시간이나 분당 처치 수 결과는 포함하지 않는다.

