# 히어로 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/hero-combat.json) · [MP JSON](../src/data/hero-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 1. 주스탯 STR, 부스탯 DEX. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **STR + DEX/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 11010, 12010, 13010, 14010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.Hero.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 12030은 공격 시 40%로 10초짜리 ComboAttack을 얻는다. 기본 최대 5개이고 각 작업은 공격력 40 F22다. 13051은 1개 이상일 때 최종뎀 50을 감시한다. 14020은 5개 이상에서만 6100 × 6타, 쿨 17초다. 스택을 전부 소모한다는 ClearState는 이 스킬에 없다.
- 13040은 15초간 13041을 켠다. 공격 시 35%로 Weakness 200을 10초 부여한다. 14030은 9000 × 3타 뒤 1초마다 1500인 10초 지속 피해와 Weakness 100을 연결한다. 10265는 14040의 Weakness 100을 연다. 14050은 300ms에 첫 7초 최종뎀 120, 이후 14051이 12초 주기로 반복한다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|120300|12034|—|—|99999999|—|—|—|
|120301|12032|—|—|99999999|—|—|—|
|120302|12032|—|—|99999999|—|—|—|
|120303|12032|—|—|99999999|—|—|—|
|120304|12032|—|—|99999999|—|—|—|
|120305|12032|—|—|99999999|—|—|—|
|120310|12032|—|—|99999999|—|—|—|
|120311|12035|—|—|99999999|—|—|—|
|120312|12035|—|—|99999999|—|—|—|
|120313|12035|—|—|99999999|—|—|—|
|120314|12035|—|—|99999999|—|—|—|
|120315|12035|—|—|99999999|—|—|—|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|12030|OnAttack|400|—|—|
|12031|OnTimer|1000|200, 200|—|
|12032|OnState|1000|—|$Trigger.StateName == 'ComboAttack' && $CreatureStateCount(UsedCreature;ComboAttack) > $CreatureStateCount(UsedCreature;ComboAttack_Effect)|
|12033|OnStateEnd|1000|—|$Trigger.StateName == 'ComboAttack' && $CreatureStateCount(UsedCreature;ComboAttack) == 0|
|12070|OnAttack|250|—|—|
|13041|OnAttack|350|—|—|
|13051|OnState|1000|—|$Trigger.StateName == 'ComboAttack'|
|14020|—|1000|—|$CreatureStateCount(FiredCreature;ComboAttack) >= 5|
|14050|OnTimer|1000|300, 300|—|
|14051|OnTimer|1000|12000, 12000|—|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|11010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|Myself / 3|—|
|11020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|11030.1|ModStatR|Defence, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|11030.2|ModStat|Str, 30|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|—|
|11040.1|ModStatR|MaxHp, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|11040.2|ModStatR|RunSpeedMms, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|12010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|12020.1|GetDamageR|#FlashSlash(3500), None, 1|0, 12|— / —|— / —|— / — / —|Myself / 7|—|
|12030.1|ModStatR|Attack, 40|1, 22|ComboAttack / 5|10000 / —|— / — / —|Myself / 1|—|
|12030.2|ModStat|PiercePower, $CreatureStateCount(FiredCreature;ComboAttack) * 10|—|ComboAttack3 / 1|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|12031.1|UsePassiveSkill|12032|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|12031.2|UsePassiveSkill|12033|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|12031.3|UseSkill|12034|—|— / —|— / —|— / — / —|Myself / 1|—|
|12031.4|ModRemainTriggerTime|12031, 99999999|—|— / —|— / —|— / — / —|Myself / 1|—|
|12032.1|CreateProjectile|120301|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 1|
|12032.2|CreateProjectile|120302|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 2|
|12032.3|CreateProjectile|120303|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 3|
|12032.4|CreateProjectile|120304|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 4|
|12032.5|CreateProjectile|120305|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 5|
|12032.6|CreateProjectile|120310|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) == 6|
|12032.7|DestroyProjectile|FALSE, 120300|—|— / —|— / —|— / — / —|Parent / 1|P6|
|12032.8|UseSkill|12035|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;ComboAttack) > 5 && $CreatureStateCount(UsedCreature;ComboAttack) == $CreatureStateMaxCount(UsedCreature;ComboAttack)|
|12032.9|State|—|—|ComboAttack_Effect / 10|99999999 / —|— / — / —|Myself / 1|—|
|12033.1|DestroyProjectile|FALSE, 120301|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.2|DestroyProjectile|FALSE, 120302|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.3|DestroyProjectile|FALSE, 120303|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.4|DestroyProjectile|FALSE, 120304|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.5|DestroyProjectile|FALSE, 120305|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.6|DestroyProjectile|FALSE, 120311|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.7|DestroyProjectile|FALSE, 120312|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.8|DestroyProjectile|FALSE, 120313|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.9|DestroyProjectile|FALSE, 120314|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.10|DestroyProjectile|FALSE, 120315|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.11|DestroyProjectile|FALSE, 120310|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.12|ClearState|ComboAttack_Effect|—|— / —|— / —|— / — / —|Myself / 1|—|
|12033.13|UseSkill|12034|—|— / —|— / —|— / — / —|Myself / 1|—|
|12034.1|CreateProjectile|120300|—|— / —|99999999 / —|— / — / —|Myself / 1|—|
|12035.1|DestroyProjectile|FALSE, 120301|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.2|DestroyProjectile|FALSE, 120302|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.3|DestroyProjectile|FALSE, 120303|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.4|DestroyProjectile|FALSE, 120304|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.5|DestroyProjectile|FALSE, 120305|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.6|CreateProjectile|120311|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.7|CreateProjectile|120312|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.8|CreateProjectile|120313|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.9|CreateProjectile|120314|—|— / —|— / —|— / — / —|Myself / 1|—|
|12035.10|CreateProjectile|120315|—|— / —|— / —|— / — / —|Myself / 1|—|
|12040.1|ModStatR|Attack, 100|1, 21|SpiritBladeAttack / 1|20000 / —|— / — / —|Ally / 0|—|
|12040.2|ModStat|Toughness, 80|1, 21|SpiritBladeToughness / 1|— / —|— / — / —|Myself / 0|W1|
|12050.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|12060.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|12070.1|GetDamageR|350, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|12080.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|13020.1|GetDamageR|2500, None, 4|0, 12|— / —|— / —|— / — / 80|Myself / 8|—|
|13030.1|GetDamageR|6000, None, 1|0, 12|— / —|— / —|— / — / —|Myself / 12|—|
|13030.2|DashFromMyself|3600, 0, 300, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|13030.3|Stun|—|—|— / —|2500 / —|— / — / —|Parent / 1|P1|
|13030.4|DashFromMyself|3600, 0, 300|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|13040.1|UsePassiveSkill|13041|—|ScaringSword / 1|15000 / —|— / — / —|Myself / 1|—|
|13041.1|ModStat|Weakness, 200|1, 21|ScaringSword_Weakness / 1|10000 / —|— / — / —|TriggerTarget / 1|—|
|13041.2|ModStatR|Attack, -100|1, 21|ScaringSword_AttackDown / 1|— / —|— / — / —|Parent / 1|P1, W1|
|13050.1|ModSkill|12030, 0, SkillTriggerRatio, 100|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13050.2|UsePassiveSkill|13051|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13051.1|ModStat|FinalDamage, 50|1, 22|ComboAttack2 / 5|99999999 / —|— / — / —|Myself / 1|WatchCondition, ExpireOnConditionFail, $CreatureStateCount(FiredCreature;ComboAttack) >= 1|
|13060.1|ModStat|HpRegenRatio, 10|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13060.2|ModStat|MpRegenRatio, 5|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13070.1|ModStat|CriticalChance, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13070.2|ModStat|AttackPowerInCc, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|13080.1|ModStat|DebuffResist, 15|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|14020.1|GetDamageR|6100, None, 6|0, 12|— / —|— / —|— / — / —|Myself / 12|—|
|14030.2|GetDamageR|9000, None, 3|0, 12|— / —|— / —|— / 1000 / —|FiredTargetGround / 10|SyncQueueDelayBySkillSpeed|
|14030.3|GetDotR|1500|0, 12|Incising_Dot / 1|10000 / 1000|— / — / —|Parent / 1|P2|
|14030.4|ModStat|Weakness, 100|1, 21|Incising_Weakness / 1|— / —|— / — / —|Parent / 1|P3, W3|
|14040.1|GetDamageR|65000, None, 1|0, 12|— / —|— / —|— / 900 / —|FiredTargetPlatform / 9|—|
|14040.2|Dispel|Random, 1|—|— / —|— / —|— / 900 / —|Enemy / 1|—|
|14040.3|ModStat|Weakness, 100|—|MagicCrash / 1|15000 / —|— / — / —|Parent / 1|P1, Disabled|
|14050.1|ModStat|FinalDamage, 120|1, 22|Enrage / 1|7000 / —|— / — / —|Myself / 1|—|
|14050.2|ModStat|CriticalPower, 150|1, 22|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|14050.3|UsePassiveSkill|14051|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14050.4|ModRemainTriggerTime|14050, 99999999|—|— / —|— / —|— / 100 / —|Myself / 1|—|
|14051.1|ModStat|FinalDamage, 120|1, 22|Enrage / 1|7000 / —|— / — / —|Myself / 1|—|
|14051.2|ModStat|CriticalPower, 150|1, 22|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|14060.1|ModStateMaxStack|ComboAttack, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14060.2|ModStateMaxStack|ComboAttack2, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14070.1|ModStat|Toughness, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14070.2|ModStat|FinalDamage, 180|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14080.1|ModSkillStat|12070, 1, FinalDamage, 5000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14090.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14090.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14100.1|ModSkillStat|13020, 1, FinalDamage, 200|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14100.2|ModSkillStat|13030, 1, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|14100.3|ModSkillStat|12020, 0, FinalDamage, 800|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|11010|슬래시 블러스트|—|시전|15|—|1000|600|260×2 F21|
|11020|워리어 리프|미션 518|OnStart|0|—|—|—|—|
|11030|아이언 바디|10|OnStart|0|—|—|—|—|
|11040|워리어 마스터리|15|OnStart|0|—|—|—|—|
|12010|브랜디쉬|30|시전|25|—|1000|600|400×3 F21|
|12020|플래시 슬래시|35|시전|40|16000|1000|600|#FlashSlash(3500)×1 F12|
|12030|콤보 어택|45|OnAttack|0|—|—|—|—|
|12031|콤보 어택 연계 12031|—|OnTimer|0|—|—|—|—|
|12032|콤보 어택 연계 12032|—|OnState|0|—|—|—|—|
|12033|콤보 어택 연계 12033|—|OnStateEnd|0|—|—|—|—|
|12034|콤보 어택 연계 12034|—|연계|0|—|—|—|—|
|12035|콤보 어택 연계 12035|—|연계|0|—|—|—|—|
|12040|스피릿 블레이드|40|시전|60|45000|1000|600|—|
|12050|웨폰 마스터리|43|OnStart|0|—|—|—|—|
|12060|웨폰 액셀레이션|33|OnStart|0|—|—|—|—|
|12070|파이널 어택|50|OnAttack|0|—|—|—|350×1 F21|
|12080|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|13010|브레이브 슬래시|60|시전|50|—|1000|600|800×5 F21|
|13020|오라 블레이드|69|시전|60|16000|1000|400|2500×4 F12|
|13030|돌진|63|시전|55|22000|900|600|6000×1 F12|
|13040|스카링 소드|66|시전|45|30000|1000|600|—|
|13041|스카링 소드 연계 13041|—|OnAttack|0|—|—|—|—|
|13050|콤보 시너지|75|OnStart|0|—|—|—|—|
|13051|콤보 시너지 연계 13051|—|OnState|0|—|—|—|—|
|13060|셀프 리커버리|60|OnStart|0|—|—|—|—|
|13070|찬스 어택|72|OnStart|0|—|—|—|—|
|13080|인듀어|74|OnStart|0|—|—|—|—|
|14010|레이징 블로우|100|시전|130|—|1000|400|2900×5 F21|
|14020|인핸스 레이징 블로우|107|시전|180|17000|1000|400|6100×6 F12|
|14030|인사이징|103|시전|150|17000|1400|0|9000×3 F12|
|14040|매직 크래쉬|117|시전|120|28000|1400|0|65000×1 F12|
|14050|인레이지|115|OnTimer|0|—|—|—|—|
|14051|인레이지 연계 14051|—|OnTimer|0|—|—|—|—|
|14060|어드밴스드 콤보|110|OnStart|0|—|—|—|—|
|14070|스탠스|125|OnStart|0|—|—|—|—|
|14080|어드밴스드 파이널 어택|105|OnStart|0|—|—|—|—|
|14090|컴뱃 마스터리|120|OnStart|0|—|—|—|—|
|14100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 14010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 14010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 10015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 10025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 10055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 10065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 10115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 10125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 10175|StatData|SkillPower|150|—|150|
|시작 상시|10035 / 10035|ModStatR|Defence|100|—|100|
|시작 상시|10045 / 10045|ModStatR|RunSpeedMms|50|—|50|
|시작 조건·재계산|10205 / 10205|ModStat|FinalDamage|50|—|50|
|시작 상시|11030 / —|ModStatR|Defence|150|22|204|
|시작 상시|11030 / —|ModStat|Str|30|22|40|
|시작 상시|11040 / —|ModStatR|MaxHp|100|22|136|
|시작 상시|11040 / —|ModStatR|RunSpeedMms|100|22|136|
|시작 상시|12050 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|12060 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|12080 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|13060 / —|ModStat|HpRegenRatio|10|22|13|
|시작 상시|13060 / —|ModStat|MpRegenRatio|5|22|6|
|시작 상시|13070 / —|ModStat|CriticalChance|80|22|108|
|시작 상시|13070 / —|ModStat|AttackPowerInCc|120|22|163|
|시작 상시|13080 / —|ModStat|DebuffResist|15|22|20|
|초기 타이머 후보|14050 / —|ModStat|FinalDamage|120|22|163|
|초기 타이머 후보|14050 / —|ModStat|CriticalPower|150|22|204|
|시작 상시|14070 / —|ModStat|Toughness|50|22|68|
|시작 상시|14070 / —|ModStat|FinalDamage|180|22|244|
|시작 상시|14090 / —|ModStat|SkillPower|150|22|204|
|시작 상시|14090 / —|ModStat|MaxDamageRatio|300|22|408|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|10010|11010|10010|11010 op1 GiveDamagePower1 +15%|
|14|10015|—|—|직접 MainStat +30|
|15|10020|11010|10020|11010 op1 대상 수 +1|
|17|10025|—|—|직접 CriticalChance +50|
|19|10030|11010|10030|11010 op1 GiveDamagePower1 +20%|
|21|10035|11030|10035|ModStatR Defence 100|
|22|10040|11010|10040|11010 op1 대상 수 +1|
|24|10045|11040|10045|ModStatR RunSpeedMms 50|
|26|10050|11010|10050|11010 op1 GiveDamagePower1 +20%|
|28|10055|—|—|직접 BaseAttackPower +150|
|32|10060|12010|10060|12010 op1 GiveDamagePower1 +15%|
|34|10065|—|—|직접 HitChance +5|
|37|10070|12010|10070|12010 op1 대상 수 +1|
|39|10075|12020|10075|12020 op0 GiveDamagePower1 +50%|
|42|10080|12010|10080|12010 op1 GiveDamagePower1 +20%|
|44|10085|12040|10085|12040 op0 SkillCoolTimeMs -30%|
|47|10090|12010|10090|12010 op1 AttackPowerToBoss +150|
|49|10095|12030|10095|12030 op1 ModStatR Values[1] +15|
|52|10100|12010|10100|12010 op1 GiveDamagePower1 +20%|
|54|10105|12070|10105|12070 op1 GiveDamagePower1 +50%|
|56|10110|12010|10110|12010 op1 타수 +1|
|58|10115|—|—|직접 MaxDamageRatio +100|
|62|10120|13010|10120|13010 op1 GiveDamagePower1 +10%|
|64|10125|—|—|직접 BaseAttackMaxHitCount +1|
|66|10130|13010|10130|13010 op1 GiveDamagePower1 +11%|
|68|10135|13030|10135|13030 op1 GiveDamagePower1 +80%|
|71|10140|13010|10140|13010 op1 AttackPowerToBoss +100|
|73|10145|13020|10145|13020 op1 GiveDamagePower1 +50%|
|76|10150|13010|10150|13010 op1 GiveDamagePower1 +12%|
|78|10155|13040|10155|13041 op1 ModStat Values[1] +80|
|80|10160|13010|10160|13010 op1 GiveDamagePower1 +13%|
|82|10165|13050|10165|13051 op1 ModStat Values[1] +10|
|84|10170|13010|10170|13010 op1 AttackPowerToBoss +100|
|86|10175|—|—|직접 SkillPower +150|
|88|10180|13010|10180|13010 op1 GiveDamagePower1 +14%|
|90|10185|13030|10185|13030 op0 SkillCoolTimeMs -30%|
|92|10190|13010|10190|13010 op1 GiveDamagePower1 +15%|
|94|10195|13020|10195|13020 op1 타수 +1|
|96|10200|13010|10200|13010 op1 타수 +1|
|98|10205|13060|10205|ModStat FinalDamage 50|
|102|10210|14010|10210|14010 op1 GiveDamagePower1 +10%|
|104|10215|13020|10215|13020 op0 SkillCoolTimeMs -30%|
|106|10220|14010|10220|14010 op1 GiveDamagePower1 +11%|
|108|10225|14030|10255|14030 op0 GiveDamagePower1 +50%|
|111|10230|14010|10230|14010 op1 AttackPowerToBoss +100|
|113|10235|14080|10235|14080 op1 ModSkillStat Values[3] +100%|
|116|10240|14010|10240|14010 op1 GiveDamagePower1 +12%|
|118|10245|14060|10245|최대 중첩 변경 ComboAttack 1, 최대 중첩 변경 ComboAttack2 1|
|120|10250|14010|10250|14010 op1 GiveDamagePower1 +13%|
|122|10255|14020|10225|14020 op1 GiveDamagePower1 +50%|
|124|10260|14010|10260|14010 op1 AttackPowerToBoss +100|
|126|10265|14040|10265|14040 op3 활성화 ModStat Weakness,100|
|128|10270|14010|10270|14010 op1 GiveDamagePower1 +14%|
|130|10275|14060|10275|12030 op2 활성화 ModStat PiercePower,$CreatureStateCount(FiredCreature;ComboAttack) * 10|
|132|10280|14010|10280|14010 op1 GiveDamagePower1 +15%|
|134|10285|14030|10295|14030 op4 ModStat Values[1] +50%|
|136|10290|14010|10290|14010 op1 타수 +1|
|138|10295|14020|10285|피해 계산 보정 14020 1 FinalDamage #EnhanceRagingBlow_Mastery(200)|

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
- 플래시 슬래시 #FlashSlash 및 콤보 중첩별 최종 공격력 합성


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

ComboAttack·ComboAttack2는 기본 5, 14060으로 7, 10245까지 적용하면 8이다. 플래시 슬래시는 3개부터 강화되고 10285는 14020 op1에 5개 초과분당 최종뎀 raw 200을 준다.

|작업|처리|RVA|
|---|---|---|
|ModStateMaxStack|대상 상태의 최대 중첩 수에 정수를 더한다. 현재 중첩을 지급하지 않는다.|0x71B1380, 0x71B149A, 0x71B14B0, 0x76072D0, 0x76073D3|
|ModDamagePipelineStat|스킬·작업 필터로 피해 계산 시 Values[3]을 지정 스탯의 가산 채널에 등록한다. 0/0은 전체다.|0x71AC950, 0x71AC6D0, 0x71ACA4F, 0x71ACA5F, 0x74A4E40, 0x74AB2CE, 0x74AB3CE, 0x74AB54D|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|10245.1|ModStateMaxStack|ComboAttack 5 → 6 (단독)|99999999 / 0 / —|OnStart, M10245, IsSticky|
|10245.2|ModStateMaxStack|ComboAttack2 5 → 6 (단독)|99999999 / 0 / —|OnStart, M10245, IsSticky|
|14060.1|ModStateMaxStack|ComboAttack 5 → 7 (단독)|99999999 / 0 / —|OnStart, IsSticky|
|14060.2|ModStateMaxStack|ComboAttack2 5 → 7 (단독)|99999999 / 0 / —|OnStart, IsSticky|
|10285.1|ModDamagePipelineStat|14020.1 → FinalDamage 가산 #EnhanceRagingBlow_Mastery(200)|99999999 / 0 / —|OnStart, M10295, IsSticky|

### 계수 예시

a와 b는 첫째·둘째 인자, S는 공속 raw, M은 시전자별 최대 중첩, c는 계산 시점 대상에 남은 자기 표식 수다. 각 행에서 입력과 결과의 순서는 같다. 실효 레벨을 가정한 절사 전 값이다.

|출처|매크로|식|열|입력|Lv1|Lv120|
|---|---|---|---|---|---|---|
|10285.1|#EnhanceRagingBlow_Mastery(200)|max(ComboAttack − 5, 0) × a|—|콤보 5, 콤보 8|0, 600|0, 600|
|12020.1|#FlashSlash(3500)|ComboAttack > 2 ? a × 1.5 : a|12|콤보 2, 콤보 3|3500, 5250|5600, 8400|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|EnhanceRagingBlow_Mastery|#if($CreatureStateCount(FiredCreature;ComboAttack) > 5, ($CreatureStateCount(FiredCreature;ComboAttack) - 5) * {0}, 0)|
|FlashSlash|#if( $CreatureStateCount(FiredCreature;ComboAttack) > 2, ({0} * 1500/1000), {0} )|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|12030.1|ComboAttack|10000|예|
|12040.1|SpiritBladeAttack|20000|예|
|13040.1|ScaringSword|15000|예|
|13041.1|ScaringSword_Weakness|10000|아니오|
|14030.3|Incising_Dot|10000|아니오|
|14040.3|MagicCrash|15000|아니오|
|14050.1|Enrage|7000|예|
|14051.1|Enrage|7000|예|

1초 이내 타이머 후보는 12031 200ms, 14050 300ms다. 등록 조건과 첫 실행 시각은 별도다.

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
|120300|—|직접 피해 없음. 후속 작업별 판정|
|120301|—|직접 피해 없음. 후속 작업별 판정|
|120302|—|직접 피해 없음. 후속 작업별 판정|
|120303|—|직접 피해 없음. 후속 작업별 판정|
|120304|—|직접 피해 없음. 후속 작업별 판정|
|120305|—|직접 피해 없음. 후속 작업별 판정|
|120310|—|직접 피해 없음. 후속 작업별 판정|
|120311|—|직접 피해 없음. 후속 작업별 판정|
|120312|—|직접 피해 없음. 후속 작업별 판정|
|120313|—|직접 피해 없음. 후속 작업별 판정|
|120314|—|직접 피해 없음. 후속 작업별 판정|
|120315|—|직접 피해 없음. 후속 작업별 판정|
