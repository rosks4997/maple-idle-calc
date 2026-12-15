# 신궁 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/marksman-combat.json) · [MP JSON](../src/data/marksman-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 8. 주스탯 DEX, 부스탯 STR. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **DEX + STR/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10001, 차수별 대체 공격 81010, 82010, 83010, 84010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10001으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.Marksman.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 80285는 84020을 84021로 교체한다. 38000 × 1타에 Sniping 표식이 연결되고 84022는 84021 공격이며 표식이 있을 때 57000 × 1타 후 표식을 지운다. 84050은 84010·84020·84021의 공격에서 15%로 발동한다. 80295가 op1을 끄고 op2를 켜므로 7500 × 2타에서 3타로 바뀐다.
- 83070은 버프가 없을 때 OnHit 40회에 최종뎀 120을 5초 부여하고 초기화한다. 83020 프리져는 30초간 1500ms마다 83021을 예약한다. 83050은 최대 MP 비례 raw 100 회복이다. 83040은 위치 저장 후 83042로 교체된다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|83020|83020|83021|—|30000|1500, 1500|—|3|
|84040|84040|84041|—|25000|1500, 1500|—|10|
|84041|84040|84042|—|25000|25000, 25000|—|—|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|82060|OnAttack|250|—|—|
|82080|OnAttack|250|—|—|
|83070|OnHit|1000|—|$CreatureStateCount(FiredCreature;83070_2) == 0|
|84022|OnAttack|1000|—|$Trigger.SkillIndex == 84021 && $CreatureStateCount(TargetCreature;Sniping) > 0|
|84050|OnAttack|150|—|$Trigger.SkillIndex == 84010 &#124;&#124; $Trigger.SkillIndex == 84020 &#124;&#124; $Trigger.SkillIndex == 84021|
|84070|OnTimer|1000|15000, 15000|—|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10001.1|GetDamageR|500|—|— / —|— / —|— / — / 50|Enemy / $CreatureFinalStat(FiredCreature;BaseAttackMaxHitCount) + 1|—|
|81010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 100|Myself / 3|—|
|81020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|81030.1|ModStat|CriticalChance, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|81040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|81040.2|ModStatR|RunSpeedMms, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|82010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / 70|Myself / 5|—|
|82020.1|GetDamageR|2500, None, 1|0, 12|— / —|— / —|— / — / 100|Enemy / 1|—|
|82020.2|DashFromMyself|-1000, 300, 500|—|— / —|— / —|— / — / —|Myself / 1|—|
|82020.3|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1, Disabled|
|82030.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|82040.1|ModStatR|Attack, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|82050.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|82060.1|GetDamageR|350, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|82070.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|82080.1|CreateShieldByMaxHpR|150|0, 22|Shield / 1|5000 / —|— / — / —|Myself / 1|—|
|83010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / 60|Myself / 6|—|
|83020.1|CreateProjectile|83020|—|— / —|— / —|— / — / —|Myself / 1|—|
|83021.1|GetDamageR|3000, None, 1|0, 12|— / —|— / —|— / 500 / —|Enemy / 1|—|
|83021.2|Frozen|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1|
|83030.1|GetDamageR|4500, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 10|—|
|83030.2|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1, Disabled|
|83040.1|UseSkill|83041|—|— / —|— / —|— / — / —|Myself / 1|—|
|83041.1|ModStatR|Attack, 250|1, 22|BoltFlow_Buff / 1|30000 / —|— / — / —|Myself / 1|—|
|83041.2|SaveWarpSpot|—|—|BoltFlow_Spot / 1|30000 / —|— / — / —|Myself / 1|—|
|83041.3|ChangeSkill|83040, 83042|—|BoltFlow_Change / 1|30000 / —|— / — / —|Myself / 1|—|
|83042.1|LoadWarpSpot|—|—|— / —|— / —|— / — / —|Myself / 1|—|
|83042.2|ClearState|BoltFlow_Spot, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|83042.3|ClearState|BoltFlow_Buff, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|83042.4|ClearState|BoltFlow_Change, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|83042.5|ModCoolTime|83040, (1000 - $CreatureSkillCoolTime(FiredCreature;83040))|—|— / —|— / —|— / — / —|Myself / 1|$CreatureSkillCoolTime(FiredCreature;83040) <= 1000|
|83050.1|Cleanse|—|—|— / —|— / —|— / — / —|Myself / 1|—|
|83050.2|GetHealByMaxHpR|100|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|83050.3|GetMpR|100|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|83050.4|State|—|—|PainKiller / 1|3000 / —|— / — / —|Myself / 1|Disabled|
|83060.1|ModStatR|Defence, -50|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|83060.2|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|83070.1|State|—|—|83070 / 40|60000 / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,83070) < 40|
|83070.2|ModStat|FinalDamage, 120|1, 22|83070_2 / 1|5000 / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,83070) >= 40|
|83070.3|ClearState|83070|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,83070) >= 40|
|83080.1|ModStatR|Attack, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|83080.2|ModStatR|Attack, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureEnemyCount(false) == 1|
|84010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / 50|Myself / 6|—|
|84020.1|GetDamageR|38000, None, 1|0, 12|— / —|— / —|— / — / 50|Enemy / 1|—|
|84021.1|GetDamageR|38000, None, 1|0, 12|— / —|— / —|— / — / 50|Enemy / 1|—|
|84021.2|State|—|—|Sniping / 1|99999999 / —|— / — / —|Parent / 1|P1, $CreatureStateCount(TargetCreature;Sniping) == 0|
|84022.1|GetDamageR|57000, None, 1|0, 12|— / —|— / —|— / 600 / —|TriggerTarget / 1|—|
|84022.2|ClearState|Sniping|—|— / —|— / —|— / — / —|Parent / 1|P1|
|84030.1|ClearState|SharpEyes|—|— / —|— / —|400 / — / —|Myself / 1|—|
|84030.2|ClearState|SharpEyes_Self|—|— / —|— / —|— / — / —|Parent / 1|P1|
|84030.3|ModStat|CriticalPower, $CreatureFinalStat(UsedCreature;CriticalPower) * 200 / 1000|—|SharpEyes / 1|18000 / —|500 / — / —|Myself / 1|ExcludeTarget|
|84030.4|ModStat|CriticalPower, $CreatureFinalStat(UsedCreature;CriticalPower) * 200 / 1000|—|SharpEyes / 1|18000 / —|600 / — / —|Myself / 1|—|
|84030.5|ModStat|CriticalPower, 400|1, 21|SharpEyes_Self / 1|99999999 / —|100 / — / —|Parent / 1|P4, WatchCondition, ExpireOnConditionFail, $CreatureStateCount(TargetCreature;SharpEyes) > 0|
|84040.1|CreateProjectile|84040|—|— / —|— / —|— / 1200 / —|FiredTargetPlatform / 1|SyncQueueDelayBySkillSpeed, CanUseToDeadTarget|
|84040.2|State|—|—|ArrowIllusion_Bind / 1|3000 / —|— / 800 / —|FiredTargetPlatform / 1|SyncQueueDelayBySkillSpeed|
|84040.3|CreateProjectile|84041|—|— / —|— / —|— / 1200 / —|FiredTargetPlatform / 1|Disabled, SyncQueueDelayBySkillSpeed, CanUseToDeadTarget|
|84041.1|GetDamageR|14000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|84042.1|State|—|—|ArrowIllusion_Bind / 1|3000 / —|— / — / —|Enemy / 1|—|
|84050.1|GetDamageR|7500, None, 2|0, 21|— / —|— / —|— / 100 / —|TriggerTarget / 3|—|
|84050.2|GetDamageR|7500, None, 3|0, 21|— / —|— / —|— / 100 / —|TriggerTarget / 5|Disabled|
|84060.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84060.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84070.1|ModStat|AvoidChance, 15|1, 22|IllusionStep / 1|9000 / —|— / — / —|Myself / 1|—|
|84070.2|ModStat|Toughness, 100|1, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|84070.3|ModStatR|Attack, 300|1, 22|— / —|— / —|— / — / —|Myself / 1|W1, Disabled|
|84071.1|ModStatR|Attack, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureStateCount(FiredCreature;IllusionStep) == 0|
|84080.1|ModSkillStat|82060, 1, FinalDamage, 5000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84090.1|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84090.2|ModStat|FinalDamage, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureEnemyCount(false) == 1|
|84100.1|ModSkillStat|83030, 1, FinalDamage, 250|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84100.2|ModSkillStat|83021, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|84100.3|ModSkillStat|82020, 1, FinalDamage, 1000|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10001|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|81010|애로우 블로우|—|시전|15|—|1000|500|260×2 F21|
|81020|더블 점프|미션 518|OnStart|0|—|—|—|—|
|81030|크리티컬 샷|15|OnStart|0|—|—|—|—|
|81040|아처 마스터리|10|OnStart|0|—|—|—|—|
|82010|피어싱|30|시전|25|—|1000|400|400×3 F21|
|82020|리트리트 샷|35|시전|50|19000|1000|100,600,700,800|2500×1 F12|
|82030|크로스보우 액셀레이션|33|OnStart|0|—|—|—|—|
|82040|소울 애로우 : 석궁|45|OnStart|0|—|—|—|—|
|82050|크로스보우 마스터리|43|OnStart|0|—|—|—|—|
|82060|파이널 어택 : 석궁|50|OnAttack|0|—|—|—|350×1 F21|
|82070|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|82080|데미지 리버싱|40|OnAttack|0|10000|—|—|—|
|83010|피어싱 II|60|시전|50|—|1000|400|800×5 F21|
|83020|프리져|69|시전|90|60000|1000|600|—|
|83021|프리져 연계 83021|—|연계|0|—|—|—|3000×1 F12|
|83030|볼트 스위프트|63|시전|55|21000|1000|600|4500×3 F12|
|83040|볼트 플로우|60|시전|30|10000|600|500|—|
|83041|볼트 플로우 연계 83041|—|연계|0|—|—|—|—|
|83042|볼트 플로우 연계 83042|—|시전|0|—|100|0|—|
|83050|페인 킬러|66|시전|30|25000|1000|600|—|
|83060|익스트림 아쳐리 : 석궁|75|OnStart|0|—|—|—|—|
|83070|모탈 블로우|72|OnHit|0|—|—|—|—|
|83080|마크맨쉽|74|OnStart|0|—|—|—|—|
|84010|인핸스 피어싱|100|시전|130|—|1000|500|2900×5 F21|
|84020|스나이핑|103|시전|150|12000|1000|500|38000×1 F12|
|84021|스나이핑 연계 84021|—|시전|150|12000|1000|500|38000×1 F12|
|84022|스나이핑 연계 84022|—|OnAttack|0|—|—|—|57000×1 F12|
|84030|샤프 아이즈|115|시전|120|35000|600|0|—|
|84040|애로우 일루전|110|시전|160|45000|1200|0|—|
|84041|애로우 일루전 연계 84041|—|연계|0|—|—|—|14000×1 F12|
|84042|애로우 일루전 연계 84042|—|연계|0|—|—|—|—|
|84050|어디셔널 볼트|107|OnAttack|0|100|—|—|7500×2 F21, 7500×3 F21 해금 필요|
|84060|크로스보우 엑스퍼트|120|OnStart|0|—|—|—|—|
|84070|일루전 스탭|117|OnTimer|0|—|—|—|—|
|84071|일루전 스탭 연계 84071|—|OnStart|0|—|—|—|—|
|84080|어드밴스드 파이널 어택|105|OnStart|0|—|—|—|—|
|84090|라스트맨 스탠딩|125|OnStart|0|—|—|—|—|
|84100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 84010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 84010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 80015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 80025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 80055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 80065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 80115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 80125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 80175|StatData|SkillPower|150|—|150|
|시작 상시|80045 / 80045|ModStat|CriticalChance|50|—|50|
|시작 상시|81030 / —|ModStat|CriticalChance|50|22|68|
|시작 상시|81040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|81040 / —|ModStatR|RunSpeedMms|100|22|136|
|시작 상시|82030 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|82040 / —|ModStatR|Attack|120|22|163|
|시작 상시|82050 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|82070 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|83060 / —|ModStatR|Defence|-50|—|-50|
|시작 상시|83060 / —|ModStat|FinalDamage|150|22|204|
|시작 상시|83080 / —|ModStatR|Attack|100|22|136|
|시작 조건·재계산|83080 / —|ModStatR|Attack|100|22|136|
|시작 상시|84060 / —|ModStat|SkillPower|150|22|204|
|시작 상시|84060 / —|ModStat|MaxDamageRatio|300|22|408|
|시작 조건·재계산|84071 / —|ModStatR|Attack|150|22|204|
|시작 상시|84090 / —|ModStat|FinalDamage|150|22|204|
|시작 조건·재계산|84090 / —|ModStat|FinalDamage|50|22|68|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|80010|81010|80010|81010 op1 GiveDamagePower1 +15%|
|14|80015|—|—|직접 MainStat +30|
|15|80020|81010|80020|81010 op1 대상 수 +1|
|17|80025|—|—|직접 CriticalChance +50|
|19|80030|81010|80030|81010 op1 GiveDamagePower1 +20%|
|21|80035|81040|80035|81040 op1 ModStat Values[1] +50|
|22|80040|81010|80040|81010 op1 대상 수 +1|
|24|80045|81030|80045|ModStat CriticalChance 50|
|26|80050|81010|80050|81010 op1 GiveDamagePower1 +20%|
|28|80055|—|—|직접 BaseAttackPower +150|
|32|80060|82010|80060|82010 op1 GiveDamagePower1 +15%|
|34|80065|—|—|직접 HitChance +5|
|37|80070|82010|80070|82010 op1 대상 수 +1|
|39|80075|82020|80075|82020 op1 GiveDamagePower1 +50%|
|42|80080|82010|80080|82010 op1 GiveDamagePower1 +20%|
|44|80085|82080|80085|82080 op0 DurationMs +100%|
|47|80090|82010|80090|82010 op1 AttackPowerToBoss +150|
|49|80095|82020|80095|82020 op3 활성화 Stun|
|52|80100|82010|80100|82010 op1 GiveDamagePower1 +20%|
|54|80105|82060|80105|82060 op1 GiveDamagePower1 +50%|
|56|80110|82010|80110|82010 op1 타수 +1|
|58|80115|—|—|직접 MaxDamageRatio +100|
|62|80120|83010|80120|83010 op1 GiveDamagePower1 +10%|
|64|80125|—|—|직접 BaseAttackMaxHitCount +1|
|66|80130|83010|80130|83010 op1 GiveDamagePower1 +11%|
|68|80135|83030|80135|83030 op1 GiveDamagePower1 +50%|
|71|80140|83010|80140|83010 op1 AttackPowerToBoss +100|
|73|80145|83050|80145|83050 op4 활성화 State|
|76|80150|83010|80150|83010 op1 GiveDamagePower1 +12%|
|78|80155|83020|80155|투사체 83020 MaxTargetCount 2 변화|
|80|80160|83010|80160|83010 op1 GiveDamagePower1 +13%|
|82|80165|83020|80165|83021 op1 GiveDamagePower1 +50%|
|84|80170|83010|80170|83010 op1 AttackPowerToBoss +100|
|86|80175|—|—|직접 SkillPower +150|
|88|80180|83010|80180|83010 op1 GiveDamagePower1 +14%|
|90|80185|83070|80185|83070 op2 DurationMs +5000|
|92|80190|83010|80190|83010 op1 GiveDamagePower1 +15%|
|94|80195|83020|80195|83021 op1 AttackPowerExcludeBoss +1000|
|96|80200|83010|80200|83010 op1 타수 +1|
|98|80205|83030|80205|83030 op2 활성화 Stun|
|102|80210|84010|80210|84010 op1 GiveDamagePower1 +10%|
|104|80215|83020|80215|83020 op0 SkillCoolTimeMs -40%|
|106|80220|84010|80220|84010 op1 GiveDamagePower1 +11%|
|108|80225|84020|80225|84020 op1 GiveDamagePower1 +50%, 84021 op1 GiveDamagePower1 +50%, 84022 op1 GiveDamagePower1 +50%|
|111|80230|84010|80230|84010 op1 AttackPowerToBoss +100|
|113|80235|84080|80235|84080 op1 ModSkillStat Values[3] +100%|
|116|80240|84010|80240|84010 op1 GiveDamagePower1 +12%|
|118|80245|84070|80265|84070 op3 활성화 ModStatR Attack,300|
|120|80250|84010|80250|84010 op1 GiveDamagePower1 +13%|
|122|80255|84050|80255|84050 op0 GiveDamagePower1 +50%|
|124|80260|84010|80260|84010 op1 AttackPowerToBoss +100|
|126|80265|84030|80245|84030 op0 DurationMs +50%|
|128|80270|84010|80270|84010 op1 GiveDamagePower1 +14%|
|130|80275|84040|80275|84040 op3 활성화 CreateProjectile 84041, 84041 op1 GiveDamagePower1 +50%|
|132|80280|84010|80280|84010 op1 GiveDamagePower1 +15%|
|134|80285|84020|80285|스킬 교체 84020 → 84021, 패시브 부여 84022|
|136|80290|84010|80290|84010 op1 타수 +1|
|138|80295|84050|80295|84050 op1 비활성화 GetDamageR 7500,None,2, 84050 op2 활성화 GetDamageR 7500,None,3|

## 공유판 공개 범위

[기존 점검 기준](unreleased.md)으로 로컬 테이블을 점검했다. [메키픽 스킬 레벨 계산기](https://www.mekipick.com/calculator/skill)의 ID별 한국어 이름을 사용했다. 수치·조건·해금은 클라이언트 테이블 133 기준이다.

|구분|제외 ID|근거|
|---|---|---|
|스킬|없음|HeroTable.IsCreatable 및 CreatureTable.IsOpen 참. 요구 레벨 최대 125, 기존 제외 목록과 교집합 없음|
|마스터리|없음|요구 레벨 12~138, HeroLevelTable 상한 140 이내. 효과 스킬 또는 직접 스탯 연결 확인|
|불확실|개별 서버 활성화|제외 근거를 찾지 못했다. 서버에서 모든 노드가 실제 개방됐는지는 미확인|

## 미확인

- 개별 서버 활성화와 허수아비 IsBoss·CC 설정
- 거리 지연 산식, 동시 작업 순서, 자동 슬롯 선택
- 투사체 수명과 피해가 같은 틱일 때의 경계 판정
- 동일 상태 중첩 산술과 다단 공격의 발동 추첨 단위
- 정보창 실측과 예상 패널의 초기 타이머 반영
- 추가 레벨 극단값과 표시 반올림
- 스나이핑 표식과 같은 공격의 OnAttack 판정 순서


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

83021의 Frozen 실패로 op1 피해를 취소하지 않는다. 80295는 84050 op1을 끄고 op2를 켠다. 83042가 저장 위치로 복귀하면서 BoltFlow_Buff와 교체 상태를 지우므로 공격력까지 계속 유지하지 않는다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ChangeSkill|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|
|ModSkillDisabled|지정 작업을 비활성으로 등록한다. 종료 시 등록을 제거한다. Parent와 Watch 및 상태 수명을 따른다.|0x71AEA30, 0x71AEB90, 0x71AEC3A, 0x71AEC60, 0x71AECAA|
|Frozen|Frozen은 CC다. ImmuneCcBossNoIcon이면 빙결은 실패하고 직접 피해는 남는다. Ice 카운터와 별개이며 자체 피해 배율은 없다.|0x71A8D20, 0x7610330, 0x76104C3, 0x76104D4|
|SaveWarpSpot|복귀 좌표만 저장하고 종료 시 지운다. 자체 딜은 없다. 함께 붙는 공격력과 복귀 시 제거 작업은 별개다.|0x71B3D90, 0x71B3DD5, 0x71B3DF0, 0x71B3E3A|
|ModCoolTime|작업이 실행될 때 대상의 진행 중인 쿨 레코드 DurationMs에 부호 있는 ms를 더한다. 다음 시전의 기본 쿨은 유지한다.|0x71ABB20, 0x71ABD0C, 0x73032F0, 0x72F6F17, 0x72F6F20, 0x72F6F24|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|80155.1|ModSkillProjectile|83020 MaxTargetCount 3 → 5|99999999 / 0 / —|OnStart, M80155, IsSticky|
|80285.1|ChangeSkill|84020 → 84021, 작업 종료 시 복귀|99999999 / 0 / —|OnStart, M80285, IsSticky|
|83041.3|ChangeSkill|83040 → 83042, 작업 종료 시 복귀|30000 / 0 / —|linked|
|80295.1|ModSkillDisabled|84050.1 GetDamageR 끔|99999999 / 0 / —|OnStart, M80295, IsSticky|
|83021.2|Frozen|챕터 보스 면역, 빙결 자체 ×1|1000 / 0 / —|linked, P1|
|83041.2|SaveWarpSpot|위치 저장. 직접 피해 없음|30000 / 0 / —|linked|
|83042.5|ModCoolTime|83040 쿨 (1000 - $CreatureSkillCoolTime(FiredCreature;83040))ms|— / 0 / —|cast, $CreatureSkillCoolTime(FiredCreature;83040) <= 1000|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|82080.1|Shield|5000|예|
|83041.1|BoltFlow_Buff|30000|아니오|
|83041.2|BoltFlow_Spot|30000|아니오|
|83041.3|BoltFlow_Change|30000|아니오|
|83050.4|PainKiller|3000|예|
|83070.1|83070|60000|아니오|
|83070.2|83070_2|5000|예|
|84030.3|SharpEyes|18000|예|
|84030.4|SharpEyes|18000|예|
|84040.2|ArrowIllusion_Bind|3000|아니오|
|84042.1|ArrowIllusion_Bind|3000|아니오|
|84070.1|IllusionStep|9000|예|

### 보완 후 미확인

- 예상 패널 및 실시간 정보창에서 초기 타이머가 표시되는 정확한 프레임
- 시전자 소멸·웨이브 교체·버프와 피해가 같은 틱일 때의 처리 순서
- 동일 틱 처리 순서와 허수아비의 실제 보스·CC 설정

unreleased.json의 제외 스킬과 교집합이 없다. 서버 개방 여부를 보증하지 않는다.

## 투사체 판정 시점

[공통 호출 경로와 검증 예시](job-sim-rules.md#생성발사피해-시점별-판정) · simRules.projectileSnapshot

일반 직접 피해는 GetDamageR.OnBegin(0x71A991F), 지속 피해는 GetDotR.OnTick(0x71A9C46)에서 시전자를 따라간다. 시전자에게 유효한 최종뎀은 피해 처리 중 0x74AE103에서 조회해 한 번만 반영한다. 설치·발사 시 최종뎀을 따로 저장하지 않는다. 고정 간격은 공속으로 나누지 않는다. 주기 식은 다음 예약 시 평가한다.

|투사체|직접 연결된 피해 작업|저장·평가 기준|
|---|---|---|
|83020|83021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|84040|84041.1 GetDamageR|피해 처리 시 원 시전자 조회|
|84041|—|직접 피해 없음. 후속 작업별 판정|
