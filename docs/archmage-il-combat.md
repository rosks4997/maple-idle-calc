# 아크메이지(썬,콜) 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/archmage-il-combat.json) · [MP JSON](../src/data/archmage-il-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 4. 주스탯 INT, 부스탯 LUK. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **INT + LUK/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 41010, 42010, 43010, 44010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.ArchMageIL.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 42020은 얼음 속성 또는 기본 공격 플래그를 가진 공격에서 40%로 42021을 호출한다. Ice 기본 최대 5개다. 43050은 대상 Ice 수 × 30을 GiveDamagePower2에, 44090은 번개·얼음에 수 × 40을 GiveDamagePower3에 준다. 40105로 열리는 42021 op3은 수 × 20의 Weakness다. CC 기절과 Ice 상태를 분리한다.
- 40245는 프리징 브레스 44021의 Weakness 150을 연다. 44031은 자기 자신을 제외한 공격 시 30%, 쿨 1초다. 44060의 44061 공격은 생성 후 4초부터 28초까지 7회 예약된다. MP 35% 이상이면 43080이 최종뎀 150과 MP 소모율 100을 함께 켠다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|40105|40105|42021|—|99999999|3000, 3000|—|8|
|43030|43030|43031|—|10000|2000, 2000|—|8|
|44020|44020|44021|—|5000|500, 500|—|10|
|44040|44040|44041|—|6000|500, 500|—|10|
|44060|44060|44061|—|30000|4000, 4000|—|3|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|41011|OnTryAttack|1000|—|$Trigger.SkillIndex == 41010|
|42020|OnAttack|400|—|$Trigger.SkillAttrFlag & SkillAttrFlag.Ice &#124;&#124; $Trigger.DamageFlag & DamageFlag.BaseAttack|
|42080|OnAttack|500|—|—|
|43041|OnTimer|1000|20000, 20000, 1|—|
|43060|OnAttack|250|—|—|
|44031|OnAttack|300|—|$Trigger.SkillIndex != 44031|
|44080|OnAttack|250|—|—|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|41010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 50|Enemy / 1|—|
|41011.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|TriggerTarget / 2|ExcludeTarget|
|41020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|41030.1|ModStatR|Attack, 120|1, 21|MagicGuard / 1|15000 / —|200 / — / —|Myself / 1|—|
|41030.2|ModStatR|Defence, 120|1, 21|MagicGuard_2 / 1|— / —|200 / — / —|Myself / 1|W1|
|41040.1|DashFromMyself|2500, 0, 0, ManualDirection|—|— / —|— / —|— / — / —|Myself / 1|—|
|41040.2|ModCoolTimeR|41040, -500|—|— / —|— / —|— / — / —|Myself / 1|$CheckDungeonType(Campaign) > 0 && $CheckIsTrial() == 0|
|42010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|42020.1|UseSkillToTarget|42021|—|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|42021.1|ModStatR|RunSpeedMms, -60|—|Ice / 5|5000 / —|— / — / —|Enemy / 1|—|
|42021.2|ModStat|AvoidChance, $CreatureStateCount(TargetCreature;Ice) * (0-2)|1, 22|Ice_2 / 1|— / —|— / — / —|Parent / 1|P1, W1|
|42021.3|ModStat|Weakness, $CreatureStateCount(TargetCreature;Ice) * 20|—|Ice_3 / 1|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|42030.1|GetDamageR|1800, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 8|—|
|42040.1|ModStatR|Attack, 200|1, 21|Meditation / 1|15000 / —|200 / — / —|Ally / 0|—|
|42050.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|42060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|42070.1|ModStat|CriticalChance, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|42080.1|GetMpR|15|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|43010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / 300 / —|Myself / 6|—|
|43020.1|GetDamageR|2900, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 8|—|
|43020.2|Frozen|—|—|— / —|2000 / —|— / — / —|Parent / 1|P1|
|43030.1|CreateProjectile|43030, OperationCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|43031.1|GetDamageR|1000, None, 3|0, 12|— / —|— / —|— / 100 / —|Enemy / 1|—|
|43040.1|ModStatR|Defence, 250|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|43040.2|UsePassiveSkill|43041|—|— / —|99999999 / —|— / 100 / —|Myself / 1|IsSticky|
|43041.1|State|—|—|ImmuneDebuff / 1|2000 / —|— / — / —|Myself / 1|—|
|43050.1|ModDamagePipelineStat|0, 0, GiveDamagePower2, $CreatureStateCount(TargetCreature;Ice) * 30|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|43050.2|ModStat|Toughness, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|43060.1|ModStat|Weakness, 120|1, 22|ElementalReset / 1|7000 / —|— / — / —|TriggerTarget / 1|—|
|43070.1|ModStat|CriticalChance, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|43070.2|ModStat|CriticalPower, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|43080.1|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|43080.2|ModStat|MpConsumeRatio, 100|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|44010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / 100|Enemy / 6|—|
|44020.1|CreateProjectile|44020, OperationCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|44021.1|GetDamageR|8000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|44021.2|ModStat|Weakness, 150|—|FreezingBreath_Weakness / 1|30000 / —|— / — / —|Parent / 1|P1, Disabled|
|44030.1|GetDamageR|6000, None, 3|0, 12|— / —|— / —|— / 1000 / —|FiredTargetGround / 7|—|
|44031.1|GetDamageR|9500, Dot, 1|0, 21|— / —|— / —|— / 800 / —|TriggerTarget / 1|Disabled|
|44040.1|CreateProjectile|44040, OperationCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|44041.1|GetDamageR|9000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|WatchCondition, $EnemyCreatureCountInArea(OperationCenterPosition;1400) > 1|
|44041.2|GetDamageR|4500, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|WatchCondition, $EnemyCreatureCountInArea(OperationCenterPosition;1400) == 1|
|44050.1|ModStat|FinalDamage, 150|1, 21|Infinity / 1|15000 / —|1500 / — / —|Myself / 1|—|
|44050.2|ModStatOnTick|FinalDamage, 10, 10|1, 21|InfinityStack / 1|— / 1000|1500 / — / —|Myself / 1|W1|
|44060.1|CreateProjectile|44060|—|— / —|— / —|— / — / —|Myself / 1|—|
|44061.1|GetDamageR|35000, None, 1|0, 12|— / —|— / —|— / 1000 / —|Enemy / 1|—|
|44070.1|ModStat|BuffDurationRatio, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|44080.1|ModStat|FinalDamage, 30|1, 22|ArcaneAim / 5|10000 / —|— / — / —|Myself / 1|—|
|44090.1|ModAttrDamagePipelineStat|Lightning, GiveDamagePower3, $CreatureStateCount(TargetCreature;Ice) * 40|2, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|44090.2|ModAttrDamagePipelineStat|Ice, GiveDamagePower3, $CreatureStateCount(TargetCreature;Ice) * 40|2, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|44100.1|ModSkillStat|43031, 1, FinalDamage, 200|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|44100.2|ModSkillStat|43020, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|44100.3|ModSkillStat|42030, 1, FinalDamage, 1000|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|41010|에너지 볼트|—|시전|15|—|1000|600|260×2 F21|
|41011|에너지 볼트 연계 41011|—|OnTryAttack|0|—|—|—|260×2 F21|
|41020|마나 웨이브|미션 518|OnStart|0|—|—|—|—|
|41030|매직 가드|15|시전|5|30000|600|0|—|
|41040|텔레포트|10|시전|10|10000|300|200|—|
|42010|콜드 빔|30|시전|25|—|1000|600|400×3 F21|
|42020|프리징 이펙트|35|OnAttack|0|—|—|—|—|
|42021|프리징 이펙트 연계 42021|—|연계|0|—|—|—|—|
|42030|썬더 볼트|38|시전|45|18000|1000|600|1800×3 F12|
|42040|메디테이션|40|시전|50|30000|600|0|—|
|42050|매직 액셀레이션|33|OnStart|0|—|—|—|—|
|42060|스펠 마스터리|43|OnStart|0|—|—|—|—|
|42070|하이 위즈덤|50|OnStart|0|—|—|—|—|
|42080|MP 이터|45|OnAttack|0|1000|—|—|—|
|43010|아이스 스트라이크|60|시전|50|—|1000|500|800×5 F21|
|43020|글레이셜 월|63|시전|60|22000|1000|600|2900×3 F12|
|43030|썬더 스피어|69|시전|75|30000|1000|800|—|
|43031|썬더 스피어 연계 43031|—|연계|0|—|—|—|1000×3 F12|
|43040|엘리멘탈 어댑팅|60|OnStart|0|—|—|—|—|
|43041|엘리멘탈 어댑팅 연계 43041|—|OnTimer|0|—|—|—|—|
|43050|프로즌 브레이크|66|OnStart|0|—|—|—|—|
|43060|엘리멘탈 리셋|72|OnAttack|0|—|—|—|—|
|43070|매직 크리티컬|74|OnStart|0|—|—|—|—|
|43080|엘리먼트 앰플리피케이션|75|OnStart|0|—|—|—|—|
|44010|체인 라이트닝|100|시전|130|—|1000|500|2900×5 F21|
|44020|프리징 브레스|103|시전|150|40000|1500|1000|—|
|44021|프리징 브레스 연계 44021|—|연계|0|—|—|—|8000×1 F12|
|44030|블리자드|105|시전|105|33000|1300|300,400,500|6000×3 F12|
|44031|블리자드 연계 44031|—|OnAttack|0|1000|—|—|9500×1 F21 해금 필요|
|44040|프로즌 오브|107|시전|110|23000|1300|700|—|
|44041|프로즌 오브 연계 44041|—|연계|0|—|—|—|9000×1 F12, 4500×1 F12|
|44050|인피니티|110|시전|90|30000|600|0|—|
|44060|엘퀴네스|115|시전|180|80000|1200|600|—|
|44061|엘퀴네스 연계 44061|—|연계|0|—|—|—|35000×1 F12|
|44070|마스터 매직|117|OnStart|0|—|—|—|—|
|44080|아케인 에임|120|OnAttack|0|—|—|—|—|
|44090|프로스트 이펙트|125|OnStart|0|—|—|—|—|
|44100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 44010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 44010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 40015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 40025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 40055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 40065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 40115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 40125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 40175|StatData|SkillPower|150|—|150|
|시작 조건·재계산|40095 / 40095|ModStat|AttackSpeed|70|—|70|
|시작 상시|42050 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|42060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|42070 / —|ModStat|CriticalChance|80|22|108|
|시작 상시|43040 / —|ModStatR|Defence|250|22|340|
|시작 상시|43050 / —|ModStat|Toughness|50|22|68|
|시작 상시|43070 / —|ModStat|CriticalChance|80|22|108|
|시작 상시|43070 / —|ModStat|CriticalPower|120|22|163|
|시작 조건·재계산|43080 / —|ModStat|FinalDamage|150|22|204|
|시작 조건·재계산|43080 / —|ModStat|MpConsumeRatio|100|—|100|
|시작 상시|44070 / —|ModStat|BuffDurationRatio|100|22|136|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|40010|41010|40010|41010 op0 GiveDamagePower1 +15%, 41011 op0 GiveDamagePower1 +15%|
|14|40015|—|—|직접 MainStat +30|
|15|40020|41010|40020|41011 op0 대상 수 +1|
|17|40025|—|—|직접 CriticalChance +50|
|19|40030|41010|40030|41010 op0 GiveDamagePower1 +20%, 41011 op0 GiveDamagePower1 +20%|
|21|40035|41030|40035|41030 op0 SkillCoolTimeMs -30%|
|22|40040|41010|40040|41011 op0 대상 수 +1|
|24|40045|41040|40045|41040 op0 SkillCoolTimeMs -30%|
|26|40050|41010|40050|41010 op0 GiveDamagePower1 +20%, 41011 op0 GiveDamagePower1 +20%|
|28|40055|—|—|직접 BaseAttackPower +150|
|32|40060|42010|40060|42010 op1 GiveDamagePower1 +15%|
|34|40065|—|—|직접 HitChance +5|
|37|40070|42010|40070|42010 op1 대상 수 +1|
|39|40075|42030|40075|42030 op1 GiveDamagePower1 +70%|
|42|40080|42010|40080|42010 op1 GiveDamagePower1 +20%|
|44|40085|42040|40085|42040 op1 DurationMs +30%|
|47|40090|42010|40090|42010 op1 AttackPowerToBoss +150|
|49|40095|42080|40095|ModStat AttackSpeed 70|
|52|40100|42010|40100|42010 op1 GiveDamagePower1 +20%|
|54|40105|42020|40105|투사체 생성 40105, 42021 op3 활성화 ModStat Weakness,$CreatureStateCount(TargetCreature;Ice) * 20|
|56|40110|42010|40110|42010 op1 타수 +1|
|58|40115|—|—|직접 MaxDamageRatio +100|
|62|40120|43010|40120|43010 op1 GiveDamagePower1 +10%|
|64|40125|—|—|직접 BaseAttackMaxHitCount +1|
|66|40130|43010|40130|43010 op1 GiveDamagePower1 +11%|
|68|40135|43020|40135|43020 op1 GiveDamagePower1 +80%|
|71|40140|43010|40140|43010 op1 AttackPowerToBoss +100|
|73|40145|43030|40145|43031 op1 GiveDamagePower1 +50%|
|76|40150|43010|40150|43010 op1 GiveDamagePower1 +12%|
|78|40155|43030|40155|43030 op0 SkillCoolTimeMs -30%|
|80|40160|43010|40160|43010 op1 GiveDamagePower1 +13%|
|82|40165|43060|40165|43060 op0 SkillTriggerRatio +100%|
|84|40170|43010|40170|43010 op1 AttackPowerToBoss +100|
|86|40175|—|—|직접 SkillPower +150|
|88|40180|43010|40180|43010 op1 GiveDamagePower1 +14%|
|90|40185|43020|40185|43020 op0 SkillCoolTimeMs -30%|
|92|40190|43010|40190|43010 op1 GiveDamagePower1 +15%|
|94|40195|43030|40195|43031 op1 AttackPowerExcludeBoss +1000|
|96|40200|43010|40200|43010 op1 타수 +1|
|98|40205|43050|40205|43050 op1 ModDamagePipelineStat Values[3] 설정 $CreatureStateCount(TargetCreature;Ice) * 50|
|102|40210|44010|40210|44010 op1 GiveDamagePower1 +10%|
|104|40215|43030|40215|투사체 43030 TickTimeMs[0] -30%, 투사체 43030 TickTimeMs[1] -30%|
|106|40220|44010|40220|44010 op1 GiveDamagePower1 +11%|
|108|40225|44020|40225|44021 op1 GiveDamagePower1 +50%|
|111|40230|44010|40230|44010 op1 AttackPowerToBoss +100|
|113|40235|44030|40235|44031 op1 활성화 GetDamageR 9500,Dot,1|
|116|40240|44010|40240|44010 op1 GiveDamagePower1 +12%|
|118|40245|44020|40245|44021 op2 활성화 ModStat Weakness,150|
|120|40250|44010|40250|44010 op1 GiveDamagePower1 +13%|
|122|40255|44040|40255|44041 op0 GiveDamagePower1 +50%|
|124|40260|44010|40260|44010 op1 AttackPowerToBoss +100|
|126|40265|44040|40285|투사체 44040 TickTimeMs[0] -200 변화, 투사체 44040 TickTimeMs[1] -200 변화|
|128|40270|44010|40270|44010 op1 GiveDamagePower1 +14%|
|130|40275|44060|40265|투사체 44060 TickTimeMs[0] -40%, 투사체 44060 TickTimeMs[1] -40%|
|132|40280|44010|40280|44010 op1 GiveDamagePower1 +15%|
|134|40285|44030|40275|44030 op1 GiveDamagePower1 +50%, 44031 op1 GiveDamagePower1 +50%|
|136|40290|44010|40290|44010 op1 타수 +1|
|138|40295|44060|40295|44061 op1 GiveDamagePower1 +50%, 투사체 44060 MaxTargetCount 3 변화|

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
- Ice 중첩의 대상별 갱신과 피해 채널 간 합성


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

Ice는 Frozen과 다르다. 얼음·번개 단일 속성은 44090 중 일치 행만 적용한다. 40105의 Weakness는 별도다. 40205는 43050의 중첩당 30을 50으로 교체한다. 40265만 적용한 44060 간격은 4000 → 2400ms다.

속성이 일치하는 단일 타격에 5중첩을 가정하면 GiveDamagePower2와 3의 곱은 1.15 × 1.20 = **1.38**이다. 교체 마스터리 후에는 1.25 × 1.20 = **1.50**이다. 속성이 일치하지 않으면 채널 3 기여분은 0이다. 별도의 Weakness·최종뎀·채널 1은 이 예시에서 제외했다.

|작업|처리|RVA|
|---|---|---|
|SetSkill|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|
|ModSkillProjectileR|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ModCoolTimeR|진행 중 쿨에 trunc(InitialDurationMs × raw/1000)을 더한다. 남은 시간에 비례하지 않는다.|0x71ABD40, 0x71ABF2C, 0x7303430, 0x72F2DF0, 0x72F75CC, 0x72F75F2|
|Frozen|Frozen은 CC다. ImmuneCcBossNoIcon이면 빙결은 실패하고 직접 피해는 남는다. Ice 카운터와 별개이며 자체 피해 배율은 없다.|0x71A8D20, 0x7610330, 0x76104C3, 0x76104D4|
|ModDamagePipelineStat|스킬·작업 필터로 피해 계산 시 Values[3]을 지정 스탯의 가산 채널에 등록한다. 0/0은 전체다.|0x71AC950, 0x71AC6D0, 0x71ACA4F, 0x71ACA5F, 0x74A4E40, 0x74AB2CE, 0x74AB3CE, 0x74AB54D|
|ModAttrDamagePipelineStat|피해 스킬의 AttrFlag가 일치할 때 Values[2]를 해당 채널에 가산한다. 단일 속성에서 다른 속성 행을 중복 적용하지 않는다.|0x71AB760, 0x71AB560, 0x71AB839, 0x71AB849, 0x74A5D29, 0x74A5D6A, 0x74A5DF6|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|40205.1|SetSkill|43050.1 Value[3] ← $CreatureStateCount(TargetCreature;Ice) * 50|99999999 / 0 / —|OnStart, M40205, IsSticky|
|40215.1|ModSkillProjectileR|43030 TickTimeMs[0] 2000 → 1400|99999999 / 0 / —|OnStart, M40215, IsSticky|
|40215.2|ModSkillProjectileR|43030 TickTimeMs[1] 2000 → 1400|99999999 / 0 / —|OnStart, M40215, IsSticky|
|40265.1|ModSkillProjectileR|44060 TickTimeMs[0] 4000 → 2400|99999999 / 0 / —|OnStart, M40275, IsSticky|
|40265.2|ModSkillProjectileR|44060 TickTimeMs[1] 4000 → 2400|99999999 / 0 / —|OnStart, M40275, IsSticky|
|40285.1|ModSkillProjectile|44040 TickTimeMs[0] 500 → 300|99999999 / 0 / —|OnStart, M40265, IsSticky|
|40285.2|ModSkillProjectile|44040 TickTimeMs[1] 500 → 300|99999999 / 0 / —|OnStart, M40265, IsSticky|
|40295.2|ModSkillProjectile|44060 MaxTargetCount 3 → 6|99999999 / 0 / —|OnStart, M40295, IsSticky|
|41040.2|ModCoolTimeR|41040 쿨 -500 raw (초기 쿨 기준)|— / 0 / —|cast, $CheckDungeonType(Campaign) > 0 && $CheckIsTrial() == 0|
|43020.2|Frozen|챕터 보스 면역, 빙결 자체 ×1|2000 / 0 / —|cast, P1|
|43050.1|ModDamagePipelineStat|0.0 → GiveDamagePower2 가산 $CreatureStateCount(TargetCreature;Ice) * 30|99999999 / 0 / —|OnStart, IsSticky|
|44090.1|ModAttrDamagePipelineStat|Lightning → GiveDamagePower3 가산 $CreatureStateCount(TargetCreature;Ice) * 40|99999999 / 0 / —|OnStart, IsSticky|
|44090.2|ModAttrDamagePipelineStat|Ice → GiveDamagePower3 가산 $CreatureStateCount(TargetCreature;Ice) * 40|99999999 / 0 / —|OnStart, IsSticky|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|41030.1|MagicGuard|15000|예|
|42021.1|Ice|5000|아니오|
|42040.1|Meditation|15000|예|
|43041.1|ImmuneDebuff|2000|예|
|43060.1|ElementalReset|7000|아니오|
|44021.2|FreezingBreath_Weakness|30000|아니오|
|44050.1|Infinity|15000|예|
|44080.1|ArcaneAim|10000|예|

### 보완 후 미확인

- 예상 패널 및 실시간 정보창에서 초기 타이머가 표시되는 정확한 프레임
- 시전자 소멸·웨이브 교체·버프와 피해가 같은 틱일 때의 처리 순서
- 동일 틱 처리 순서와 허수아비의 실제 보스·CC 설정
- 동일 채널 외부 보정과 복합 속성 동시 일치 시 합산 순서

unreleased.json의 제외 스킬과 교집합이 없다. 서버 개방 여부를 보증하지 않는다.

## 투사체 판정 시점

[공통 호출 경로와 검증 예시](job-sim-rules.md#생성발사피해-시점별-판정) · simRules.projectileSnapshot

일반 직접 피해는 GetDamageR.OnBegin(0x71A991F), 지속 피해는 GetDotR.OnTick(0x71A9C46)에서 시전자를 따라간다. 시전자에게 유효한 최종뎀은 피해 처리 중 0x74AE103에서 조회해 한 번만 반영한다. 설치·발사 시 최종뎀을 따로 저장하지 않는다. 고정 간격은 공속으로 나누지 않는다. 주기 식은 다음 예약 시 평가한다.

|투사체|직접 연결된 피해 작업|저장·평가 기준|
|---|---|---|
|40105|—|직접 피해 없음. 후속 작업별 판정|
|43030|43031.1 GetDamageR|피해 처리 시 원 시전자 조회|
|44020|44021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|44040|44041.1 GetDamageR, 44041.2 GetDamageR|피해 처리 시 원 시전자 조회|
|44060|44061.1 GetDamageR|피해 처리 시 원 시전자 조회|
