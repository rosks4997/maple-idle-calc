# 다크나이트 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/dark-knight-combat.json) · [MP JSON](../src/data/dark-knight-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 3. 주스탯 STR, 부스탯 DEX. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **STR + DEX/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 31010, 32010, 33010, 34010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.DarkKnight.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 32020 비홀더는 30초 쿨이다. 32020 투사체의 자식 32021·34060은 별도 발사 작업을 확인한다. 비홀더스 리벤지 34060은 32030을 34061로 교체한다. 34062는 BeholdersRevenge가 1일 때 공격 이벤트로 8500 × 2타와 5초 Off 상태를 만든다. 34064의 22000 타격은 대상 상태를 확인한다.
- 30285 습득 시 궁니르 디센트 34020의 18000 × 2타가 34021의 9000 × 6타로 바뀐다. 두 행을 합산하지 않는다. 리인카네이션은 34050과 웨이브 시작 34052에서 34053 타이머와 34051 피격 분기를 연결한다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|32020|32020|32023|32021, 34060|20000|99999999, 99999999|—|1|
|32021|—|32021|—|99999999|99999999, 99999999|—|6|
|32022|32020|32022|—|20000|접촉|—|6|
|33040|32020|33041|—|20000|1000, 1000|—|6|
|33060|32020|33061|—|20000|접촉|—|—|
|34060|—|34063|—|20000|99999999, 99999999|—|—|
|34061|34063|34064|—|500|100, 100|—|—|
|34062|34063|34064|—|500|100, 100|—|—|
|34063|34063|34064|—|500|100, 100|—|—|
|34064|34063|34064|—|500|100, 100|—|—|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|32030|—|1000|—|$CreatureProjectileCount(FiredCreature,32020) == 1|
|32080|OnAttack|250|—|—|
|33070|OnAttack|300|—|—|
|34051|OnDamage|1000|—|$CreatureFinalStat(TargetCreature, HpRatio) < 10 && $CreatureStateCount(TargetCreature;Reincarnation) > 0|
|34052|OnWaveStart|1000|—|—|
|34053|OnTimer|1000|1000, 1000|$CreatureStateCount(FiredCreature;Reincarnation) > 0 && $CreatureStateCount(FiredCreature;Reincarnation_FinalDamage) < $CreatureStateMaxCount(FiredCreature;Reincarnation_FinalDamage)|
|34061|—|1000|—|$CreatureProjectileCount(FiredCreature,32020) == 1|
|34062|OnAttack|1000|—|$CreatureStateCount(FiredCreature,BeholdersRevenge) == 1|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|31010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|Myself / 3|—|
|31020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|31030.1|ModStatR|Defence, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|31030.2|ModStat|Str, 30|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|—|
|31040.1|ModStatR|MaxHp, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|31040.2|ModStatR|RunSpeedMms, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|32010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|32020.1|CreateProjectile|32020|—|— / —|— / —|500 / — / —|Myself / 1|—|
|32020.2|CreateProjectile|32022|—|— / —|— / —|500 / — / —|Myself / 1|—|
|32020.3|CreateProjectile|33060|—|— / —|— / —|500 / — / —|Myself / 1|Disabled|
|32020.4|CreateProjectile|33040|—|— / —|— / —|500 / — / —|Myself / 1|Disabled|
|32021.1|GetDamageR|700, None, 6|0, 12|— / —|— / —|500 / — / —|Enemy / 1|—|
|32021.2|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1|
|32022.1|ModStat|Weakness, 150|1, 21|Beholder / 1|99999999 / —|— / — / —|Enemy / 1|—|
|32023.1|FireProjectile|32021, 1, True|—|— / —|— / —|— / — / —|Myself / 1|—|
|32030.1|FireProjectile|32020, 1, True|—|— / —|— / —|— / — / —|Myself / 1|—|
|32040.1|ModStatR|Defence, 150|1, 21|HyperBody / 1|15000 / —|200 / — / —|Ally / 0|—|
|32040.2|ModStatR|Attack, 120|1, 21|HyperBody_AttackUp / 1|— / —|200 / — / —|Myself / 0|W1|
|32050.1|ModStat|Str, $CreatureFinalStat(FiredCreature;Defence) * 100 / 1000|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|32060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|32070.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|32080.1|GetDamageR|350, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|33010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|33020.1|GetDamageR|6000, None, 1|0, 12|— / —|— / —|— / — / —|Myself / 12|—|
|33020.2|DashFromMyself|3600, 0, 300, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|33020.3|Stun|—|—|— / —|2500 / —|— / — / —|Parent / 1|P1|
|33020.4|DashFromMyself|3600, 0, 300|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|33030.1|State|—|—|CrossOverChain_Icon / 1|15000 / —|200 / — / —|Myself / 1|—|
|33030.2|ModStatR|Attack, 150|1, 21|CrossOverChain / 1|— / —|— / — / —|Parent / 1|P1, W1, WatchCondition, #HpRatioMoreOrEqual(500)|
|33030.3|ModStat|Toughness, 100|1, 21|CrossOverChain_2 / 1|— / —|— / — / —|Parent / 1|P1, W1, WatchCondition, #HpRatioLess(500)|
|33040.1|ModSkillEnabled|32020, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|33041.1|GetDamageR|600, Dot, 1|0, 21|— / —|— / —|— / — / —|Enemy / 1|—|
|33050.1|ModSkillProjectile|32021, MaxTargetCount, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|33050.2|ModSkillStat|32021, 1, FinalDamage, 1000|3, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|33060.1|ModSkillEnabled|32020, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|33061.1|ModStatR|Attack, 150|1, 22|BeholdersBuff / 1|99999999 / —|— / — / —|Ally / 1|IsSticky|
|33061.2|ModStat|AttackPowerToBoss, 200|—|BeholdersBuff_2 / 1|99999999 / —|— / — / —|Ally / 1|Disabled|
|33070.1|ModStat|CriticalChance, 100|1, 22|LordOfDarkness / 1|8000 / —|— / — / —|Myself / 1|—|
|33070.2|GetHealByMaxHpR|15|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|33070.3|ModStat|CriticalPower, 400|1, 22|LordOfDarkness_2 / 1|— / —|— / — / —|Parent / 1|P1, W1|
|33080.1|ModStat|DebuffResist, 15|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|34020.1|GetDamageR|18000, None, 2|0, 12|— / —|— / —|— / 600 / —|Enemy / 1|—|
|34021.1|GetDamageR|9000, None, 6|0, 12|— / —|— / —|— / 600 / —|Enemy / 1|—|
|34030.1|ModStatR|Attack, 300|1, 21|DarkResonance / 1|20000 / —|— / — / —|Myself / 1|—|
|34030.2|ModStat|AttackPowerToBoss, 200|1, 21|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|34040.1|GetDamageR|65000, None, 1|0, 12|— / —|— / —|— / 900 / —|FiredTargetPlatform / 9|—|
|34040.2|Dispel|Random, 1|—|— / —|— / —|— / 900 / —|Enemy / 1|—|
|34040.3|ModStat|Weakness, 100|—|MagicCrash / 1|15000 / —|— / — / —|Parent / 1|P1, Disabled|
|34050.1|ModStat|MinHpRatio, 1|—|Reincarnation / 1|99999999 / —|— / — / —|Myself / 1|—|
|34050.2|UsePassiveSkill|34053|—|— / —|— / —|— / — / —|Myself / 1|W1|
|34050.3|UsePassiveSkill|34051|—|Reincarnation_Check / 1|99999999 / —|— / — / —|Myself / 1|—|
|34051.1|ClearState|Reincarnation|—|— / —|— / —|— / — / —|Myself / 1|—|
|34051.2|State|—|—|IgnoreDamage / 1|1000 / —|— / — / —|Myself / 1|—|
|34051.3|GetHealByMaxHpR|100|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|34052.1|ModStat|MinHpRatio, 1|—|Reincarnation / 1|99999999 / —|— / — / —|Myself / 1|—|
|34052.2|UsePassiveSkill|34053|—|— / —|— / —|— / — / —|Myself / 1|W1|
|34052.3|UsePassiveSkill|34051|—|Reincarnation_Check / 1|99999999 / —|— / — / —|Myself / 1|—|
|34053.1|ModStat|FinalDamage, 10|1, 22|Reincarnation_FinalDamage / 12|99999999 / —|— / — / —|Myself / 1|—|
|34060.1|ChangeSkill|32030, 34061|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34060.2|State|—|—|BeholdersRevenge / 1|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureProjectileCount(FiredCreature,32020) == 1 && $CreatureStateCount(FiredCreature;BeholdersRevenge_Off) == 0|
|34061.1|FireProjectile|32020, 1, True|—|— / —|— / —|— / — / —|Myself / 1|—|
|34061.2|FireProjectile|34060, 1, TRUE|—|— / —|— / —|— / 500 / —|Myself / 1|Disabled|
|34062.1|GetDamageR|8500, Dot, 2|0, 12|— / —|— / —|— / 600 / —|TriggerTarget / 1|—|
|34062.2|State|—|—|BeholdersRevenge_Off / 1|5000 / —|— / — / —|Myself / 1|—|
|34063.1|CreateProjectile|34061, ProjectileCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|34063.2|CreateProjectile|34062, ProjectileCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|34063.3|CreateProjectile|34063, ProjectileCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|34063.4|CreateProjectile|34064, ProjectileCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|34064.1|GetDamageR|22000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|$CreatureStateCountByFiredCreature(TargetCreature;BeholdersRevenge_CheckDamaged) == 0|
|34064.2|State|—|—|BeholdersRevenge_CheckDamaged / 1|1000 / —|— / — / —|Enemy / 1|—|
|34070.1|ModStat|Toughness, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34070.2|ModStat|FinalDamage, 180|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34080.1|ModSkillStat|32080, 1, FinalDamage, 5000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34090.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34090.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34100.1|ModSkillStat|33041, 1, FinalDamage, 400|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34100.2|ModSkillStat|33020, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|34100.3|ModSkillStat|32021, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|31010|슬래시 블러스트|—|시전|15|—|1000|600|260×2 F21|
|31020|워리어 리프|미션 518|OnStart|0|—|—|—|—|
|31030|아이언 바디|10|OnStart|0|—|—|—|—|
|31040|워리어 마스터리|15|OnStart|0|—|—|—|—|
|32010|스피어 풀링|30|시전|25|—|1000|600|400×3 F21|
|32020|비홀더|35|시전|30|30000|600|—|—|
|32021|비홀더 쇼크 연계 32021|—|연계|0|—|—|—|700×6 F12|
|32022|비홀더 연계 32022|—|연계|0|—|—|—|—|
|32023|비홀더 연계 32023|—|연계|0|—|—|—|—|
|32030|비홀더 쇼크|40|시전|40|18000|1000|600|—|
|32040|하이퍼 바디|45|시전|45|30000|600|0|—|
|32050|아이언 월|38|OnStart|0|—|—|—|—|
|32060|웨폰 마스터리|43|OnStart|0|—|—|—|—|
|32070|웨폰 액셀레이션|33|OnStart|0|—|—|—|—|
|32080|파이널 어택|50|OnAttack|0|—|—|—|350×1 F21|
|33010|라만차 스피어|60|시전|50|—|1000|600|800×5 F21|
|33020|돌진|63|시전|55|22000|900|400|6000×1 F12|
|33030|크로스 오버 체인|66|시전|65|30000|800|0|—|
|33040|비홀더 도미넌트|60|OnStart|0|—|—|—|—|
|33041|비홀더 도미넌트 연계 33041|—|연계|0|—|—|—|600×1 F21|
|33050|비홀더 쇼크 강화|75|OnStart|0|—|—|—|—|
|33060|비홀더스 버프|69|OnStart|0|—|—|—|—|
|33061|비홀더스 버프 연계 33061|—|연계|0|—|—|—|—|
|33070|로드 오브 다크니스|72|OnAttack|0|3000|—|—|—|
|33080|인듀어|74|OnStart|0|—|—|—|—|
|34010|다크 임페일|100|시전|130|—|1000|400|2900×5 F21|
|34020|궁니르 디센트|103|시전|150|13000|1000|0|18000×2 F12|
|34021|궁니르 디센트 연계 34021|—|시전|150|13000|1000|0|9000×6 F12|
|34030|다크 레조넌스|115|시전|110|32000|1000|600|—|
|34040|매직 크래쉬|117|시전|120|28000|1400|0|65000×1 F12|
|34050|리인카네이션|107|OnStart|0|—|—|—|—|
|34051|리인카네이션 연계 34051|—|OnDamage|0|—|—|—|—|
|34052|리인카네이션 연계 34052|—|OnWaveStart|0|—|—|—|—|
|34053|리인카네이션 연계 34053|—|OnTimer|0|—|—|—|—|
|34060|비홀더스 리벤지|110|OnStart|0|5000|—|—|—|
|34061|비홀더스 리벤지 연계 34061|—|시전|40|18000|1000|600|—|
|34062|비홀더스 리벤지 연계 34062|—|OnAttack|0|—|—|—|8500×2 F12|
|34063|비홀더스 리벤지 연계 34063|—|연계|0|—|—|—|—|
|34064|비홀더스 리벤지 연계 34064|—|연계|0|—|—|—|22000×1 F12|
|34070|스탠스|125|OnStart|0|—|—|—|—|
|34080|어드밴스드 파이널 어택|105|OnStart|0|—|—|—|—|
|34090|어드밴스드 웨폰 마스터리|120|OnStart|0|—|—|—|—|
|34100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 34010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 34010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 30015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 30025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 30055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 30065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 30115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 30125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 30175|StatData|SkillPower|150|—|150|
|시작 상시|30035 / 30035|ModStatR|Defence|100|—|100|
|시작 상시|30045 / 30045|ModStatR|RunSpeedMms|50|—|50|
|시작 상시|31030 / —|ModStatR|Defence|150|22|204|
|시작 상시|31030 / —|ModStat|Str|30|22|40|
|시작 상시|31040 / —|ModStatR|MaxHp|100|22|136|
|시작 상시|31040 / —|ModStatR|RunSpeedMms|100|22|136|
|시작 조건·재계산|32050 / —|ModStat|Str|$CreatureFinalStat(FiredCreature;Defence) * 100 / 1000|22|동적|
|시작 상시|32060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|32070 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|33080 / —|ModStat|DebuffResist|15|22|20|
|시작 상시|34050 / —|ModStat|MinHpRatio|1|—|1|
|초기 타이머 후보|34053 / —|ModStat|FinalDamage|10|22|13|
|시작 상시|34070 / —|ModStat|Toughness|50|22|68|
|시작 상시|34070 / —|ModStat|FinalDamage|180|22|244|
|시작 상시|34090 / —|ModStat|SkillPower|150|22|204|
|시작 상시|34090 / —|ModStat|MaxDamageRatio|300|22|408|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|30010|31010|30010|31010 op1 GiveDamagePower1 +15%|
|14|30015|—|—|직접 MainStat +30|
|15|30020|31010|30020|31010 op1 대상 수 +1|
|17|30025|—|—|직접 CriticalChance +50|
|19|30030|31010|30030|31010 op1 GiveDamagePower1 +20%|
|21|30035|31030|30035|ModStatR Defence 100|
|22|30040|31010|30040|31010 op1 대상 수 +1|
|24|30045|31040|30045|ModStatR RunSpeedMms 50|
|26|30050|31010|30050|31010 op1 GiveDamagePower1 +20%|
|28|30055|—|—|직접 BaseAttackPower +150|
|32|30060|32010|30060|32010 op1 GiveDamagePower1 +15%|
|34|30065|—|—|직접 HitChance +5|
|37|30070|32010|30070|32010 op1 대상 수 +1|
|39|30075|32020|30075|32022 op1 ModStat Values[1] +100|
|42|30080|32010|30080|32010 op1 GiveDamagePower1 +20%|
|44|30085|32030|30085|32021 op1 GiveDamagePower1 +50%|
|47|30090|32010|30090|32010 op1 AttackPowerToBoss +150|
|49|30095|32040|30095|32040 op0 DurationMs +50%|
|52|30100|32010|30100|32010 op1 GiveDamagePower1 +20%|
|54|30105|32080|30105|32080 op1 GiveDamagePower1 +50%|
|56|30110|32010|30110|32010 op1 타수 +1|
|58|30115|—|—|직접 MaxDamageRatio +100|
|62|30120|33010|30120|33010 op1 GiveDamagePower1 +10%|
|64|30125|—|—|직접 BaseAttackMaxHitCount +1|
|66|30130|33010|30130|33010 op1 GiveDamagePower1 +11%|
|68|30135|33020|30135|33020 op1 GiveDamagePower1 +80%|
|71|30140|33010|30140|33010 op1 AttackPowerToBoss +100|
|73|30145|33030|30145|33030 op2 ModStatR Values[1] +100%|
|76|30150|33010|30150|33010 op1 GiveDamagePower1 +12%|
|78|30155|33040|30155|33041 op1 GiveDamagePower1 +50%|
|80|30160|33010|30160|33010 op1 GiveDamagePower1 +13%|
|82|30165|33060|30165|33061 op2 활성화 ModStat AttackPowerToBoss,200|
|84|30170|33010|30170|33010 op1 AttackPowerToBoss +100|
|86|30175|—|—|직접 SkillPower +150|
|88|30180|33010|30180|33010 op1 GiveDamagePower1 +14%|
|90|30185|33020|30185|33020 op0 SkillCoolTimeMs -30%|
|92|30190|33010|30190|33010 op1 GiveDamagePower1 +15%|
|94|30195|33040|30195|투사체 33040 MaxTargetCount 3 변화|
|96|30200|33010|30200|33010 op1 타수 +1|
|98|30205|33060|30205|33061 op1 ModStatR Values[1] +50%|
|102|30210|34010|30210|34010 op1 GiveDamagePower1 +10%|
|104|30215|32020|30215|32020 op0 SkillCoolTimeMs -30%|
|106|30220|34010|30220|34010 op1 GiveDamagePower1 +11%|
|108|30225|34020|30225|34020 op1 GiveDamagePower1 +50%, 34021 op0 GiveDamagePower1 +50%|
|111|30230|34010|30230|34010 op1 AttackPowerToBoss +100|
|113|30235|34080|30235|34080 op1 ModSkillStat Values[3] +100%|
|116|30240|34010|30240|34010 op1 GiveDamagePower1 +12%|
|118|30245|34050|30245|34051 op3 활성화 GetHealByMaxHpR 100, 34053 op1 ModStat Values[1] +100%|
|120|30250|34010|30250|34010 op1 GiveDamagePower1 +13%|
|122|30255|34060|30255|34062 op1 GiveDamagePower1 +50%|
|124|30260|34010|30260|34010 op1 AttackPowerToBoss +100|
|126|30265|34040|30265|34040 op3 활성화 ModStat Weakness,100|
|128|30270|34010|30270|34010 op1 GiveDamagePower1 +14%|
|130|30275|34030|30275|34030 op1 DurationMs +40%|
|132|30280|34010|30280|34010 op1 GiveDamagePower1 +15%|
|134|30285|34020|30285|스킬 교체 34020 → 34021|
|136|30290|34010|30290|34010 op1 타수 +1|
|138|30295|34060|30295|34061 op2 활성화 FireProjectile 34060,1,TRUE|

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
- 비홀더 자식 투사체의 실제 동시 명중 수와 리인카네이션 발동 프레임


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

32030 또는 34061 op1 → 투사체 32020 → 32023 → 투사체 32021 → 32021 피해 700 × 6타다. 기존 비홀더가 필요하다. 30295로 34061 op2가 열리면 큐 500ms 뒤 34060 → 34063도 발사한다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ChangeSkill|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|
|FireProjectile|기존 투사체를 찾아 발사 횟수만큼 즉시 판정을 요청한다. 네 번째 값이 양수면 그만큼 ms 뒤 예약한다. 세 번째 값이 참이면 다음 정기 틱 시각을 재설정한다.|0x71A8670, 0x71A87DA, 0x71A883C, 0x71A8873, 0x7A5AF10, 0x7A5AFDB, 0x7A5AFFB, 0x7A5B020|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|30195.1|ModSkillProjectile|33040 MaxTargetCount 6 → 9|99999999 / 0 / —|OnStart, M30195, IsSticky|
|33050.1|ModSkillProjectile|32021 MaxTargetCount 6 → 9|99999999 / 0 / —|OnStart, IsSticky|
|30285.1|ChangeSkill|34020 → 34021, 작업 종료 시 복귀|99999999 / 0 / —|OnStart, M30285, IsSticky|
|34060.1|ChangeSkill|32030 → 34061, 작업 종료 시 복귀|99999999 / 0 / —|OnStart, IsSticky|
|32023.1|FireProjectile|32021 → [32021], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999']|— / 0 / —|linked|
|32030.1|FireProjectile|32020 → [32023], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999']|— / 0 / —|cast, $CreatureProjectileCount(FiredCreature,32020) == 1|
|34061.1|FireProjectile|32020 → [32023], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999']|— / 0 / —|cast, $CreatureProjectileCount(FiredCreature,32020) == 1|
|34061.2|FireProjectile|34060 → [34063], 1회, 예약 +0ms, 정기 틱 재설정, 간격 ['99999999', '99999999']|— / 0 / [500]|cast, Disabled, 해금 30295, $CreatureProjectileCount(FiredCreature,32020) == 1|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|HpRatioLess|$CreatureFinalStat(TargetCreature, HpRatio) < {0}|
|HpRatioMoreOrEqual|$CreatureFinalStat(TargetCreature, HpRatio) >= {0}|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|32040.1|HyperBody|15000|예|
|33030.1|CrossOverChain_Icon|15000|예|
|33070.1|LordOfDarkness|8000|예|
|34030.1|DarkResonance|20000|예|
|34040.3|MagicCrash|15000|아니오|
|34051.2|IgnoreDamage|1000|예|
|34062.2|BeholdersRevenge_Off|5000|아니오|
|34064.2|BeholdersRevenge_CheckDamaged|1000|아니오|

1초 이내 타이머 후보는 34053 1000ms다. 등록 조건과 첫 실행 시각은 별도다.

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
|32020|—|직접 피해 없음. 후속 작업별 판정|
|32021|32021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|32022|—|직접 피해 없음. 후속 작업별 판정|
|33040|33041.1 GetDamageR|피해 처리 시 원 시전자 조회|
|33060|—|직접 피해 없음. 후속 작업별 판정|
|34060|—|직접 피해 없음. 후속 작업별 판정|
|34061|34064.1 GetDamageR|피해 처리 시 원 시전자 조회|
|34062|34064.1 GetDamageR|피해 처리 시 원 시전자 조회|
|34063|34064.1 GetDamageR|피해 처리 시 원 시전자 조회|
|34064|34064.1 GetDamageR|피해 처리 시 원 시전자 조회|
