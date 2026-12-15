# 보우마스터 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/bowmaster-combat.json) · [MP JSON](../src/data/bowmaster-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 7. 주스탯 DEX, 부스탯 STR. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **DEX + STR/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10001, 차수별 대체 공격 71010, 72010, 73010, 74010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10001으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.BowMaster.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 폭풍의 시 74020은 행동 5000ms 중 600~4400ms에 200ms 간격 20틱이다. 70285는 74021로 교체하며 행동 8000ms 중 600~7400ms에 35틱이다. 한 틱 8000 × 1타이므로 전부 적중 시 기본 raw 합은 160000 또는 280000이다.
- 73060은 OnHit에서 버프가 없을 때 40회 누적 후 최종뎀 120을 5초 부여하고 초기화한다. 73020은 쿨 5초, 확률식 #MultByAttackSpeed(200), 두 번째 공격은 ExcludeTarget이다. 73030은 30초간 3초, 73040은 60초간 300ms 간격이다. 70275는 72030 공격 시 30%의 회복·추가 피해 분기다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|73030|73030|73031|—|30000|3000, 3000|—|5|
|73040|73040|73041|—|60000|300, 300|—|3|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|70275|OnAttack|300|—|$Trigger.SkillIndex == 72030|
|72030|OnTimer|1000|#FastByAttackSpeed(1000), #FastByAttackSpeed(1000)|—|
|72070|OnAttack|250|—|—|
|73020|OnAttack|#MultByAttackSpeed(200)|—|$Trigger.SkillIndex != 73020|
|73060|OnHit|1000|—|$CreatureStateCount(FiredCreature;73060_2) == 0|
|73070|OnActiveSkill|1000|—|—|
|74070|OnTimer|1000|15000, 15000|—|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10001.1|GetDamageR|500|—|— / —|— / —|— / — / 50|Enemy / $CreatureFinalStat(FiredCreature;BaseAttackMaxHitCount) + 1|—|
|70275.1|GetHealByMaxHpR|10|—|— / —|— / —|— / — / —|Myself / 1|—|
|70275.2|GetDamageR|10500, Dot, 1|0, 21|— / —|— / —|— / 300 / —|TriggerTarget / 1|—|
|71010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 100|Myself / 3|—|
|71020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|71030.1|ModStat|CriticalChance, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|71040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|71040.2|ModStatR|RunSpeedMms, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|72010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|72020.1|GetDamageR|2500, None, 1|0, 12|— / —|— / —|— / — / 100|Enemy / 1|—|
|72020.2|DashFromMyself|-1000, 300, 500|—|— / —|— / —|— / — / —|Myself / 1|—|
|72020.3|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1, Disabled|
|72030.1|GetDamageR|500, Dot, 1|0, 21|— / —|— / —|— / — / 100|Enemy / 3|—|
|72040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|72050.1|ModStat|Dex, #BowMaster_SoulArrow(150)|1, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|72050.2|ModStatR|Attack, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|72060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|72070.1|GetDamageR|350, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|72080.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|73010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|73020.1|GetDamageR|5500, None, 1|0, 21|— / —|— / —|— / 500 / —|TriggerTarget / 1|—|
|73020.2|GetDamageR|5500, None, 1|0, 21|— / —|— / —|500 / 100 / 100|TriggerTarget / 6|ExcludeTarget|
|73030.1|CreateProjectile|73030|—|— / —|— / —|— / — / —|Myself / 1|—|
|73031.1|GetDamageR|6000, None, 1|0, 12|— / —|— / —|— / 500 / —|Enemy / 1|—|
|73040.1|CreateProjectile|73040|—|— / —|— / —|— / — / —|Myself / 1|—|
|73041.1|GetDamageR|500, Dot, 1|0, 12|— / —|— / —|— / 0, 100 / —|Enemy / 1|FiredFromProjectile|
|73050.1|ModStatR|Defence, -50|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|73050.2|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|73060.1|State|—|—|73060 / 40|60000 / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,73060) < 40|
|73060.2|ModStat|FinalDamage, 120|1, 22|73060_2 / 1|5000 / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,73060) >= 40|
|73060.3|ClearState|73060|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature,73060) >= 40|
|73070.1|ModStat|HitChance, 3|1, 22|73070 / 10|6000 / —|— / — / —|Myself / 1|—|
|73070.2|ModStat|CriticalPower, $CreatureStateCount(FiredCreature;73070) * 30|1, 22|73070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|73080.1|ModStatR|Attack, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|73080.2|ModStatR|Attack, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureEnemyCount(false) == 1|
|74010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|74020.1|GetDamageR|8000, None, 1|0, 12|— / —|— / —|— / — / 60|Myself / 11|—|
|74021.1|GetDamageR|8000, None, 1|0, 12|— / —|— / —|— / — / 60|Myself / 11|—|
|74030.1|ClearState|SharpEyes|—|— / —|— / —|400 / — / —|Myself / 1|—|
|74030.2|ClearState|SharpEyes_Self|—|— / —|— / —|— / — / —|Parent / 1|P1|
|74030.3|ModStat|CriticalPower, $CreatureFinalStat(UsedCreature;CriticalPower) * 200 / 1000|—|SharpEyes / 1|18000 / —|500 / — / —|Myself / 1|ExcludeTarget|
|74030.4|ModStat|CriticalPower, $CreatureFinalStat(UsedCreature;CriticalPower) * 200 / 1000|—|SharpEyes / 1|18000 / —|600 / — / —|Myself / 1|—|
|74030.5|ModStat|CriticalPower, 400|1, 21|SharpEyes_Self / 1|99999999 / —|100 / — / —|Parent / 1|P4, WatchCondition, ExpireOnConditionFail, $CreatureStateCount(TargetCreature;SharpEyes) > 0|
|74040.1|ModSkill|73020, 2, MaxHitCount, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74040.2|ModSkillStat|73020, 0, FinalDamage, 4000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74050.1|ModSkill|72030, 0, SkillTargetCount, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74050.2|ModSkillStat|72030, 1, FinalDamage, 3000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74060.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74060.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74070.1|ModStat|AvoidChance, 15|1, 22|IllusionStep / 1|9000 / —|— / — / —|Myself / 1|—|
|74070.2|ModStat|Toughness, 100|1, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|74070.3|ModStatR|Attack, 300|1, 22|— / —|— / —|— / — / —|Myself / 1|W1, Disabled|
|74071.1|ModStatR|Attack, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureStateCount(FiredCreature;IllusionStep) == 0|
|74080.1|ModSkillStat|72070, 1, FinalDamage, 5000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74090.1|ModStat|PiercePower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74090.2|ModStat|FinalDamage, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74100.1|ModSkillStat|73041, 1, FinalDamage, 250|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74100.2|ModSkillStat|73031, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|74100.3|ModSkillStat|72020, 1, FinalDamage, 1000|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10001|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|71010|애로우 블로우|—|시전|15|—|1000|500|260×2 F21|
|71020|더블 점프|미션 518|OnStart|0|—|—|—|—|
|71030|크리티컬 샷|15|OnStart|0|—|—|—|—|
|71040|아처 마스터리|10|OnStart|0|—|—|—|—|
|72010|바람의 시|30|시전|25|—|1000|600|400×3 F21|
|72020|리트리트 샷|35|시전|50|19000|1000|100,600,700,800|2500×1 F12|
|72030|퀴버 카트리지|40|OnTimer|0|—|—|—|500×1 F21|
|72040|보우 액셀레이션|33|OnStart|0|—|—|—|—|
|72050|소울 애로우 : 활|45|OnStart|0|—|—|—|—|
|72060|보우 마스터리|43|OnStart|0|—|—|—|—|
|72070|파이널 어택 : 활|50|OnAttack|0|—|—|—|350×1 F21|
|72080|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|73010|바람의 시 II|60|시전|50|—|1000|600|800×5 F21|
|73020|플레시 미라주|60|OnAttack|0|5000|—|—|5500×1 F21, 5500×1 F21|
|73030|피닉스|69|시전|90|60000|1000|600|—|
|73031|피닉스 연계 73031|—|연계|0|—|—|—|6000×1 F12|
|73040|애로우 플래터|63|시전|80|40000|1000|600|—|
|73041|애로우 플래터 연계 73041|—|연계|0|—|—|—|500×1 F12|
|73050|익스트림 아쳐리 : 활|75|OnStart|0|—|—|—|—|
|73060|모탈 블로우|72|OnHit|0|—|—|—|—|
|73070|컨센트레이션|66|OnActiveSkill|0|—|—|—|—|
|73080|마크맨쉽|74|OnStart|0|—|—|—|—|
|74010|언카운터블 애로우|100|시전|130|—|1000|500|2900×5 F21|
|74020|폭풍의 시|103|시전|190|40000|5000|600,800,1000,1200,1400,1600,1800,2000,2200,2400,2600,2800,3000,3200,3400,3600,3800,4000,4200,4400|8000×1 F12|
|74021|폭풍의 시 연계 74021|—|시전|190|40000|8000|600,800,1000,1200,1400,1600,1800,2000,2200,2400,2600,2800,3000,3200,3400,3600,3800,4000,4200,4400,4600,4800,5000,5200,5400,5600,5800,6000,6200,6400,6600,6800,7000,7200,7400|8000×1 F12|
|74030|샤프 아이즈|115|시전|120|35000|600|0|—|
|74040|플레시 미라주 II|110|OnStart|0|—|—|—|—|
|74050|어드밴스드 퀴버|107|OnStart|0|—|—|—|—|
|74060|보우 엑스퍼트|120|OnStart|0|—|—|—|—|
|74070|일루전 스탭|117|OnTimer|0|—|—|—|—|
|74071|일루전 스탭 연계 74071|—|OnStart|0|—|—|—|—|
|74080|어드밴스드 파이널 어택|105|OnStart|0|—|—|—|—|
|74090|아머 피어싱|125|OnStart|0|—|—|—|—|
|74100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 74010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 74010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 70015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 70025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 70055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 70065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 70115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 70125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 70175|StatData|SkillPower|150|—|150|
|시작 상시|70045 / 70045|ModStat|CriticalChance|50|—|50|
|시작 상시|71030 / —|ModStat|CriticalChance|50|22|68|
|시작 상시|71040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|71040 / —|ModStatR|RunSpeedMms|100|22|136|
|시작 상시|72040 / —|ModStat|AttackSpeed|50|22|68|
|시작 조건·재계산|72050 / —|ModStat|Dex|#BowMaster_SoulArrow(150)|21|동적|
|시작 상시|72050 / —|ModStatR|Attack|80|22|108|
|시작 상시|72060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|72080 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|73050 / —|ModStatR|Defence|-50|—|-50|
|시작 상시|73050 / —|ModStat|FinalDamage|150|22|204|
|시작 상시|73080 / —|ModStatR|Attack|100|22|136|
|시작 조건·재계산|73080 / —|ModStatR|Attack|100|22|136|
|시작 상시|74060 / —|ModStat|SkillPower|150|22|204|
|시작 상시|74060 / —|ModStat|MaxDamageRatio|300|22|408|
|시작 조건·재계산|74071 / —|ModStatR|Attack|150|22|204|
|시작 상시|74090 / —|ModStat|PiercePower|100|22|136|
|시작 상시|74090 / —|ModStat|FinalDamage|100|22|136|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|70010|71010|70010|71010 op1 GiveDamagePower1 +15%|
|14|70015|—|—|직접 MainStat +30|
|15|70020|71010|70020|71010 op1 대상 수 +1|
|17|70025|—|—|직접 CriticalChance +50|
|19|70030|71010|70030|71010 op1 GiveDamagePower1 +20%|
|21|70035|71040|70035|71040 op1 ModStat Values[1] +50|
|22|70040|71010|70040|71010 op1 대상 수 +1|
|24|70045|71030|70045|ModStat CriticalChance 50|
|26|70050|71010|70050|71010 op1 GiveDamagePower1 +20%|
|28|70055|—|—|직접 BaseAttackPower +150|
|32|70060|72010|70060|72010 op1 GiveDamagePower1 +15%|
|34|70065|—|—|직접 HitChance +5|
|37|70070|72010|70070|72010 op1 대상 수 +1|
|39|70075|72020|70075|72020 op1 GiveDamagePower1 +50%|
|42|70080|72010|70080|72010 op1 GiveDamagePower1 +20%|
|44|70085|72030|70085|72030 op1 GiveDamagePower1 +50%|
|47|70090|72010|70090|72010 op1 AttackPowerToBoss +150|
|49|70095|72020|70095|72020 op3 활성화 Stun|
|52|70100|72010|70100|72010 op1 GiveDamagePower1 +20%|
|54|70105|72070|70105|72070 op1 GiveDamagePower1 +50%|
|56|70110|72010|70110|72010 op1 타수 +1|
|58|70115|—|—|직접 MaxDamageRatio +100|
|62|70120|73010|70120|73010 op1 GiveDamagePower1 +10%|
|64|70125|—|—|직접 BaseAttackMaxHitCount +1|
|66|70130|73010|70130|73010 op1 GiveDamagePower1 +11%|
|68|70135|73020|70135|73020 op0 GiveDamagePower1 +50%|
|71|70140|73010|70140|73010 op1 AttackPowerToBoss +100|
|73|70145|73040|70145|73041 op0 GiveDamagePower1 +50%|
|76|70150|73010|70150|73010 op1 GiveDamagePower1 +12%|
|78|70155|73030|70155|투사체 73030 MaxTargetCount 3 변화|
|80|70160|73010|70160|73010 op1 GiveDamagePower1 +13%|
|82|70165|73030|70165|투사체 73030 TickTimeMs[0] -30%, 투사체 73030 TickTimeMs[1] -30%|
|84|70170|73010|70170|73010 op1 AttackPowerToBoss +100|
|86|70175|—|—|직접 SkillPower +150|
|88|70180|73010|70180|73010 op1 GiveDamagePower1 +14%|
|90|70185|73060|70185|73060 op2 DurationMs +5000|
|92|70190|73010|70190|73010 op1 GiveDamagePower1 +15%|
|94|70195|73030|70195|73031 op1 AttackPowerExcludeBoss +1000|
|96|70200|73010|70200|73010 op1 타수 +1|
|98|70205|73040|70205|투사체 73040 MaxTargetCount 1 변화|
|102|70210|74010|70210|74010 op1 GiveDamagePower1 +10%|
|104|70215|73030|70215|73030 op0 SkillCoolTimeMs -40%|
|106|70220|74010|70220|74010 op1 GiveDamagePower1 +11%|
|108|70225|74020|70225|74020 op1 GiveDamagePower1 +50%, 74021 op1 GiveDamagePower1 +50%|
|111|70230|74010|70230|74010 op1 AttackPowerToBoss +100|
|113|70235|74080|70235|74080 op1 ModSkillStat Values[3] +100%|
|116|70240|74010|70240|74010 op1 GiveDamagePower1 +12%|
|118|70245|74070|70265|74070 op3 활성화 ModStatR Attack,300|
|120|70250|74010|70250|74010 op1 GiveDamagePower1 +13%|
|122|70255|74040|70255|73020 op0 SkillCoolTimeMs -40%|
|124|70260|74010|70260|74010 op1 AttackPowerToBoss +100|
|126|70265|74030|70245|74030 op0 DurationMs +50%|
|128|70270|74010|70270|74010 op1 GiveDamagePower1 +14%|
|130|70275|74050|70275|OnAttack $Trigger.SkillIndex == 72030 확률 raw 300, 최대 HP 비례 회복 10, 추가 타격 10500 Dot 1|
|132|70280|74010|70280|74010 op1 GiveDamagePower1 +15%|
|134|70285|74020|70285|스킬 교체 74020 → 74021|
|136|70290|74010|70290|74010 op1 타수 +1|
|138|70295|74040|70295|73020 op2 대상 수 +1, 74040 op2 ModSkillStat Values[3] +50%|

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
- 플레시 미라주 확률식과 채널링 도중 취소 시 잔여 틱


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

70285가 74020을 74021로 교체하면 20틱과 35틱 중 교체된 쪽만 집계한다. 73060은 OnHit이므로 한 대상에 일반 5타가 전부 적중하면 5번 판정한다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ModSkillProjectileR|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|
|ChangeSkill|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|70155.1|ModSkillProjectile|73030 MaxTargetCount 5 → 8|99999999 / 0 / —|OnStart, M70155, IsSticky|
|70205.1|ModSkillProjectile|73040 MaxTargetCount 3 → 4|99999999 / 0 / —|OnStart, M70205, IsSticky|
|70165.1|ModSkillProjectileR|73030 TickTimeMs[0] 3000 → 2100|99999999 / 0 / —|OnStart, M70165, IsSticky|
|70165.2|ModSkillProjectileR|73030 TickTimeMs[1] 3000 → 2100|99999999 / 0 / —|OnStart, M70165, IsSticky|
|70285.1|ChangeSkill|74020 → 74021, 작업 종료 시 복귀|99999999 / 0 / —|OnStart, M70285, IsSticky|

### 계수 예시

a와 b는 첫째·둘째 인자, S는 공속 raw, M은 시전자별 최대 중첩, c는 계산 시점 대상에 남은 자기 표식 수다. 각 행에서 입력과 결과의 순서는 같다. 실효 레벨을 가정한 절사 전 값이다.

|출처|매크로|식|열|입력|Lv1|Lv120|
|---|---|---|---|---|---|---|
|72050.1|#BowMaster_SoulArrow(150)|min(a + S × a / 300, 6 × a)|21|S=0, S=600|150, 450|222, 666|
|72030.TriggerTimeMs|#FastByAttackSpeed(1000)|a × 1000 / (1000 + S)|—|S=0, S=1000|1000, 500|1000, 500|
|73020.TriggerRatio|#MultByAttackSpeed(200)|a × (1000 + S) / 1000|—|S=0, S=1000|200, 400|200, 400|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|BowMaster_SoulArrow|$Min($CreatureFinalStat(FiredCreature;AttackSpeed) * {0} / 300 + {0};( {0}*6 ) )|
|FastByAttackSpeed|( {0} * 1000 / ( $CreatureFinalStat(FiredCreature;AttackSpeed) + 1000 )|
|MultByAttackSpeed|( $CreatureFinalStat(FiredCreature;AttackSpeed) * {0} / 1000  + {0} )|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|73060.1|73060|60000|아니오|
|73060.2|73060_2|5000|예|
|73070.1|73070|6000|예|
|74030.3|SharpEyes|18000|예|
|74030.4|SharpEyes|18000|예|
|74070.1|IllusionStep|9000|예|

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
|73030|73031.1 GetDamageR|피해 처리 시 원 시전자 조회|
|73040|73041.1 GetDamageR|피해 처리 시 원 시전자 조회|
