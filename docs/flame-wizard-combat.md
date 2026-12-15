# 플레임위자드 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/flame-wizard-combat.json) · [MP JSON](../src/data/flame-wizard-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 15. 주스탯 INT, 부스탯 LUK. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **INT + LUK/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 151010, 152010, 153010, 154010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.FlameWizard.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9001은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 153040은 쿨 3초로 정령 전환을 요청한다. 153048은 사자 상태를 제거하고 154020→154025, 154070→154075로 교체한다. 두 쌍은 각각 쿨 그룹 154020·154070을 공유한다. 153048의 보스 데미지 200은 153045 보유 조건을 감시한다. 시작·웨이브·마스터리 분기를 함께 확인한다.
- 152080은 TriggerTimeMs [30000,30000,1]로 15초간 152081을 부여하며 공격 시 60%로 500 × 2타다. 153030은 Weakness 90을 14초 부여한다. MP 35% 이상일 때 153080이 최종뎀 150과 MP 소모율 100을 켠다. 154060의 생존 분기는 154061·154063으로 나뉜다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|153043|153041|—|—|99999999|—|—|—|
|153044|153042|—|—|99999999|—|—|—|
|153046|153041|—|—|1000|—|—|—|
|153047|153042|—|—|1000|—|—|—|
|154020|154020|154021|—|3000|500, 500|—|9|
|154022|154025|154023|—|5000|700, 700|—|1|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|152050|OnAttack|500|—|—|
|152080|OnTimer|1000|30000, 30000, 1|—|
|152081|OnAttack|600|—|$Trigger.DamageFlag & DamageFlag.BaseAttack|
|153041|OnState|1000|—|$Trigger.StateName == 'FW_SpiritLion'|
|153042|OnState|1000|—|$Trigger.StateName == 'FW_SpiritFox'|
|153045|OnWaveStart|1000|—|—|
|154020|—|1000|—|$CreatureStateCount(FiredCreature;FW_SpiritLion) + $CreatureStateCount(FiredCreature;FW_SpiritFox) > 0|
|154025|—|1000|—|$CreatureStateCount(FiredCreature;FW_SpiritFox) > 0|
|154061|OnDamage|1000|—|$CreatureFinalStat(TargetCreature, HpRatio) < 10 && $CreatureStateCount(TargetCreature;FW_BornPhoenix) > 0|
|154062|OnWaveStart|1000|—|—|
|154063|OnTimer|1000|1000, 1000|$CreatureStateCount(FiredCreature;FW_BornPhoenix) > 0 && $CreatureStateCount(FiredCreature;FW_BornPhoenix_FinalDamage) < $CreatureStateMaxCount(FiredCreature;FW_BornPhoenix_FinalDamage)|
|154070|—|1000|—|$CreatureStateCount(FiredCreature;FW_SpiritLion) + $CreatureStateCount(FiredCreature;FW_SpiritFox) > 0|
|154071|OnTryAttack|1000|—|$Trigger.SkillIndex == 154072 && $CreatureIsBoss(TargetCreature) == 1|
|154075|—|1000|—|$CreatureStateCount(FiredCreature;FW_SpiritFox) > 0|
|154080|OnState|1000|—|$Trigger.StateFlag & StateAttrFlag.CC|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9001.1|ModStat|AttackSpeed, 150|—|ElementalHarmony / 1|15000 / —|— / — / —|Myself / 1|—|
|9001.2|ModStatR|RunSpeedMms, 100|—|ElementalHarmony_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|151010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 70|Myself / 3|—|
|151020.1|ModStatR|Attack, 150|1, 21|FW_ElementFlame / 1|12000 / —|— / 300 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|151020.2|UsePassiveSkill|152061|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|151020.3|UsePassiveSkill|153071|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|151020.4|UsePassiveSkill|154031|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|151030.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|151040.1|ModStatR|Attack, 30|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|151040.2|ModStatR|Defence, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|152010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / 70|Myself / 5|—|
|152020.1|GetDamageR|2600, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 7|—|
|152030.1|UseSkill|152031|—|— / —|— / —|— / 400 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|152031.1|ModStatR|Attack, 120|1, 22|FW_FireBlink_Buff / 1|30000 / —|— / — / —|Myself / 1|—|
|152031.2|SaveWarpSpot|—|—|FW_FireBlink_Spot / 1|30000 / —|— / — / —|Myself / 1|—|
|152031.3|ChangeSkill|152030, 152032|—|FW_FireBlink_Change / 1|30000 / —|— / — / —|Myself / 1|—|
|152032.1|LoadWarpSpot|—|—|— / —|— / —|— / — / —|Myself / 1|—|
|152032.2|ClearState|FW_FireBlink_Spot, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|152032.3|ClearState|FW_FireBlink_Buff, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|152032.4|ClearState|FW_FireBlink_Change, 0|—|— / —|— / —|— / — / —|Myself / 1|—|
|152032.5|ModCoolTime|152030, (1000 - $CreatureSkillCoolTime(FiredCreature;152030))|—|— / —|— / —|— / — / —|Myself / 1|$CreatureSkillCoolTime(FiredCreature;152030) <= 1000|
|152040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|152050.1|GetMpR|15|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|152060.1|ModSkillEnabled|151020, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|152061.1|ModStat|AttackPower, 200|1, 22|FW_ElementFlame_2 / 1|99999999 / —|— / — / —|Myself / 1|—|
|152070.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|152080.1|UsePassiveSkill|152081|—|FW_OrbitalExplosion / 1|15000 / —|1000 / 200 / —|Myself / 1|—|
|152081.1|GetDamageR|500, Dot, 2|0, 21|— / —|— / —|— / — / —|TriggerTarget / 5|—|
|153010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / 70|Myself / 6|—|
|153020.1|GetDamageR|3000, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 8|—|
|153020.2|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1, Disabled|
|153030.1|GetDamageR|2700, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 6|—|
|153030.2|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1|
|153030.3|ModStat|Weakness, 90|—|FW_Maelstrom_Weakness / 1|14000 / —|— / — / —|Parent / 1|P1, Disabled|
|153040.1|UseSkill|153048|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;FW_SpiritLion) > 0|
|153040.2|UseSkill|153049|—|— / —|— / —|— / — / —|Myself / 1|$CreatureStateCount(UsedCreature;FW_SpiritLion) == 0|
|153041.1|DestroyProjectile|FALSE, 153044|—|— / —|— / —|— / — / —|Myself / 1|—|
|153041.2|CreateProjectile|153043|—|— / —|— / —|900 / — / —|Myself / 1|$CreatureStateCount(UsedCreature;FW_SpiritLion) > 0|
|153041.3|CreateProjectile|153046|—|— / —|— / —|— / — / —|Myself / 1|—|
|153041.4|DestroyProjectile|FALSE, 153047|—|— / —|— / —|— / — / —|Myself / 1|—|
|153042.1|DestroyProjectile|FALSE, 153043|—|— / —|— / —|— / — / —|Myself / 1|—|
|153042.2|CreateProjectile|153044|—|— / —|— / —|900 / — / —|Myself / 1|$CreatureStateCount(UsedCreature;FW_SpiritFox) > 0|
|153042.3|CreateProjectile|153047|—|— / —|— / —|— / — / —|Myself / 1|—|
|153042.4|DestroyProjectile|FALSE, 153046|—|— / —|— / —|— / — / —|Myself / 1|—|
|153043.1|ModStat|FinalDamage, 30|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153043.2|UseSkill|153048|—|— / —|— / —|— / — / —|Myself / 1|$CreatureBossCount(true) > 0 && $CreatureStateCount(UsedCreature;FW_SpiritLion) + $CreatureStateCount(UsedCreature;FW_SpiritFox) > 0|
|153043.3|UseSkill|153049|—|— / —|— / —|— / — / —|Myself / 1|$CreatureBossCount(true) == 0 && $CreatureStateCount(UsedCreature;FW_SpiritLion) + $CreatureStateCount(UsedCreature;FW_SpiritFox) > 0|
|153043.4|UseSkill|153049|—|— / —|— / —|400 / — / —|Myself / 1|$CreatureBossCount(true) == 0 && $CreatureStateCount(UsedCreature;FW_SpiritLion) + $CreatureStateCount(UsedCreature;FW_SpiritFox) == 0|
|153043.5|UseSkill|153048|—|— / —|— / —|400 / — / —|Myself / 1|$CreatureBossCount(true) > 0 && $CreatureStateCount(UsedCreature;FW_SpiritLion) + $CreatureStateCount(UsedCreature;FW_SpiritFox) == 0|
|153045.1|UseSkill|153049|—|— / —|— / —|100 / — / —|Myself / 1|$CreatureBossCount(true) == 0 && $CreatureStateCount(FiredCreature;FW_SpiritLion) + $CreatureStateCount(FiredCreature;FW_SpiritFox) == 0|
|153045.2|UseSkill|153048|—|— / —|— / —|100 / — / —|Myself / 1|$CreatureBossCount(true) > 0 && $CreatureStateCount(FiredCreature;FW_SpiritLion) + $CreatureStateCount(FiredCreature;FW_SpiritFox) == 0|
|153048.1|ClearState|FW_SpiritLion, 0|—|— / —|— / —|100 / — / —|Myself / 1|—|
|153048.2|ModStat|AttackPowerToBoss, 200|1, 22|FW_SpiritFox / 1|99999999 / 1000|100 / — / —|Myself / 1|WatchCondition, ExpireOnConditionFail, RecalculateValueOnTick, RemainOnDie, $CreatureHasPassiveSkill(FiredCreature;153045) > 0|
|153048.3|ChangeSkill|154020, 154025, TRUE|—|— / —|— / —|— / — / —|Parent / 1|P2, W2, RemainOnDie|
|153048.4|ChangeSkill|154070, 154075, TRUE|—|— / —|— / —|— / — / —|Parent / 1|P2, W2, RemainOnDie|
|153048.5|ModStat|PiercePower, 50|—|— / —|— / —|— / — / —|Parent / 1|P2, W2, Disabled, RemainOnDie|
|153049.1|ClearState|FW_SpiritFox, 0|—|— / —|— / —|100 / — / —|Myself / 1|—|
|153049.2|ModStat|AttackPowerExcludeBoss, 200|1, 22|FW_SpiritLion / 1|99999999 / 1000|100 / — / —|Myself / 1|WatchCondition, ExpireOnConditionFail, RecalculateValueOnTick, RemainOnDie, $CreatureHasPassiveSkill(FiredCreature;153045) > 0|
|153049.3|ModStat|BaseAttackMaxHitCount, 1|—|— / —|— / —|— / — / —|Parent / 1|P2, W2, Disabled, RemainOnDie|
|153050.1|ModStat|MinDamageRatio, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153050.2|ModStat|MaxDamageRatio, 200|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153060.1|ModStat|CriticalChance, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153060.2|ModStat|CriticalPower, 160|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153070.1|ModSkillEnabled|151020, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|153071.1|ModStat|BaseAttackPower, 150|1, 22|FW_ElementFlame_3 / 1|99999999 / —|— / — / —|Myself / 1|—|
|153071.2|ModStat|SkillPower, 150|—|— / —|— / —|— / — / —|Myself / 1|W1, Disabled|
|153080.1|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|153080.2|ModStat|MpConsumeRatio, 100|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|154010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / 70|Myself / 6|—|
|154020.1|CreateProjectile|154020, OperationCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|154021.1|GetDamageR|12000, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|FiredFromProjectile|
|154023.1|GetDamageR|16000, None, 1|0, 12|— / —|— / —|— / — / —|ProjectilePosition / 3|—|
|154025.1|CreateProjectile|154022, OperationCenterPosition|—|— / —|— / —|— / — / —|Myself / 1|—|
|154030.1|ModSkillEnabled|151020, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154031.1|ModStat|PiercePower, 30|1, 22|FW_ElementFlame_4 / 1|99999999 / —|— / — / —|Myself / 1|—|
|154031.2|ModStat|CriticalPower, 280|1, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|154031.3|ModStat|FinalDamage, 30|—|— / —|— / —|— / — / —|Myself / 1|W1, Disabled|
|154040.1|ModStat|AttackPower, 350|1, 21|FW_BurningRegion_Ally / 1|20000 / —|— / — / —|Ally / 0|—|
|154040.2|ModStat|BaseAttackPower, 100|1, 21|FW_BurningRegion_Ally2 / 1|— / —|— / — / —|Parent / 0|P1, W1|
|154040.3|ModStat|CriticalPower, 150|—|FW_BurningRegion_Heat / 1|— / —|— / — / —|Parent / 0|P1, W1, Disabled|
|154040.4|ModStat|FinalDamage, 50|1, 21|FW_BurningRegion / 1|— / —|— / — / —|Myself / 0|W1|
|154050.1|ModStat|BuffDurationRatio, 60|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154050.2|ModStat|FinalDamage, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154060.1|ModStat|MinHpRatio, 1|—|FW_BornPhoenix / 1|99999999 / —|— / — / —|Myself / 1|—|
|154060.2|UsePassiveSkill|154063|—|— / —|— / —|— / — / —|Myself / 1|W1|
|154060.3|UsePassiveSkill|154061|—|FW_BornPhoenix_Check / 1|99999999 / —|— / — / —|Myself / 1|—|
|154061.1|ClearState|FW_BornPhoenix|—|— / —|— / —|— / — / —|Myself / 1|—|
|154061.2|State|—|—|IgnoreDamage / 1|1000 / —|— / — / —|Myself / 1|—|
|154061.3|GetHealByMaxHpR|100|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|154062.1|ModStat|MinHpRatio, 1|—|FW_BornPhoenix / 1|99999999 / —|— / — / —|Myself / 1|—|
|154062.2|UsePassiveSkill|154063|—|— / —|— / —|— / — / —|Myself / 1|W1|
|154062.3|UsePassiveSkill|154061|—|FW_BornPhoenix_Check / 1|99999999 / —|— / — / —|Myself / 1|—|
|154063.1|ModStat|FinalDamage, 10|1, 22|FW_BornPhoenix_FinalDamage / 12|99999999 / —|— / — / —|Myself / 1|—|
|154070.1|UseSkill|154073|—|— / —|— / —|— / 200 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|154071.1|UseSkillToTarget|154074|—|— / —|— / —|— / 200 / —|TriggerTarget / 1|—|
|154071.2|UseSkillToTarget|154074|—|— / —|— / —|— / 300 / —|TriggerTarget / 1|—|
|154071.3|UseSkillToTarget|154074|—|— / —|— / —|— / 400 / —|TriggerTarget / 1|—|
|154072.1|GetDamageR|24000, None, 2|0, 12|— / —|— / —|300 / — / 100|Myself / 4|—|
|154073.1|GetDamageR|13500, None, 5|0, 12|— / —|— / —|— / — / —|Myself / 12|—|
|154074.1|GetDamageR|5500, Dot, 2|0, 12|— / —|— / —|300 / — / 100|Enemy / 1|—|
|154075.1|UseSkill|154072|—|— / —|— / —|— / 200 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|154080.1|CreateShieldByMaxHpR|100|0, 22|Shield / 1|5000 / —|— / — / —|Myself / 1|—|
|154081.1|ModStatR|Attack, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154090.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154090.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154100.1|ModSkillStat|152020, 0, FinalDamage, 600|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154100.2|ModSkillStat|153020, 0, FinalDamage, 350|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154100.3|ModSkillStat|153030, 0, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|154100.4|ModSkillStat|152081, 0, FinalDamage, 700|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9001|엘리멘탈 하모니|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|151010|오비탈 플레임|—|시전|15|—|1000|0|260×2 F21|
|151020|엘리멘트 : 플레임|15|시전|10|28000|800|500|—|
|151030|파이어워크|미션 518|OnStart|0|—|—|—|—|
|151040|불의 반발력|10|OnStart|0|—|—|—|—|
|152010|오비탈 플레임 II|30|시전|25|—|1000|0|400×3 F21|
|152020|플레임 볼텍스|35|시전|45|18000|900|500|2600×2 F12|
|152030|파이어 블링크|50|시전|35|10000|600|500|—|
|152031|파이어 블링크 연계 152031|—|연계|0|—|—|—|—|
|152032|파이어 블링크 연계 152032|—|시전|0|—|100|0|—|
|152040|북 오브 파이어|33|OnStart|0|—|—|—|—|
|152050|번 앤 레스트|38|OnAttack|0|1000|—|—|—|
|152060|엘리멘트 : 플레임 II|40|OnStart|0|—|—|—|—|
|152061|엘리멘트 : 플레임 II 연계 152061|—|연계|0|—|—|—|—|
|152070|주문 연마|43|OnStart|0|—|—|—|—|
|152080|오비탈 익스플로젼|45|OnTimer|0|—|—|—|—|
|152081|오비탈 익스플로젼 연계 152081|—|OnAttack|0|1000|—|—|500×2 F21|
|153010|오비탈 플레임 III|60|시전|50|—|1000|0|800×5 F21|
|153020|플레임 템페스타|63|시전|60|20000|800|300|3000×2 F12|
|153030|마엘스트롬|69|시전|65|23000|800|400|2700×3 F12|
|153040|스피릿 오브 플레임|60|시전|0|3000|600|500|—|
|153041|스피릿 오브 플레임 연계 153041|—|OnState|0|—|—|—|—|
|153042|스피릿 오브 플레임 연계 153042|—|OnState|0|—|—|—|—|
|153043|스피릿 오브 플레임 연계 153043|—|OnStart|0|—|—|—|—|
|153045|스피릿 오브 플레임 연계 153045|—|OnWaveStart|0|—|—|—|—|
|153048|스피릿 오브 플레임 연계 153048|—|연계|0|—|—|—|—|
|153049|스피릿 오브 플레임 연계 153049|—|연계|0|—|—|—|—|
|153050|번뜩이는 깨달음|66|OnStart|0|—|—|—|—|
|153060|약점 분석|72|OnStart|0|—|—|—|—|
|153070|엘리멘트 : 플레임 III|74|OnStart|0|—|—|—|—|
|153071|엘리멘트 : 플레임 III 연계 153071|—|연계|0|—|—|—|—|
|153080|해방된 마력|75|OnStart|0|—|—|—|—|
|154010|오비탈 플레임 IV|100|시전|130|—|1000|0|2900×5 F21|
|154020|블레이징 익스팅션|103|시전|140|32000|1400|1300|—|
|154021|블레이징 익스팅션 연계 154021|—|연계|0|—|—|—|12000×1 F12|
|154023|블레이징 익스팅션 연계 154023|—|연계|0|—|—|—|16000×1 F12|
|154025|블레이징 익스팅션 연계 154025|—|시전|140|32000|1400|1100|—|
|154030|엘리멘트 : 플레임 IV|105|OnStart|0|—|—|—|—|
|154031|엘리멘트 : 플레임 IV 연계 154031|—|연계|0|—|—|—|—|
|154040|버닝 리젼|115|시전|100|40000|900|600|—|
|154050|꺼지지 않는 화염|125|OnStart|0|—|—|—|—|
|154060|본 피닉스|107|OnStart|0|—|—|—|—|
|154061|본 피닉스 연계 154061|—|OnDamage|0|—|—|—|—|
|154062|본 피닉스 연계 154062|—|OnWaveStart|0|—|—|—|—|
|154063|본 피닉스 연계 154063|—|OnTimer|0|—|—|—|—|
|154070|인페르노라이즈|110|시전|130|21000|800|600|—|
|154071|인페르노라이즈 연계 154071|—|OnTryAttack|0|—|—|—|—|
|154072|인페르노라이즈 연계 154072|—|연계|0|—|—|—|24000×2 F12|
|154073|인페르노라이즈 연계 154073|—|연계|0|—|—|—|13500×5 F12|
|154074|인페르노라이즈 연계 154074|—|연계|0|—|—|—|5500×2 F12|
|154075|인페르노라이즈 연계 154075|—|시전|130|21000|300|100|—|
|154080|플레임 배리어|117|OnState|0|30000|—|—|—|
|154081|플레임 배리어 연계 154081|—|OnStart|0|—|—|—|—|
|154090|마법의 진리|120|OnStart|0|—|—|—|—|
|154100|시그너스 나이츠|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 시그너스 나이츠의 지정 값을 보정한다. 예를 들어 154010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 154010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9001은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 150015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 150025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 150055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 150065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 150115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 150125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 150175|StatData|SkillPower|150|—|150|
|시작 조건·재계산|150095 / 150095|ModStat|AttackSpeed|70|—|70|
|시작 상시|151040 / —|ModStatR|Attack|30|22|40|
|시작 상시|151040 / —|ModStatR|Defence|150|22|204|
|시작 상시|152040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|152070 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|153043 / —|ModStat|FinalDamage|30|22|40|
|시작 상시|153050 / —|ModStat|MinDamageRatio|100|22|136|
|시작 상시|153050 / —|ModStat|MaxDamageRatio|200|22|272|
|시작 상시|153060 / —|ModStat|CriticalChance|80|22|108|
|시작 상시|153060 / —|ModStat|CriticalPower|160|22|217|
|시작 조건·재계산|153080 / —|ModStat|FinalDamage|150|22|204|
|시작 조건·재계산|153080 / —|ModStat|MpConsumeRatio|100|—|100|
|시작 상시|154050 / —|ModStat|BuffDurationRatio|60|22|81|
|시작 상시|154050 / —|ModStat|FinalDamage|120|22|163|
|시작 상시|154060 / —|ModStat|MinHpRatio|1|—|1|
|초기 타이머 후보|154063 / —|ModStat|FinalDamage|10|22|13|
|시작 상시|154081 / —|ModStatR|Attack|50|22|68|
|시작 상시|154090 / —|ModStat|SkillPower|150|22|204|
|시작 상시|154090 / —|ModStat|MaxDamageRatio|300|22|408|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|150010|151010|150010|151010 op1 GiveDamagePower1 +15%|
|14|150015|—|—|직접 MainStat +30|
|15|150020|151010|150020|151010 op1 대상 수 +1|
|17|150025|—|—|직접 CriticalChance +50|
|19|150030|151010|150030|151010 op1 GiveDamagePower1 +20%|
|21|150035|151020|150035|151020 op1 DurationMs +50%|
|22|150040|151010|150040|151010 op1 대상 수 +1|
|24|150045|151040|150045|151040 op1 ModStatR Values[1] +50|
|26|150050|151010|150050|151010 op1 GiveDamagePower1 +20%|
|28|150055|—|—|직접 BaseAttackPower +150|
|32|150060|152010|150060|152010 op1 GiveDamagePower1 +15%|
|34|150065|—|—|직접 HitChance +5|
|37|150070|152010|150070|152010 op1 대상 수 +1|
|39|150075|152020|150075|152020 op1 GiveDamagePower1 +70%|
|42|150080|152010|150080|152010 op1 GiveDamagePower1 +20%|
|44|150085|152060|150085|152061 op1 ModStat Values[1] +100|
|47|150090|152010|150090|152010 op1 AttackPowerToBoss +150|
|49|150095|152050|150095|ModStat AttackSpeed 70|
|52|150100|152010|150100|152010 op1 GiveDamagePower1 +20%|
|54|150105|152080|150105|152081 op0 GiveDamagePower1 +50%|
|56|150110|152010|150110|152010 op1 타수 +1, 152010 op2 활성화 EffectOnly|
|58|150115|—|—|직접 MaxDamageRatio +100|
|62|150120|153010|150120|153010 op0 GiveDamagePower1 +10%|
|64|150125|—|—|직접 BaseAttackMaxHitCount +1|
|66|150130|153010|150130|153010 op0 GiveDamagePower1 +11%|
|68|150135|153020|150135|153020 op0 GiveDamagePower1 +80%|
|71|150140|153010|150140|153010 op0 ModStatAddValue +100|
|73|150145|153040|150145|153049 op3 활성화 ModStat BaseAttackMaxHitCount,1, 스킬 실행 153049|
|76|150150|153010|150150|153010 op0 GiveDamagePower1 +12%|
|78|150155|153030|150155|153030 op0 GiveDamagePower1 +50%|
|80|150160|153010|150160|153010 op0 GiveDamagePower1 +13%|
|82|150165|153070|150165|153071 op2 활성화 ModStat SkillPower,150|
|84|150170|153010|150170|153010 op0 ModStatAddValue +100|
|86|150175|—|—|직접 SkillPower +150|
|88|150180|153010|150180|153010 op0 GiveDamagePower1 +14%|
|90|150185|153020|150185|153020 op2 활성화 Stun|
|92|150190|153010|150190|153010 op0 GiveDamagePower1 +15%|
|94|150195|153040|150195|153048 op5 활성화 ModStat PiercePower,50, 스킬 실행 153048|
|96|150200|153010|150200|153010 op0  Values[2] +1, 153010 op2 활성화 EffectOnly|
|98|150205|153030|150205|153030 op3 활성화 ModStat Weakness,90|
|102|150210|154010|150210|154010 op0 GiveDamagePower1 +10%|
|104|150215|153040|150215|153043 op1 ModStat Values[1] +30|
|106|150220|154010|150220|154010 op0 GiveDamagePower1 +11%|
|108|150225|154020|150225|154021 op0 GiveDamagePower1 +50%, 154023 op0 GiveDamagePower1 +50%|
|111|150230|154010|150230|154010 op0 ModStatAddValue +100|
|113|150235|154070|150235|154070 op0 GiveDamagePower1 +50%, 154072 op0 GiveDamagePower1 +50%, 154073 op0 GiveDamagePower1 +50%, 154074 op0 GiveDamagePower1 +50%|
|116|150240|154010|150240|154010 op0 GiveDamagePower1 +12%|
|118|150245|154060|150245|154061 op3 활성화 GetHealByMaxHpR 100, 154063 op1 ModStat Values[1] +100%|
|120|150250|154010|150250|154010 op0 GiveDamagePower1 +13%|
|122|150255|154040|150255|154040 op3 활성화 ModStat CriticalPower,150|
|124|150260|154010|150260|154010 op0 ModStatAddValue +100|
|126|150265|154020|150265|투사체 154020 TickTimeMs[0] -100 변화, 투사체 154020 TickTimeMs[1] -100 변화, 투사체 154022 TickTimeMs[0] -200 변화, 투사체 154022 TickTimeMs[1] -200 변화|
|128|150270|154010|150270|154010 op0 GiveDamagePower1 +14%|
|130|150275|154030|150275|154031 op3 활성화 ModStat FinalDamage,30|
|132|150280|154010|150280|154010 op0 GiveDamagePower1 +15%|
|134|150285|154080|150285|154081 op1 ModStatR Values[1] +100|
|136|150290|154010|150290|154010 op0  Values[2] +1, 154010 op2 활성화 EffectOnly|
|138|150295|154070|150295|154073 op1 AttackPowerExcludeBoss +1500, 154074 op1 타수 +1|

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
- 정령 전환과 발사 중 투사체의 상태 반영 시각


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

153048의 op3·4는 op2 여우 상태를 감시한다. 153049가 여우를 지우면 교체가 끝난다. 154020·154025와 154070·154075는 쌍별 쿨 그룹이다. 152032 복귀 시 관련 버프와 교체가 종료된다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|SaveWarpSpot|복귀 좌표만 저장하고 종료 시 지운다. 자체 딜은 없다. 함께 붙는 공격력과 복귀 시 제거 작업은 별개다.|0x71B3D90, 0x71B3DD5, 0x71B3DF0, 0x71B3E3A|
|ChangeSkill|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|
|ModCoolTime|작업이 실행될 때 대상의 진행 중인 쿨 레코드 DurationMs에 부호 있는 ms를 더한다. 다음 시전의 기본 쿨은 유지한다.|0x71ABB20, 0x71ABD0C, 0x73032F0, 0x72F6F17, 0x72F6F20, 0x72F6F24|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|150265.1|ModSkillProjectile|154020 TickTimeMs[0] 500 → 400|99999999 / 0 / —|OnStart, M150265, IsSticky|
|150265.2|ModSkillProjectile|154020 TickTimeMs[1] 500 → 400|99999999 / 0 / —|OnStart, M150265, IsSticky|
|150265.3|ModSkillProjectile|154022 TickTimeMs[0] 700 → 500|99999999 / 0 / —|OnStart, M150265, IsSticky|
|150265.4|ModSkillProjectile|154022 TickTimeMs[1] 700 → 500|99999999 / 0 / —|OnStart, M150265, IsSticky|
|152031.2|SaveWarpSpot|위치 저장. 직접 피해 없음|30000 / 0 / —|linked|
|152031.3|ChangeSkill|152030 → 152032, 작업 종료 시 복귀|30000 / 0 / —|linked|
|153048.3|ChangeSkill|154020 → 154025, 감시 상태 종료 시 복귀|— / 0 / —|linked, P2, W2 FW_SpiritFox 99999999, RemainOnDie|
|153048.4|ChangeSkill|154070 → 154075, 감시 상태 종료 시 복귀|— / 0 / —|linked, P2, W2 FW_SpiritFox 99999999, RemainOnDie|
|152032.5|ModCoolTime|152030 쿨 (1000 - $CreatureSkillCoolTime(FiredCreature;152030))ms|— / 0 / —|cast, $CreatureSkillCoolTime(FiredCreature;152030) <= 1000|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9001.1|ElementalHarmony|15000|예|
|151020.1|FW_ElementFlame|12000|예|
|152031.1|FW_FireBlink_Buff|30000|아니오|
|152031.2|FW_FireBlink_Spot|30000|아니오|
|152031.3|FW_FireBlink_Change|30000|아니오|
|152080.1|FW_OrbitalExplosion|15000|예|
|153030.3|FW_Maelstrom_Weakness|14000|아니오|
|154040.1|FW_BurningRegion_Ally|20000|예|
|154061.2|IgnoreDamage|1000|예|
|154080.1|Shield|5000|예|

1초 이내 타이머 후보는 154063 1000ms다. 등록 조건과 첫 실행 시각은 별도다.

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
|153043|—|직접 피해 없음. 후속 작업별 판정|
|153044|—|직접 피해 없음. 후속 작업별 판정|
|153046|—|직접 피해 없음. 후속 작업별 판정|
|153047|—|직접 피해 없음. 후속 작업별 판정|
|154020|154021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|154022|154023.1 GetDamageR|피해 처리 시 원 시전자 조회|
