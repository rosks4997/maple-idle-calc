# 캡틴 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/captain-combat.json) · [MP JSON](../src/data/captain-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 12. 주스탯 DEX, 부스탯 STR. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **DEX + STR/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10003, 차수별 대체 공격 121010, 122010, 123010, 124010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10003으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.Captain.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 124071은 124010 사용으로 QuickDraw를 모으고 3개에서 124072·124073 분기를 검사한다. 124010은 강화 상태 0이면 2900 × 5타, 1이면 5800 × 5타 후 상태 제거다. 두 작업은 배타적이다. 124040은 400~1300ms에 150ms 간격으로 7틱이다.
- 124050의 자식 투사체 124051과 발사 스킬 124051은 서로 다른 표다. 120245는 124051·124052의 생성 ID를 124054·124055로 변경한다. 124031은 자신을 제외한 공격 시 30%, 쿨 1초로 8500 × 1타다. 120255는 122030 시전 시 최종뎀 200을 연결한다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|122030|122030|122031|—|1000|700, 700|—|1|
|122031|122031|122032|—|20000|1500, 1500|—|1|
|123030|123030|123031, 123032|—|30000|1500, 1500|—|1|
|123040|122030|123041|—|1000|800, 800|—|1|
|123041|123041|123042|—|20000|2000, 2000|—|1|
|123042|123042|123043|—|300|200, 200|1|8|
|124050|124050, 124050|124051, 124052|124051|900|800, 800|1|1|
|124051|—|124053|—|900|500, 500|1|10|
|124052|124051|124054|—|30000|2000, 2000|—|1|
|124053|124052|124056|—|30000|2000, 2000|—|1|
|124054|—|124055|—|30000|2000, 2000|—|1|
|124055|—|124057|—|30000|2000, 2000|—|1|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|120255|OnActiveSkill|1000|—|$Trigger.SkillIndex == 122030|
|122033|OnTimer|1000|500, 500|$CreatureProjectileCount(UsedCreature;122031) == 1 && $CreatureIsGround(UsedCreature)|
|123031|—|1000|—|$ProjectilePosition(TRUE;None;123030;x) >= $CreaturePosition(TargetCreature;x)|
|123032|—|1000|—|$ProjectilePosition(TRUE;None;123030;x) < $CreaturePosition(TargetCreature;x)|
|123060|OnTimer|1000|7000, 7000|—|
|124031|OnAttack|300|—|$Trigger.SkillIndex != 124031|
|124051|—|1000|—|$CreatureStateCount(UsedCreature;BattleShip_Summon) == 0|
|124052|—|1000|—|$CreatureStateCount(UsedCreature;BattleShip_Summon) == 1|
|124071|OnActiveSkill|1000|—|$Trigger.SkillIndex == 124010|
|124090|OnAttack|250|—|$Trigger.DamageFlag & DamageFlag.BaseAttack &#124;&#124; $Trigger.SkillIndex == 124020 &#124;&#124; $Trigger.SkillIndex == 124040|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10003.1|GetDamageR|500|—|— / —|— / —|— / — / 60|Enemy / 1|—|
|120255.1|ModStat|FinalDamage, 200|—|CrewCommandership / 1|20000 / —|200 / — / —|Myself / 1|—|
|121010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 80|Myself / 3|—|
|121020.1|ModStat|CriticalChance, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|121030.1|ModStat|AttackSpeed, 60|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|121030.2|ModStatR|RunSpeedMms, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|121040.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|122010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|122020.1|GetDamageR|1800, None, 1|0, 12|— / —|— / —|— / — / 80|Myself / 8|—|
|122020.2|ModStat|Weakness, 30|—|SwiftFire_Weakness / 3|8000 / —|— / — / —|Parent / 1|P1, Disabled|
|122030.1|CreateProjectile|122030|—|— / —|— / —|— / — / —|Myself / 1|—|
|122030.2|CreateProjectile|123040|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|122031.1|CreateProjectile|122031|—|— / —|— / —|— / — / —|ProjectilePosition / 1|—|
|122032.1|GetDamageR|950, None, 2|0, 12|— / —|— / —|500 / — / —|Enemy / 3|—|
|122032.2|LockProjectileDirection|TRUE|—|— / —|1300 / —|— / — / —|Myself / 1|—|
|122032.3|LockProjectilePosition|TRUE|—|— / —|1300 / —|— / — / —|Myself / 1|—|
|122033.1|TeleportProjectileToTarget|False, 122031|—|— / —|— / —|— / — / —|Myself / 1|#CheckProjectileDistanceX(122031;5000)|
|122033.2|TeleportProjectileToTarget|False, 123041|—|— / —|— / —|— / — / —|Parent / 1|P1|
|122033.3|TeleportProjectileToTarget|False, 122031|—|— / —|— / —|— / — / —|Myself / 1|#CheckProjectileDistanceY(122031;4000)|
|122033.4|TeleportProjectileToTarget|False, 123041|—|— / —|— / —|— / — / —|Parent / 1|P3|
|122040.1|GetDamageR|600, None, 1|0, 12|— / —|— / —|— / — / 80|Myself / 1|—|
|122040.2|DashFromMyself|-1400, 0, 400, AttachToFloor, Linear, 400|—|— / —|400 / —|— / — / —|Myself / 1|—|
|122050.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|122060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|122070.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|122080.1|ModStatR|Attack, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|123010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|123020.1|GetDamageR|1700, None, 4|0, 12|— / —|— / —|— / — / —|Myself / 9|—|
|123020.2|Stun|—|—|— / —|2000 / —|— / — / —|Parent / 1|P1|
|123030.1|CreateProjectile|123030|—|— / —|— / —|700 / — / —|Myself / 1|—|
|123030.2|ModCoolTime|123030, -15000|—|— / —|— / —|— / 700 / —|Myself / 1|Disabled, $CreatureStateCount(UsedCreature;SiegeBomber_FirstDrop) == 0|
|123030.3|State|—|—|SiegeBomber_FirstDrop / 1|99999999 / —|— / 800 / —|Myself / 1|IsSticky, Disabled|
|123031.1|GetDamageR|1900, None, 1|0, 12|— / —|— / —|— / 500 / —|Enemy / 6|—|
|123032.1|GetDamageR|1900, None, 1|0, 12|— / —|— / —|— / 500 / —|Enemy / 6|—|
|123040.1|ModSkillEnabled|122030, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|123041.1|CreateProjectile|123041|—|— / —|— / —|— / — / —|ProjectilePosition / 1|—|
|123042.2|CreateProjectile|123042|—|— / —|— / —|— / 400, 50 / —|FiredTargetGround / 1|FiredFromProjectile, CanUseToDeadTarget|
|123042.3|LockProjectileDirection|TRUE|—|— / —|1500 / —|— / — / —|Myself / 1|—|
|123042.4|LockProjectilePosition|TRUE|—|— / —|1500 / —|— / — / —|Myself / 1|—|
|123043.1|GetDamageR|1100, None, 3|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|123050.1|ModStat|CriticalPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|123050.2|ModStat|PiercePower, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, Disabled|
|123060.1|ModStatR|Attack, 0|—|LuckyDice_1 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.2|ModStatR|Attack, 10|1, 22|LuckyDice_2 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.3|ModStatR|Attack, 20|1, 22|LuckyDice_3 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.4|ModStatR|Attack, 30|1, 22|LuckyDice_4 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.5|ModStatR|Attack, 40|1, 22|LuckyDice_5 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.6|ModStatR|Attack, 50|1, 22|LuckyDice_6 / 1|5000 / —|1000 / — / —|Myself / 1|—|
|123060.7|ModSkillDisabled|123060, 1|—|— / —|30000 / —|— / — / —|Parent / 1|P1|
|123060.8|ModSkillDisabled|123060, 2|—|— / —|30000 / —|— / — / —|Parent / 1|P2|
|123060.9|ModSkillDisabled|123060, 3|—|— / —|30000 / —|— / — / —|Parent / 1|P3|
|123060.10|ModSkillDisabled|123060, 4|—|— / —|30000 / —|— / — / —|Parent / 1|P4|
|123060.11|ModSkillDisabled|123060, 5|—|— / —|30000 / —|— / — / —|Parent / 1|P5|
|123060.12|ModSkillDisabled|123060, 6|—|— / —|30000 / —|— / — / —|Parent / 1|P6|
|123061.1|ModStatR|Attack, 200|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|—|
|123070.1|ModStatR|Defence, 180|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|123070.2|ModStat|DebuffResist, 8|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|123080.1|ModStat|FinalDamage, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|$CreatureStateCount(UsedCreature;QuickDraw_FusilladeBuff) == 0|
|124010.2|GetDamageR|5800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|$CreatureStateCount(UsedCreature;QuickDraw_FusilladeBuff) == 1|
|124010.3|ClearState|QuickDraw_FusilladeBuff|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;QuickDraw_FusilladeBuff) == 1|
|124020.2|GetDamageR|29000, None, 2|0, 12|— / —|— / —|500 / — / —|Parent / 1|P1, SyncQueueDelayBySkillSpeed|
|124030.1|GetDamageR|19500, None, 5|0, 12|— / —|— / —|— / 2000 / —|Myself / 15|ClampAreaIntoBoundary|
|124031.1|GetDamageR|8500, Dot, 1|0, 21|— / —|— / —|— / 500 / —|TriggerTarget / 1|Disabled|
|124040.1|GetDamageR|18000, None, 1|0, 12|— / —|— / —|— / — / 60|Myself / 9|—|
|124050.1|CreateProjectile|124050|—|— / —|— / —|— / 3000 / —|Myself / 1|$CreatureStateCount(UsedCreature;BattleShip_Summon) == 0|
|124050.2|CreateProjectile|124050|—|— / —|— / —|— / 3000 / —|Myself / 1|$CreatureStateCount(UsedCreature;BattleShip_Summon) == 1|
|124050.3|ModCoolTime|124050, -15000|—|— / —|— / —|— / 700 / —|Myself / 1|Disabled, $CreatureStateCount(UsedCreature;BattleShip_FirstDrop) == 0|
|124050.4|State|—|—|BattleShip_FirstDrop / 1|99999999 / —|— / 800 / —|Myself / 1|IsSticky, Disabled|
|124051.1|CreateProjectile|124052|—|— / —|— / —|— / — / —|ProjectilePosition / 1|—|
|124051.2|State|—|—|BattleShip_Summon / 1|99999999 / —|500 / — / —|Myself / 1|Disabled|
|124052.1|CreateProjectile|124053|—|— / —|— / —|— / — / —|ProjectilePosition / 1|—|
|124052.2|ClearState|BattleShip_Summon|—|— / —|— / —|500 / — / —|Myself / 1|—|
|124053.1|GetDamageR|50000, None, 2|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|124054.1|GetDamageR|33000, None, 1|0, 12|— / —|— / —|— / 400 / 80|Enemy / 1|FiredFromProjectile|
|124055.1|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124055.2|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124055.3|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124056.1|GetDamageR|33000, None, 1|0, 12|— / —|— / —|— / 400 / 80|Enemy / 1|FiredFromProjectile|
|124057.1|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124057.2|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124057.3|GetDamageR|19000, None, 3|0, 12|— / —|— / —|500 / 500 / —|Enemy / 8|—|
|124060.1|ModStat|FinalDamage, 150|1, 21|PirateStyle / 1|18000 / —|— / — / —|Myself / 1|—|
|124060.2|ModStat|AvoidChance, -5|1, 21|— / —|— / —|— / — / —|Myself / 1|W1|
|124070.1|ModStat|BaseAttackPower, 250|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124071.1|State|—|—|QuickDraw / 3|99999999 / —|— / — / —|Myself / 1|—|
|124071.2|UseSkill|124072|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;QuickDraw) == 3|
|124071.3|UseSkill|124073|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;QuickDraw) == 3|
|124072.1|ModCoolTime|124040, -1500|—|— / —|— / —|— / — / —|Myself / 1|$CreatureSkillCoolTime(UsedCreature;124020) == 0|
|124072.2|ModCoolTime|124020, -1500|—|— / —|— / —|— / — / —|Myself / 1|—|
|124072.3|ClearState|QuickDraw|—|— / —|— / —|— / — / —|Myself / 1|—|
|124072.4|State|—|—|QuickDraw_FusilladeBuff / 1|99999999 / —|— / — / —|Myself / 1|—|
|124073.1|ModCoolTime|124020, -1500|—|— / —|— / —|— / — / —|Myself / 1|$CreatureSkillCoolTime(UsedCreature;124040) == 0|
|124073.2|ModCoolTime|124040, -1500|—|— / —|— / —|— / — / —|Myself / 1|—|
|124073.3|ClearState|QuickDraw|—|— / —|— / —|— / — / —|Myself / 1|—|
|124073.4|State|—|—|QuickDraw_FusilladeBuff / 1|99999999 / —|— / — / —|Myself / 1|—|
|124080.1|ModSkillStat|122032, 1, FinalDamage, 2500|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124080.2|ModSkillStat|123043, 1, FinalDamage, 1000|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124090.1|GetDamageR|18000, Dot, 1|0, 21|— / —|— / —|— / — / —|TriggerTarget / 6|—|
|124090.2|ModStat|FinalDamage, 80|1, 22|CaptainDignity / 1|5000 / —|— / — / —|Myself / 1|—|
|124100.1|ModSkillStat|123031, 1, FinalDamage, 200|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124100.2|ModSkillStat|123032, 1, FinalDamage, 200|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124100.3|ModSkillStat|123020, 1, FinalDamage, 400|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|124100.4|ModSkillStat|122020, 1, FinalDamage, 800|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10003|일반 기본 공격|—|시전|0|—|1000|400|500×1|
|121010|더블 파이어|—|시전|15|—|1000|200|260×2 F21|
|121020|크리티컬 로어|10|OnStart|0|—|—|—|—|
|121030|퀵모션|15|OnStart|0|—|—|—|—|
|121040|파이렛 리프|미션 518|OnStart|0|—|—|—|—|
|122010|매그넘 샷|30|시전|25|—|1000|200|400×3 F21|
|122020|스위프트 파이어|33|시전|30|17000|1000|200,400,600|1800×1 F12|
|122030|서먼 크루|35|시전|35|35000|900|0|—|
|122031|서먼 크루 연계 122031|—|연계|0|—|—|—|—|
|122032|서먼 크루 연계 122032|—|연계|0|—|—|—|950×2 F12|
|122033|서먼 크루 연계 122033|—|OnTimer|0|—|—|—|—|
|122040|백스텝샷|50|시전|5|3000|500|0|600×1 F12|
|122050|건 액셀레이션|40|OnStart|0|—|—|—|—|
|122060|건 마스터리|43|OnStart|0|—|—|—|—|
|122070|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|122080|인피닛 불릿|45|OnStart|0|—|—|—|—|
|123010|더블 배럴 샷|60|시전|50|—|1000|500|800×5 F21|
|123020|불릿 스매시|66|시전|60|23000|1000|800|1700×4 F12|
|123030|시즈 봄버|63|시전|40|22000|600|0|—|
|123031|시즈 봄버 연계 123031|—|연계|0|—|—|—|1900×1 F12|
|123032|시즈 봄버 연계 123032|—|연계|0|—|—|—|1900×1 F12|
|123040|어셈블 크루|69|OnStart|0|—|—|—|—|
|123041|어셈블 크루 연계 123041|—|연계|0|—|—|—|—|
|123042|어셈블 크루 연계 123042|—|연계|0|—|—|—|—|
|123043|어셈블 크루 연계 123043|—|연계|0|—|—|—|1100×3 F12|
|123050|풀메탈 자켓|72|OnStart|0|—|—|—|—|
|123060|럭키 다이스|74|OnTimer|0|—|—|—|—|
|123061|럭키 다이스 연계 123061|—|OnStart|0|—|—|—|—|
|123070|발키리 페이션트|60|OnStart|0|—|—|—|—|
|123080|할로포인트 불릿|75|OnStart|0|—|—|—|—|
|124010|퍼실레이드|100|시전|130|—|1000|200|2900×5 F21, 5800×5 F21|
|124020|헤드 샷|103|시전|90|18000|1000|0|29000×2 F12|
|124030|전함 노틸러스|105|시전|160|33000|900|700|19500×5 F12|
|124031|전함 노틸러스 연계 124031|—|OnAttack|0|1000|—|—|8500×1 F21 해금 필요|
|124040|래피드 파이어|117|시전|95|17000|1800|400,550,700,850,1000,1150,1300|18000×1 F12|
|124050|배틀쉽 봄버|110|시전|155|20000|700|600|—|
|124051|배틀쉽 봄버 연계 124051|—|연계|0|—|—|—|—|
|124052|배틀쉽 봄버 연계 124052|—|연계|0|—|—|—|—|
|124053|배틀쉽 봄버 연계 124053|—|연계|0|—|—|—|50000×2 F12|
|124054|배틀쉽 봄버 연계 124054|—|연계|0|—|—|—|33000×1 F12|
|124055|배틀쉽 봄버 연계 124055|—|연계|0|—|—|—|19000×3 F12, 19000×3 F12, 19000×3 F12|
|124056|배틀쉽 봄버 연계 124056|—|연계|0|—|—|—|33000×1 F12|
|124057|배틀쉽 봄버 연계 124057|—|연계|0|—|—|—|19000×3 F12, 19000×3 F12, 19000×3 F12|
|124060|파이렛 스타일|115|시전|110|42000|700|600|—|
|124070|퀵 드로우|125|OnStart|0|—|—|—|—|
|124071|퀵 드로우 연계 124071|—|OnActiveSkill|0|—|—|—|—|
|124072|퀵 드로우 연계 124072|—|연계|0|—|—|—|—|
|124073|퀵 드로우 연계 124073|—|연계|0|—|—|—|—|
|124080|크루 커맨더십|107|OnStart|0|—|—|—|—|
|124090|캡틴 디그니티|120|OnAttack|0|500|—|—|18000×1 F21|
|124100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 124010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 124010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 120015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 120025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 120055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 120065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 120115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 120125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 120175|StatData|SkillPower|150|—|150|
|시작 상시|120035 / 120035|ModStat|CriticalPower|50|—|50|
|시작 상시|121020 / —|ModStat|CriticalChance|50|22|68|
|시작 상시|121030 / —|ModStat|AttackSpeed|60|22|81|
|시작 상시|121030 / —|ModStatR|RunSpeedMms|80|22|108|
|시작 상시|122050 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|122060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|122070 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|122080 / —|ModStatR|Attack|120|22|163|
|시작 상시|123050 / —|ModStat|CriticalPower|100|22|136|
|시작 조건·재계산|123050 / —|ModStat|PiercePower|50|22|68|
|시작 상시|123061 / —|ModStatR|Attack|200|22|272|
|시작 상시|123070 / —|ModStatR|Defence|180|22|244|
|시작 상시|123070 / —|ModStat|DebuffResist|8|22|10|
|시작 상시|123080 / —|ModStat|FinalDamage|120|22|163|
|시작 상시|124070 / —|ModStat|BaseAttackPower|250|22|340|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|120010|121010|120010|121010 op1 GiveDamagePower1 +15%|
|14|120015|—|—|직접 MainStat +30|
|15|120020|121010|120020|121010 op1 대상 수 +1|
|17|120025|—|—|직접 CriticalChance +50|
|19|120030|121010|120030|121010 op1 GiveDamagePower1 +20%|
|21|120035|121020|120035|ModStat CriticalPower 50|
|22|120040|121010|120040|121010 op1 대상 수 +1|
|24|120045|121030|120045|121030 op1 ModStat Values[1] +50|
|26|120050|121010|120050|121010 op1 GiveDamagePower1 +20%|
|28|120055|—|—|직접 BaseAttackPower +150|
|32|120060|122010|120060|122010 op1 GiveDamagePower1 +15%|
|34|120065|—|—|직접 HitChance +5|
|37|120070|122010|120070|122010 op1 대상 수 +1|
|39|120075|122020|120075|122020 op1 GiveDamagePower1 +50%|
|42|120080|122010|120080|122010 op1 GiveDamagePower1 +20%|
|44|120085|122050|120085|122050 op1 ModStat Values[1] +70|
|47|120090|122010|120090|122010 op1 AttackPowerToBoss +150|
|49|120095|122030|120095|122032 op1 GiveDamagePower1 +50%|
|52|120100|122010|120100|122010 op1 GiveDamagePower1 +20%|
|54|120105|122020|120105|122020 op2 활성화 ModStat Weakness,30|
|56|120110|122010|120110|122010 op1 타수 +1|
|58|120115|—|—|직접 MaxDamageRatio +100|
|62|120120|123010|120120|123010 op1 GiveDamagePower1 +10%|
|64|120125|—|—|직접 BaseAttackMaxHitCount +1|
|66|120130|123010|120130|123010 op1 GiveDamagePower1 +11%|
|68|120135|123030|120135|투사체 123030 MaxProjectileCount 1 변화, 123030 op2 활성화 ModCoolTime 123030,-15000, 123030 op3 활성화 State|
|71|120140|123010|120140|123010 op1 AttackPowerToBoss +100|
|73|120145|123020|120145|123020 op1 GiveDamagePower1 +50%|
|76|120150|123010|120150|123010 op1 GiveDamagePower1 +12%|
|78|120155|123040|120155|123043 op1 GiveDamagePower1 +50%|
|80|120160|123010|120160|123010 op1 GiveDamagePower1 +13%|
|82|120165|123030|120165|123031 op1 GiveDamagePower1 +50%, 123032 op1 GiveDamagePower1 +50%|
|84|120170|123010|120170|123010 op1 AttackPowerToBoss +100|
|86|120175|—|—|직접 SkillPower +150|
|88|120180|123010|120180|123010 op1 GiveDamagePower1 +14%|
|90|120185|123060|120185|123061 op1 ModStatR Values[1] +50|
|92|120190|123010|120190|123010 op1 GiveDamagePower1 +15%|
|94|120195|123040|120195|투사체 122031 TickTimeMs[0] -30%, 투사체 123041 TickTimeMs[0] -30%, 투사체 122031 TickTimeMs[1] -30%, 투사체 123041 TickTimeMs[1] -30%|
|96|120200|123010|120200|123010 op1 타수 +1|
|98|120205|123050|120205|123050 op2 활성화 ModStat PiercePower,50|
|102|120210|124010|120210|124010 op1 GiveDamagePower1 +10%, 124010 op2 GiveDamagePower1 +10%|
|104|120215|123040|120215|투사체 122031 DurationTimeMs $CreatureFinalStat(UsedCreature;BuffDurationRatio) raw 비율, 투사체 123041 DurationTimeMs $CreatureFinalStat(UsedCreature;BuffDurationRatio) raw 비율|
|106|120220|124010|120220|124010 op1 GiveDamagePower1 +11%, 124010 op2 GiveDamagePower1 +11%|
|108|120225|124020|120225|124020 op2 GiveDamagePower1 +100%|
|111|120230|124010|120230|124010 op1 AttackPowerToBoss +100, 124010 op2 AttackPowerToBoss +100|
|113|120235|124030|120235|124031 op1 활성화 GetDamageR 8500,Dot,1|
|116|120240|124010|120240|124010 op1 GiveDamagePower1 +12%, 124010 op2 GiveDamagePower1 +12%|
|118|120245|124050|120245|124051 op1 CreateProjectile Values[0] 설정 124054, 124052 op1 CreateProjectile Values[0] 설정 124055|
|120|120250|124010|120250|124010 op1 GiveDamagePower1 +13%, 124010 op2 GiveDamagePower1 +13%|
|122|120255|124080|120255|OnActiveSkill $Trigger.SkillIndex == 122030 확률 raw 1000, ModStat FinalDamage 200|
|124|120260|124010|120260|124010 op1 AttackPowerToBoss +100, 124010 op2 AttackPowerToBoss +100|
|126|120265|124030|120265|124030 op1 GiveDamagePower1 +50%, 124031 op1 GiveDamagePower1 +50%|
|128|120270|124010|120270|124010 op1 GiveDamagePower1 +14%, 124010 op2 GiveDamagePower1 +14%|
|130|120275|124040|120275|124040 op1 GiveDamagePower1 +70%|
|132|120280|124010|120280|124010 op1 GiveDamagePower1 +15%, 124010 op2 GiveDamagePower1 +15%|
|134|120285|124090|120285|124090 op1 GiveDamagePower1 +50%|
|136|120290|124010|120290|124010 op1 타수 +1, 124010 op2 타수 +1|
|138|120295|124050|120295|124051 op2 활성화 State, 상태 부여  BattleShip_Summon, 124050 op3 활성화 ModCoolTime 124050,-15000, 124050 op4 활성화 State|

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
- 퀵 드로우 쿨 동률 분기와 배틀쉽의 동시 적중 수


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

120135와 120295는 각각 123030·124050의 첫 설치 쿨 −15000ms 작업을 연다. 124072·124073은 상대 스킬의 쿨 조건을 확인한다. 120215는 BuffDurationRatio를 122031·123041 수명에 명시적으로 연결한다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ModSkillProjectileR|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|
|SetSkill|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|
|LockProjectilePosition|지정 투사체 이동을 막고 종료 시 차단을 해제한다. 직접 배율 변화는 없고 공간 판정에 영향을 줄 수 있다.|0x71AAE20, 0x71AAEF7, 0x71AAF05, 0x71AAFF0, 0x71AB09A|
|ModCoolTime|작업이 실행될 때 대상의 진행 중인 쿨 레코드 DurationMs에 부호 있는 ms를 더한다. 다음 시전의 기본 쿨은 유지한다.|0x71ABB20, 0x71ABD0C, 0x73032F0, 0x72F6F17, 0x72F6F20, 0x72F6F24|
|ModSkillDisabled|지정 작업을 비활성으로 등록한다. 종료 시 등록을 제거한다. Parent와 Watch 및 상태 수명을 따른다.|0x71AEA30, 0x71AEB90, 0x71AEC3A, 0x71AEC60, 0x71AECAA|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|120135.1|ModSkillProjectile|123030 MaxProjectileCount 1 → 2|99999999 / 0 / —|OnStart, M120135, IsSticky|
|120195.1|ModSkillProjectileR|122031 TickTimeMs[0] 1500 → 1050|99999999 / 0 / —|OnStart, M120195, IsSticky|
|120195.2|ModSkillProjectileR|123041 TickTimeMs[0] 2000 → 1400|99999999 / 0 / —|OnStart, M120195, IsSticky|
|120195.3|ModSkillProjectileR|122031 TickTimeMs[1] 1500 → 1050|99999999 / 0 / —|OnStart, M120195, IsSticky|
|120195.4|ModSkillProjectileR|123041 TickTimeMs[1] 2000 → 1400|99999999 / 0 / —|OnStart, M120195, IsSticky|
|120215.1|ModSkillProjectileR|122031 DurationTimeMs 20000 → 동적 또는 기본값 미확인|99999999 / 0 / —|OnStart, M120215, IsSticky, RecalculateValueOnTick|
|120215.2|ModSkillProjectileR|123041 DurationTimeMs 20000 → 동적 또는 기본값 미확인|99999999 / 0 / —|OnStart, M120215, IsSticky, RecalculateValueOnTick|
|120245.1|SetSkill|124051.1 Value[0] ← 124054|99999999 / 0 / —|OnStart, M120245, IsSticky|
|120245.2|SetSkill|124052.1 Value[0] ← 124055|99999999 / 0 / —|OnStart, M120245, IsSticky|
|122032.3|LockProjectilePosition|이동 잠금. 직접 피해 없음|1300 / 0 / —|linked|
|123042.4|LockProjectilePosition|이동 잠금. 직접 피해 없음|1500 / 0 / —|linked|
|123030.2|ModCoolTime|123030 쿨 -15000ms|— / 0 / [700]|cast, Disabled, 해금 120135, $CreatureStateCount(UsedCreature;SiegeBomber_FirstDrop) == 0|
|124050.3|ModCoolTime|124050 쿨 -15000ms|— / 0 / [700]|cast, Disabled, 해금 120295, $CreatureStateCount(UsedCreature;BattleShip_FirstDrop) == 0|
|124072.1|ModCoolTime|124040 쿨 -1500ms|— / 0 / —|linked, $CreatureSkillCoolTime(UsedCreature;124020) == 0|
|124072.2|ModCoolTime|124020 쿨 -1500ms|— / 0 / —|linked|
|124073.1|ModCoolTime|124020 쿨 -1500ms|— / 0 / —|linked, $CreatureSkillCoolTime(UsedCreature;124040) == 0|
|124073.2|ModCoolTime|124040 쿨 -1500ms|— / 0 / —|linked|
|123060.7|ModSkillDisabled|123060.1 ModStatR 끔|30000 / 0 / —|OnTimer, P1|
|123060.8|ModSkillDisabled|123060.2 ModStatR 끔|30000 / 0 / —|OnTimer, P2|
|123060.9|ModSkillDisabled|123060.3 ModStatR 끔|30000 / 0 / —|OnTimer, P3|
|123060.10|ModSkillDisabled|123060.4 ModStatR 끔|30000 / 0 / —|OnTimer, P4|
|123060.11|ModSkillDisabled|123060.5 ModStatR 끔|30000 / 0 / —|OnTimer, P5|
|123060.12|ModSkillDisabled|123060.6 ModStatR 끔|30000 / 0 / —|OnTimer, P6|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|CheckProjectileDistanceX|#if( $CreaturePosition(UsedCreature;x) >= $ProjectilePosition(false;UsedCreature;{0};x) ; ( $CreaturePosition(UsedCreature;x) - $ProjectilePosition(false;UsedCreature;{0};x) ) > {1} ; ( $ProjectilePosition(false;UsedCreature;{0};x) - $CreaturePosition(UsedCreature;x) ) > {1} )|
|CheckProjectileDistanceY|#if( $CreaturePosition(UsedCreature;y) >= $ProjectilePosition(false;UsedCreature;{0};y) ; ( $CreaturePosition(UsedCreature;y) - $ProjectilePosition(false;UsedCreature;{0};y) ) > {1} ; ( $ProjectilePosition(false;UsedCreature;{0};y) - $CreaturePosition(UsedCreature;y) ) > {1} )|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|120255.1|CrewCommandership|20000|예|
|122020.2|SwiftFire_Weakness|8000|아니오|
|123060.1|LuckyDice_1|5000|아니오|
|123060.2|LuckyDice_2|5000|예|
|123060.3|LuckyDice_3|5000|예|
|123060.4|LuckyDice_4|5000|예|
|123060.5|LuckyDice_5|5000|예|
|123060.6|LuckyDice_6|5000|예|
|124060.1|PirateStyle|18000|예|
|124090.2|CaptainDignity|5000|예|

1초 이내 타이머 후보는 122033 500ms다. 등록 조건과 첫 실행 시각은 별도다.

### 보완 후 미확인

- 예상 패널 및 실시간 정보창에서 초기 타이머가 표시되는 정확한 프레임
- 시전자 소멸·웨이브 교체·버프와 피해가 같은 틱일 때의 처리 순서
- 동일 틱 처리 순서와 허수아비의 실제 보스·CC 설정
- 퀵 드로우 동률 분기와 수명 변경·종료가 같은 틱인 경우

unreleased.json의 제외 스킬과 교집합이 없다. 서버 개방 여부를 보증하지 않는다.

## 투사체 판정 시점

[공통 호출 경로와 검증 예시](job-sim-rules.md#생성발사피해-시점별-판정) · simRules.projectileSnapshot

일반 직접 피해는 GetDamageR.OnBegin(0x71A991F), 지속 피해는 GetDotR.OnTick(0x71A9C46)에서 시전자를 따라간다. 시전자에게 유효한 최종뎀은 피해 처리 중 0x74AE103에서 조회해 한 번만 반영한다. 설치·발사 시 최종뎀을 따로 저장하지 않는다. 고정 간격은 공속으로 나누지 않는다. 주기 식은 다음 예약 시 평가한다.

120215의 200ms 재계산으로 보정값이 바뀌면 122031·123041은 다음 수명 검사에서 새 한도를 적용한다(0x7A5D6AB). 경과 시간은 유지한다.

|투사체|직접 연결된 피해 작업|저장·평가 기준|
|---|---|---|
|122030|—|직접 피해 없음. 후속 작업별 판정|
|122031|122032.1 GetDamageR|피해 처리 시 원 시전자 조회|
|123030|123031.1 GetDamageR, 123032.1 GetDamageR|피해 처리 시 원 시전자 조회|
|123040|—|직접 피해 없음. 후속 작업별 판정|
|123041|—|직접 피해 없음. 후속 작업별 판정|
|123042|123043.1 GetDamageR|피해 처리 시 원 시전자 조회|
|124050|—|직접 피해 없음. 후속 작업별 판정|
|124051|124053.1 GetDamageR|피해 처리 시 원 시전자 조회|
|124052|124054.1 GetDamageR|피해 처리 시 원 시전자 조회|
|124053|124056.1 GetDamageR|피해 처리 시 원 시전자 조회|
|124054|124055.1 GetDamageR, 124055.2 GetDamageR, 124055.3 GetDamageR|피해 처리 시 원 시전자 조회|
|124055|124057.1 GetDamageR, 124057.2 GetDamageR, 124057.3 GetDamageR|피해 처리 시 원 시전자 조회|
