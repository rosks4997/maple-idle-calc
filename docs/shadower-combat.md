# 섀도어 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/shadower-combat.json) · [MP JSON](../src/data/shadower-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 10. 주스탯 LUK, 부스탯 DEX. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **LUK + DEX/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 101010, 102010, 103010, 104010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.Shadower.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 103031은 103030·104051을 제외한 공격 시 50%, 쿨 100ms로 Meso를 쌓는다. 기본 최대 10이다. 103030은 1개 이상에서만 사용 후 지운다. BloodyPocket은 기본 최대 5이며 104051은 이 상태에서 103030을 사용할 때 발동해 36000 × 1타 작업 후 자원을 지운다. 대상 수 증가를 한 대상의 타수로 바꾸지 않는다.
- 104020의 기본 후속 NextSkillIndex는 104021이다. op3이 해금되고 Bloody_Assassination이 있으면 104022로 변경된다. 후속 30000과 60000을 동시 합산하지 않는다. 100165는 베놈 Weakness 150을 연다. 104040의 자식 투사체 104042도 확인한다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|103040|103040|103041|—|20000|2000, 2000|—|8|
|103050|103050, 103050|103052|—|99999999|99999999, 99999999|—|—|
|104040|104040|104041|104042|20000|접촉|—|—|
|104042|—|104042|—|20000|접촉|—|—|
|104050|104052|104053|—|99999999|99999999, 99999999|1|—|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|101031|OnActiveSkill|1000|—|—|
|102020|OnHit|100|—|$CreatureStateCount(TargetCreature;102020) == 0|
|103030|—|1000|—|$CreatureStateCount(FiredCreature;Meso) > 0|
|103031|OnAttack|500|—|$Trigger.SkillIndex != 103030 && $Trigger.SkillIndex != 104051|
|103050|OnTimer|1000|500, 500|—|
|103051|OnAttack|250|—|—|
|103060|OnAttack|500|—|$CreatureStateCountByFiredCreature(TargetCreature;Venom) == 0|
|104021|—|1000|—|$CreatureStateCount(FiredCreature;Assassination) > 1|
|104022|—|1000|—|$CreatureStateCount(FiredCreature;Assassination) > 1|
|104051|OnActiveSkill|1000|—|$Trigger.SkillIndex == 103030 && $CreatureStateCount(FiredCreature;BloodyPocket) > 0|
|104070|OnDamage|200|—|—|
|104071|OnTimer|1000|300, 300|$CreatureStateCount(FiredCreature;Fake_Off) == 0|
|104080|OnAttack|200|—|$CreatureStateCountByFiredCreature(TargetCreature;Venom) > 0 && $Trigger.SkillIndex != 104080|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|101010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|Myself / 3|—|
|101020.1|ModStatR|RunSpeedMms, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|101030.1|UsePassiveSkill|101031|—|101030 / 1|8000 / —|100 / — / —|Myself / 1|—|
|101031.1|ClearState|101030|—|— / —|— / —|— / — / —|Myself / 1|—|
|101031.2|ModStat|CriticalChance, 60|1, 21|DarkSight / 1|8000 / —|— / — / —|Myself / 1|—|
|101031.3|ModStatR|Attack, 100|1, 21|DarkSight_2 / 1|— / —|— / — / —|Myself / 1|W2|
|101040.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|102020.1|ModStatR|Attack, -100|1, 22|102020 / 1|5000 / —|— / — / —|TriggerTarget / 1|—|
|102020.2|ModStatR|Attack, 50|1, 22|102020_2 / 3|5000 / —|— / — / —|Myself / 1|—|
|102030.1|ModStat|CriticalChance, 60|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102030.2|ModStat|CriticalPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102050.1|ModStatR|Attack, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102050.2|ModStat|CriticalResist, 70|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102070.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|102080.1|ModStat|Luk, $CreatureFinalStat(FiredCreature;Defence) * 100 / 1000|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|103010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|103020.1|GetDamageR|4500, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 9|—|
|103020.2|Stun|—|—|— / —|2000 / —|— / — / —|Parent / 1|P1|
|103020.3|DashFromMyself|2500, 0, 200, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|103020.4|DashFromMyself|2500, 0, 200|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|103030.1|GetDamageR|2700, None, 3|0, 12|— / —|— / —|— / — / —|Enemy / $CreatureStateCount(FiredCreature;Meso)|—|
|103030.2|ClearState|Meso|—|— / —|— / —|— / — / —|Myself / $CreatureStateCount(FiredCreature;Meso)|—|
|103031.1|State|—|—|Meso / 10|99999999 / —|— / — / —|Myself / 1|—|
|103031.2|ModStatR|Attack, 250|1, 22|Greed / 1|5000 / —|— / — / —|Myself / 1|Disabled|
|103031.3|UseSkill|104052|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|103040.1|CreateProjectile|103040|—|— / —|— / —|— / — / —|Myself / 1|—|
|103041.1|GetDamageR|3300, None, 2|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|103050.1|CreateProjectile|103050|—|— / —|— / —|— / — / —|Myself / 1|$IsFlyMode()> 0|
|103050.2|UsePassiveSkill|103051|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|103050.3|ModRemainTriggerTime|103050, 99999999|—|— / —|— / —|— / 100 / —|Myself / 1|—|
|103050.4|CreateProjectile|103050|—|— / —|— / —|— / — / —|Myself / 1|$IsFlyMode() > 0|
|103051.1|GetDamageR|840, Dot, 1|0, 21|— / —|— / —|500 / — / —|TriggerTarget / 1|—|
|103051.2|FireProjectile|103050, 1, True|—|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|103060.1|GetDotR|450|0, 21|Venom / 1|10000 / 1000|— / — / —|TriggerTarget / 1|—|
|103060.2|ModStat|Weakness, 150|—|Venom_Weakness / 1|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|103070.1|DashToTarget|-200, TRUE, IgnorePlatform&#124;TargetPlatform|—|— / —|— / —|— / — / —|Myself / 1|$EnemyCreatureCountInRectArea(FiredPosition;2500;2500;1700;1700) < 1|
|103070.2|ModStat|FinalDamage, 200|1, 21|IntoDarkness / 1|13000 / —|— / — / —|Myself / 1|—|
|103070.3|State|—|—|IgnoreBaseAttackDamage / 1|2000 / —|— / — / —|Myself / 1|—|
|103080.1|ModSkill|103031, 0, SkillTriggerRatio, 250|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|103080.2|ModSkillEnabled|103031, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|200 / — / —|Myself / 6|—|
|104020.1|State|—|—|Assassination / 2|99999999 / —|100 / — / —|Myself / 1|—|
|104020.2|GetDamageR|14000, None, 2|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|104020.3|SetSkill|104020, 0, SkillNextSkillIndex, 104022|—|— / —|1000 / —|— / — / —|Myself / 1|Disabled, $CreatureStateCount(FiredCreature;Bloody_Assassination) > 0|
|104021.1|GetDamageR|30000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|104021.3|ClearState|Assassination|—|— / —|— / —|100 / — / —|Myself / 1|—|
|104022.1|GetDamageR|60000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|104022.3|ClearState|Assassination|—|— / —|— / —|100 / — / —|Myself / 1|—|
|104022.4|ClearState|Bloody_Assassination|—|— / —|— / —|— / — / —|Myself / 1|—|
|104030.1|GetDamageR|14000, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 8|—|
|104030.2|GetDotR|3600|0, 12|SuddenRaid_Dot / 1|5000 / 1000|— / — / —|Parent / 1|P1|
|104040.1|CreateProjectile|104040|—|— / —|— / —|1600 / — / —|Myself / 1|—|
|104040.2|ModStat|FinalDamage, 130|1, 22|SmokeShell_SelfBuff / 1|20000 / —|1600 / — / —|Myself / 1|—|
|104041.1|ModStat|Hitchance, -10|1, 21|SmokeShell_HitchanceDown / 1|99999999 / —|— / — / —|Enemy / 1|—|
|104041.2|ModStat|AvoidChance, -10|1, 21|SmokeShell_AvoidchanceDown / 1|99999999 / —|— / — / —|Enemy / 1|—|
|104041.3|ModStat|CriticalResist, -100|—|SmokeShell_CriticalResistDown / 1|99999999 / —|— / — / —|Enemy / 1|Disabled|
|104041.4|ModStatR|Defence, -70|1, 22|SmokeShell_DefenceDown / 1|99999999 / —|— / — / —|Enemy / 1|—|
|104042.1|ModStat|Toughness, 80|1, 21|SmokeShell_Toughness / 1|99999999 / —|— / — / —|Ally / 1|—|
|104042.2|ModStat|CriticalPower, 400|—|SmokeShell_CriticalPowerUp / 1|99999999 / —|— / — / —|Ally / 1|Disabled|
|104050.1|ModSkillEnabled|103031, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104051.1|GetDamageR|36000, None, 1|0, 12|— / —|— / —|— / 800 / —|Myself / $CreatureStateCount(FiredCreature;BloodyPocket)|—|
|104051.2|ClearState|BloodyPocket|—|— / —|— / —|900 / — / —|Myself / 1|—|
|104051.3|FireProjectile|104050, 1, TRUE|—|— / —|— / —|900 / — / —|Myself / 1|—|
|104051.4|State|—|—|Bloody_Assassination / 1|99999999 / —|— / — / —|Myself / 1|—|
|104052.1|CreateProjectile|104050|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(FiredCreature;BloodyPocket) < 5|
|104052.2|State|—|—|BloodyPocket / 5|99999999 / —|— / — / —|Myself / 1|—|
|104060.1|ModStat|FinalDamage, 200|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104070.1|GetDamageR|25000, None, 1|0, 21|— / —|— / —|— / — / —|TriggerSelf / 1|—|
|104070.2|ModStat|AvoidChance, 20|—|Fake_AvoidChanceUp / 1|3000 / —|— / — / —|Myself / 1|Disabled|
|104070.3|State|—|—|Fake_Off / 1|3000 / —|— / — / —|Myself / 1|—|
|104071.1|ModStat|FinalDamage, 100|1, 22|Fake_On / 1|500 / —|— / — / —|Myself / 1|—|
|104080.1|GetDamageR|8000, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|104090.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104090.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104100.1|ModSkillStat|103041, 1, FinalDamage, 150|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104100.2|ModSkillStat|103060, 1, FinalDamage, 500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104100.3|ModSkillStat|103051, 1, FinalDamage, 500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|104100.4|ModSkillStat|103020, 1, FinalDamage, 400|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|101010|더블 스탭|—|시전|15|—|1000|600|260×2 F21|
|101020|헤이스트|10|OnStart|0|—|—|—|—|
|101030|다크 사이트|15|시전|30|25000|200|0|—|
|101031|다크 사이트 연계 101031|—|OnActiveSkill|0|—|—|—|—|
|101040|플래시 점프|미션 518|OnStart|0|—|—|—|—|
|102010|새비지 블로우|30|시전|25|—|1000|600|400×3 F21|
|102020|스틸|35|OnHit|0|—|—|—|—|
|102030|크리티컬 엣지|50|OnStart|0|—|—|—|—|
|102040|대거 액셀레이션|33|OnStart|0|—|—|—|—|
|102050|카르마|40|OnStart|0|—|—|—|—|
|102060|대거 마스터리|43|OnStart|0|—|—|—|—|
|102070|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|102080|실드 마스터리|45|OnStart|0|—|—|—|—|
|103010|엣지 카니발|60|시전|50|—|1000|600|800×5 F21|
|103020|무스펠 하임|63|시전|60|23000|900|600|4500×2 F12|
|103030|메소 익스플로젼|66|시전|55|11000|1000|600|2700×3 F12|
|103031|메소 익스플로젼 연계 103031|—|OnAttack|0|100|—|—|—|
|103040|다크 플레어|69|시전|85|45000|1000|600|—|
|103041|다크 플레어 연계 103041|—|연계|0|—|—|—|3300×2 F12|
|103050|쉐도우 파트너|60|OnTimer|0|—|—|—|—|
|103051|쉐도우 파트너 연계 103051|—|OnAttack|0|—|—|—|840×1 F21|
|103052|쉐도우 파트너 연계 103052|—|연계|0|—|—|—|—|
|103060|베놈|72|OnAttack|0|—|—|—|—|
|103070|인투 다크니스|74|시전|35|40000|1000|600|—|
|103080|그리드|75|OnStart|0|—|—|—|—|
|104010|크루얼 스탭|100|시전|130|—|1000|500|2900×5 F21|
|104020|암살|103|시전|150|13000|700|400|14000×2 F12|
|104021|암살 연계 104021|—|시전|0|—|700|400|30000×1 F12|
|104022|암살 연계 104022|—|시전|0|—|700|400|60000×1 F12|
|104030|써든레이드|105|시전|160|19000|1300|700|14000×3 F12|
|104040|연막탄|110|시전|120|45000|900|0|—|
|104041|연막탄 연계 104041|—|연계|0|—|—|—|—|
|104042|연막탄 연계 104042|—|연계|0|—|—|—|—|
|104050|블러디 파킷|107|OnStart|0|—|—|—|—|
|104051|블러디 파킷 연계 104051|—|OnActiveSkill|0|—|—|—|36000×1 F12|
|104052|블러디 파킷 연계 104052|—|연계|0|—|—|—|—|
|104053|블러디 파킷 연계 104053|—|연계|0|—|—|—|—|
|104060|섀도어 인스팅트|125|OnStart|0|—|—|—|—|
|104070|페이크|115|OnDamage|0|12000|—|—|25000×1 F21|
|104071|페이크 연계 104071|—|OnTimer|0|—|—|—|—|
|104080|페이탈 베놈|117|OnAttack|0|—|—|—|8000×1 F21|
|104090|대거 엑스퍼트|120|OnStart|0|—|—|—|—|
|104100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 104010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 104010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 100015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 100025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 100055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 100065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 100115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 100125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 100175|StatData|SkillPower|150|—|150|
|시작 상시|100035 / 100035|ModStatR|RunSpeedMms|50|—|50|
|시작 상시|100095 / 100095|ModStat|CriticalChance|80|—|80|
|시작 상시|101020 / —|ModStatR|RunSpeedMms|150|22|204|
|시작 상시|102030 / —|ModStat|CriticalChance|60|22|81|
|시작 상시|102030 / —|ModStat|CriticalPower|100|22|136|
|시작 상시|102040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|102050 / —|ModStatR|Attack|80|22|108|
|시작 상시|102050 / —|ModStat|CriticalResist|70|22|95|
|시작 상시|102060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|102070 / —|ModStat|BaseAttackPower|100|22|136|
|시작 조건·재계산|102080 / —|ModStat|Luk|$CreatureFinalStat(FiredCreature;Defence) * 100 / 1000|22|동적|
|시작 상시|104060 / —|ModStat|FinalDamage|200|22|272|
|초기 타이머 후보|104071 / —|ModStat|FinalDamage|100|22|136|
|시작 상시|104090 / —|ModStat|SkillPower|150|22|204|
|시작 상시|104090 / —|ModStat|MaxDamageRatio|300|22|408|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|100010|101010|100010|101010 op1 GiveDamagePower1 +15%|
|14|100015|—|—|직접 MainStat +30|
|15|100020|101010|100020|101010 op1 대상 수 +1|
|17|100025|—|—|직접 CriticalChance +50|
|19|100030|101010|100030|101010 op1 GiveDamagePower1 +20%|
|21|100035|101020|100035|ModStatR RunSpeedMms 50|
|22|100040|101010|100040|101010 op1 대상 수 +1|
|24|100045|101030|100045|101031 op0 DurationMs +50%|
|26|100050|101010|100050|101010 op1 GiveDamagePower1 +20%|
|28|100055|—|—|직접 BaseAttackPower +150|
|32|100060|102010|100060|102010 op1 GiveDamagePower1 +15%|
|34|100065|—|—|직접 HitChance +5|
|37|100070|102010|100070|102010 op1 대상 수 +1|
|39|100075|102020|100075|102020 op0 발동 확률 raw +50|
|42|100080|102010|100080|102010 op1 GiveDamagePower1 +20%|
|44|100085|102040|100085|102040 op1 ModStat Values[1] +70|
|47|100090|102010|100090|102010 op1 AttackPowerToBoss +150|
|49|100095|102060|100095|ModStat CriticalChance 80|
|52|100100|102010|100100|102010 op1 GiveDamagePower1 +20%|
|54|100105|102020|100105|102020 op1 ModStatR Values[1] +50%|
|56|100110|102010|100110|102010 op1 타수 +1|
|58|100115|—|—|직접 MaxDamageRatio +100|
|62|100120|103010|100120|103010 op1 GiveDamagePower1 +10%|
|64|100125|—|—|직접 BaseAttackMaxHitCount +1|
|66|100130|103010|100130|103010 op1 GiveDamagePower1 +11%|
|68|100135|103050|100135|103051 op1 GiveDamagePower1 +100%|
|71|100140|103010|100140|103010 op1 AttackPowerToBoss +100|
|73|100145|103020|100145|103020 op1 GiveDamagePower1 +80%|
|76|100150|103010|100150|103010 op1 GiveDamagePower1 +12%|
|78|100155|103040|100155|103041 op1 타수 +1|
|80|100160|103010|100160|103010 op1 GiveDamagePower1 +13%|
|82|100165|103060|100165|103060 op2 활성화 ModStat Weakness,150|
|84|100170|103010|100170|103010 op1 AttackPowerToBoss +100|
|86|100175|—|—|직접 SkillPower +150|
|88|100180|103010|100180|103010 op1 GiveDamagePower1 +14%|
|90|100185|103030|100185|103030 op1 GiveDamagePower1 +100%|
|92|100190|103010|100190|103010 op1 GiveDamagePower1 +15%|
|94|100195|103040|100195|103040 op0 SkillCoolTimeMs -30%|
|96|100200|103010|100200|103010 op1 타수 +1|
|98|100205|103060|100205|103060 op0 발동 확률 raw +100|
|102|100210|104010|100210|104010 op1 GiveDamagePower1 +10%|
|104|100215|103040|100215|투사체 103040 TickTimeMs[0] -25%, 투사체 103040 TickTimeMs[1] -25%|
|106|100220|104010|100220|104010 op1 GiveDamagePower1 +11%|
|108|100225|104020|100225|104020 op3 활성화 SetSkill 104020,0,SkillNextSkillIndex,104022|
|111|100230|104010|100230|104010 op1 AttackPowerToBoss +100|
|113|100235|104040|100235|104041 op3 활성화 ModStat CriticalResist,-100, 104042 op2 활성화 ModStat CriticalPower,400|
|116|100240|104010|100240|104010 op1 GiveDamagePower1 +12%|
|118|100245|104070|100245|104070 op2 활성화 ModStat AvoidChance,20, 104070 op3 비활성화 State, 104071 op1 ModStat Values[1] +100|
|120|100250|104010|100250|104010 op1 GiveDamagePower1 +13%|
|122|100255|104050|100255|104051 op1 MaxHitCount 설정 $CreatureStateCount(FiredCreature;BloodyPocket) * 2, 104051 op1 GiveDamagePower1 +50%|
|124|100260|104010|100260|104010 op1 AttackPowerToBoss +100|
|126|100265|104030|100265|104030 op0 GiveDamagePower1 +80%|
|128|100270|104010|100270|104010 op1 GiveDamagePower1 +14%|
|130|100275|104080|100275|104080 op1 GiveDamagePower1 +100%|
|132|100280|104010|100280|104010 op1 GiveDamagePower1 +15%|
|134|100285|104020|100285|104020 op2 GiveDamagePower1 +50%, 104021 op1 GiveDamagePower1 +50%, 104022 op1 GiveDamagePower1 +50%|
|136|100290|104010|100290|104010 op1 타수 +1|
|138|100295|104050|100295|104051 op1 MaxHitCount 설정 $CreatureStateCount(FiredCreature;BloodyPocket) * 3, 104051 op1 GiveDamagePower1 +50%|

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
- 메소 수에 따른 단일 적 재선택 가능 여부와 암살 연계 프레임


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

103051 → 103050 → 103052와 104051 → 104050 → 104053의 끝은 EffectOnly다. 앞의 직접 피해를 다시 더하지 않는다. 100255·100295는 BloodyPocket에 따른 대상 상한이다. 104020의 후속 변경은 1000ms 조건부다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectileR|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|
|ModSkillDisabled|지정 작업을 비활성으로 등록한다. 종료 시 등록을 제거한다. Parent와 Watch 및 상태 수명을 따른다.|0x71AEA30, 0x71AEB90, 0x71AEC3A, 0x71AEC60, 0x71AECAA|
|SetSkill|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|
|FireProjectile|기존 투사체를 찾아 발사 횟수만큼 즉시 판정을 요청한다. 네 번째 값이 양수면 그만큼 ms 뒤 예약한다. 세 번째 값이 참이면 다음 정기 틱 시각을 재설정한다.|0x71A8670, 0x71A87DA, 0x71A883C, 0x71A8873, 0x7A5AF10, 0x7A5AFDB, 0x7A5AFFB, 0x7A5B020|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|100215.1|ModSkillProjectileR|103040 TickTimeMs[0] 2000 → 1500|99999999 / 0 / —|OnStart, M100215, IsSticky|
|100215.2|ModSkillProjectileR|103040 TickTimeMs[1] 2000 → 1500|99999999 / 0 / —|OnStart, M100215, IsSticky|
|100245.2|ModSkillDisabled|104070.3 State 끔|99999999 / 0 / —|OnStart, M100245, IsSticky|
|100255.1|SetSkill|104051.1 MaxHitCount ← $CreatureStateCount(FiredCreature;BloodyPocket) * 2|99999999 / 0 / —|OnStart, M100255, IsSticky, $CreatureHasPassiveSkill(UsedCreature;100295) == 0|
|100295.1|SetSkill|104051.1 MaxHitCount ← $CreatureStateCount(FiredCreature;BloodyPocket) * 3|99999999 / 0 / —|OnStart, M100295, IsSticky|
|104020.3|SetSkill|104020.0 SkillNextSkillIndex ← 104022|1000 / 0 / —|cast, Disabled, 해금 100225, $CreatureStateCount(FiredCreature;Bloody_Assassination) > 0|
|103051.2|FireProjectile|103050 → [103052], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999'] (연출만)|— / 0 / —|OnAttack|
|104051.3|FireProjectile|104050 → [104053], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999'] (연출만)|— / 900 / —|OnActiveSkill, $Trigger.SkillIndex == 103030 && $CreatureStateCount(FiredCreature;BloodyPocket) > 0|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|101030.1|101030|8000|아니오|
|101031.2|DarkSight|8000|예|
|102020.1|102020|5000|아니오|
|102020.2|102020_2|5000|예|
|103031.2|Greed|5000|예|
|103060.1|Venom|10000|아니오|
|103070.2|IntoDarkness|13000|예|
|103070.3|IgnoreBaseAttackDamage|2000|예|
|104030.2|SuddenRaid_Dot|5000|아니오|
|104040.2|SmokeShell_SelfBuff|20000|예|
|104070.2|Fake_AvoidChanceUp|3000|예|
|104070.3|Fake_Off|3000|아니오|
|104071.1|Fake_On|500|아니오|

1초 이내 타이머 후보는 103050 500ms, 104071 300ms다. 등록 조건과 첫 실행 시각은 별도다.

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
|103040|103041.1 GetDamageR|피해 처리 시 원 시전자 조회|
|103050|—|직접 피해 없음. 후속 작업별 판정|
|104040|—|직접 피해 없음. 후속 작업별 판정|
|104042|—|직접 피해 없음. 후속 작업별 판정|
|104050|—|직접 피해 없음. 후속 작업별 판정|
