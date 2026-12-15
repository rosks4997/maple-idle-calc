# 나이트워커 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/night-walker-combat.json) · [MP JSON](../src/data/night-walker-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 13. 주스탯 LUK, 부스탯 DEX. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **LUK + DEX/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10002, 차수별 대체 공격 131010, 132010, 133010, 134010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10002으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.NightWalker.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9001은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 기본 공격 131010~134010은 직접 피해 대신 투사체를 만든다. 134010은 134011의 2900 × 5타를 연결한다. 133020은 15초간 슬롯 1에 추종 서번트를 생성한다. 쿨 30초이며 SetServantSkill의 원본·후속 ID, raw 200 F22, Dot을 사용한다. 서번트가 없는 동안 복제분을 넣지 않는다.
- 133040은 OnActiveSkill에 ShadowMomentum을 2초 부여한다. 기본 최대 5이며 공속 raw는 중첩 × 40이다. 131040은 공격 시 20%로 투사체를 생성하고 132030은 생성 ID를 바꾼다. 131041·131042의 #ShadowBat과 131033의 어둠 확률·지속 피해 식은 원문으로 보존했다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|131010|131010|131011|—|100|0, 0|1|1|
|131011|131010|131011|—|300|200, 200|1|1|
|131040|131040|131041|—|99999999|—|3|—|
|132010|132010|132011|—|100|0, 0|1|1|
|132011|132010|132011|—|300|200, 200|1|1|
|132020|132020|132021|—|500|400, 400|1|7|
|132030|134021|131042|—|99999999|—|4|—|
|133010|133010|133011|—|100|0, 0|1|1|
|133011|133010|133011|—|300|200, 200|1|1|
|133050|131042|131043|—|100|0, 0|1|3|
|134010|134010|134011|—|100|0, 0|1|1|
|134011|134010|134011|—|300|200, 200|1|1|
|134020|134020|134021|—|5000|700, 700|—|1|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|131031|OnAttack|200|—|—|
|131032|OnAttack|200|—|—|
|131033|OnAttack|#Element_Darkness_Ratio(200)|—|—|
|131040|OnAttack|200|—|—|
|133040|OnActiveSkill|1000|—|—|
|134031|OnState|1000|—|$Trigger.StateFlag & StateAttrFlag.CC|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9001.1|ModStat|AttackSpeed, 150|—|ElementalHarmony / 1|15000 / —|— / — / —|Myself / 1|—|
|9001.2|ModStatR|RunSpeedMms, 100|—|ElementalHarmony_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10002.1|GetDamageR|500|—|— / —|— / —|— / — / 70|Enemy / $CreatureFinalStat(FiredCreature;BaseAttackMaxHitCount) + 1|—|
|131010.1|CreateProjectile|131010|—|— / —|— / —|— / — / —|Myself / 1|—|
|131010.2|CreateServantProjectile|1, 131011|—|— / —|— / —|— / — / —|Myself / 1|—|
|131011.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|ProjectilePosition / 3|—|
|131020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|131030.1|UsePassiveSkill|131031|—|Element_Darkness / 1|12000 / —|— / — / —|Myself / 1|—|
|131030.2|UseSkill|134081|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|131030.3|ModStatR|Attack, 100|1, 21|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|131031.1|State|—|—|Element_Darkness_Mark / 1|5000 / —|— / — / —|TriggerTarget / 1|—|
|131031.3|GetDotR|#Element_Darkness_Dot(380)|0, 12|Element_Darkness_Dot / 1|99999999 / 1000|— / — / —|Parent / 1|P2, WatchCondition, ExpireOnConditionFail, $CreatureStateCountByFiredCreature(TargetCreature;Element_Darkness_Mark) > 0|
|131032.1|State|—|—|Element_Darkness_Mark / 1|5000 / —|— / — / —|TriggerTarget / 1|—|
|131032.3|GetDotR|#Element_Darkness_Dot(750)|0, 12|Element_Darkness_Dot / 1|99999999 / 1000|— / — / —|Parent / 1|P2, WatchCondition, ExpireOnConditionFail, $CreatureStateCountByFiredCreature(TargetCreature;Element_Darkness_Mark) > 0|
|131033.1|State|—|—|Element_Darkness_Mark / 1|5000 / —|— / — / —|TriggerTarget / 1|—|
|131033.3|GetDotR|#Element_Darkness_Dot(1450)|0, 12|Element_Darkness_Dot / 1|99999999 / 1000|— / — / —|Parent / 1|P2, WatchCondition, ExpireOnConditionFail, $CreatureStateCountByFiredCreature(TargetCreature;Element_Darkness_Mark) > 0|
|131033.4|ModStat|Weakness, 50|—|Element_Darkness_Weakness / 1|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|131040.1|CreateProjectile|131040|—|— / —|— / —|1000 / — / —|Myself / 1|—|
|131041.1|GetDamageR|#ShadowBat(360;250), Dot, 1|0, 21|— / —|— / —|— / — / —|Enemy / 1|—|
|131042.1|GetDamageR|#ShadowBat(900;250), Dot, 1|0, 21|— / —|— / —|— / — / —|Enemy / 1|—|
|131042.2|CreateProjectile|133050|—|— / —|— / —|— / — / —|FiredTargetGround / 1|Disabled, CanUseToDeadTarget, $ProjectileFireCount() == 0|
|131043.1|GetDamageR|3000, Dot, 1|0, 21|— / —|— / —|— / — / —|Enemy / 1|—|
|132010.1|CreateProjectile|132010|—|— / —|— / —|— / — / —|Myself / 1|—|
|132010.2|CreateServantProjectile|1, 132011|—|— / —|— / —|— / — / —|Myself / 1|—|
|132011.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / 50|ProjectilePosition / 5|—|
|132020.1|GetDamageR|2200, None, 1|0, 12|— / —|— / —|— / — / 60|Myself / 7|—|
|132020.2|CreateProjectile|132020|—|— / —|— / —|— / — / —|Myself / 1|—|
|132020.3|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1, Disabled|
|132021.1|GetDamageR|3300, None, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|132021.2|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1, Disabled|
|132030.1|SetSkill|131040, 1, Value, 132030, 0|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132050.1|SetSkill|131030, 1, Value, 131032, 0|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132050.2|ModFiredStateMaxStack|Element_Darkness_Mark, 1|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132070.1|ModStat|CriticalChance, 60|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132070.2|ModStat|CriticalPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|132080.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133010.1|CreateProjectile|133010|—|— / —|— / —|— / — / —|Myself / 1|—|
|133010.2|CreateServantProjectile|1, 133011|—|— / —|— / —|— / — / —|Myself / 1|—|
|133011.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / 45|ProjectilePosition / 6|—|
|133020.1|SpawnServant|1, Follow, 200|—|ShadowServant / 1|15000 / —|— / — / —|Myself / 1|—|
|133020.2|ModStat|BaseAttackPower, 100|—|— / —|— / —|— / — / —|Myself / 1|W1, Disabled|
|133020.3|SetServantSkill|1, 131010, 131011, 200, Dot|3, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|133020.4|SetServantSkill|1, 132010, 132011, 200, Dot|3, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|133020.5|SetServantSkill|1, 133010, 133011, 200, Dot|3, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|133020.6|SetServantSkill|1, 134010, 134011, 200, Dot|3, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|133030.1|GetHotByMaxHpR|40|0, 22|DarknessAscension / 1|15000 / 5000|— / — / —|Myself / 1|—|
|133030.2|ModStatR|Attack, 250|1, 21|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|133040.1|State|—|—|ShadowMomentum / 5|2000 / —|— / — / —|Myself / 1|—|
|133040.2|ModStat|AttackSpeed, $CreatureStateCount(UsedCreature;ShadowMomentum) * 40|1, 22|— / —|— / —|— / — / —|Myself / 1|W1|
|133040.3|ModStatR|Attack, 100|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|133050.1|ModSkillEnabled|131042, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133060.1|SetSkill|131030, 1, Value, 131033, 0|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133060.2|ModFiredStateMaxStack|Element_Darkness_Mark, 1|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133070.1|ModStatR|Attack, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133080.1|ModStatR|MaxHp, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|133080.2|ModStat|AttackPowerToBoss, 180|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134010.1|CreateProjectile|134010|—|— / —|— / —|— / — / —|Myself / 1|—|
|134010.2|CreateServantProjectile|1, 134011|—|— / —|— / —|— / — / —|Myself / 1|—|
|134011.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / 40|ProjectilePosition / 6|—|
|134020.1|CreateProjectile|134020|—|— / —|— / —|— / — / —|Myself / 1|—|
|134020.2|FireProjectile|134020, 4, False, 100|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|134021.1|CreateProjectile|132030|—|— / —|— / —|— / — / —|ProjectilePosition / 1|—|
|134030.1|ModStat|FinalDamage, 200|1, 21|DarknessEvasion / 1|15000 / —|— / — / —|Myself / 1|—|
|134030.2|UsePassiveSkill|134031|—|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|134031.1|UseSkill|134032|—|— / —|— / —|— / 100 / —|Myself / 1|—|
|134031.2|RemovePassiveSkill|134031|—|— / —|— / —|— / — / —|Parent / 1|P1|
|134032.1|ModStat|Toughness, 200|1, 22|DarknessEvasion_OnCc / 1|5000 / —|— / — / —|Myself / 1|—|
|134040.1|GetDamageR|28500, None, 4|0, 12|— / —|— / —|— / — / —|Myself / 15|—|
|134050.1|ModSkillStat|131043, 1, FinalDamage, 1500|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134060.1|ModSkillStat|131033, 0, FinalDamage, 1500|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134070.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134070.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134080.1|ModStatR|Attack, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134080.2|ModSkillEnabled|131030, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134081.1|CreateShieldByMaxHpR|100|0, 22|Shield / 1|5000 / —|— / — / —|Myself / 1|—|
|134090.1|ModStat|FinalDamage, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134090.2|ModStat|PiercePower, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134100.1|ModSkillStat|131042, 1, FinalDamage, 1200|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134100.2|ModSkillStat|132020, 1, FinalDamage, 1500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|134100.3|ModSkillStat|132021, 1, FinalDamage, 1500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9001|엘리멘탈 하모니|—|시전|80|60000|1|0|—|
|10002|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|131010|럭키 세븐|—|시전|15|—|1000|400|—|
|131011|럭키 세븐 연계 131011|—|연계|0|—|—|—|260×2 F21|
|131020|쉐도우 점프|미션 518|OnStart|0|—|—|—|—|
|131030|엘리멘트 : 다크니스|10|시전|10|28000|800|700|—|
|131031|엘리멘트 : 다크니스 연계 131031|—|OnAttack|0|—|—|—|—|
|131032|다크니스 어뎁팅 연계 131032|—|OnAttack|0|—|—|—|—|
|131033|다크니스 어뎁팅 II 연계 131033|—|OnAttack|0|—|—|—|—|
|131040|쉐도우 배트|15|OnAttack|0|1000|—|—|—|
|131041|쉐도우 배트 연계 131041|—|연계|0|—|—|—|#ShadowBat(360;250)×1 F21|
|131042|배트 커뮤니온 연계 131042|—|연계|0|—|—|—|#ShadowBat(900;250)×1 F21|
|131043|배트 커뮤니온 II 연계 131043|—|연계|0|—|—|—|3000×1 F21|
|132010|트리플 스로우|30|시전|25|—|1000|400|—|
|132011|트리플 스로우 연계 132011|—|연계|0|—|—|—|400×3 F21|
|132020|스타더스트|35|시전|50|19000|1000|600|2200×1 F12|
|132021|스타더스트 연계 132021|—|연계|0|—|—|—|3300×1 F12|
|132030|배트 커뮤니온|40|OnStart|0|—|—|—|—|
|132040|스로잉 액셀레이션|33|OnStart|0|—|—|—|—|
|132050|다크니스 어뎁팅|50|OnStart|0|—|—|—|—|
|132060|스로잉 마스터리|43|OnStart|0|—|—|—|—|
|132070|크리티컬 스로우|45|OnStart|0|—|—|—|—|
|132080|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|133010|쿼드러플 스로우|60|시전|50|—|1000|400|—|
|133011|쿼드러플 스로우 연계 133011|—|연계|0|—|—|—|800×5 F21|
|133020|쉐도우 서번트|63|시전|70|30000|700|200|—|
|133030|다크니스 어센션|69|시전|55|36000|600|500|—|
|133040|쉐도우 모멘텀|74|OnActiveSkill|0|—|—|—|—|
|133050|배트 커뮤니온 II|66|OnStart|0|—|—|—|—|
|133060|다크니스 어뎁팅 II|72|OnStart|0|—|—|—|—|
|133070|스피릿 스로잉|75|OnStart|0|—|—|—|—|
|133080|래디컬 다크니스|60|OnStart|0|—|—|—|—|
|134010|퀸터플 스로우|100|시전|130|—|1000|400|—|
|134011|퀸터플 스로우 연계 134011|—|연계|0|—|—|—|2900×5 F21|
|134020|다크니스 오멘|103|시전|150|38000|700|200|—|
|134021|다크니스 오멘 연계 134021|—|연계|0|—|—|—|—|
|134030|다크니스 이베이젼|115|시전|145|40000|700|600|—|
|134031|다크니스 이베이젼 연계 134031|—|OnState|0|—|—|—|—|
|134032|다크니스 이베이젼 연계 134032|—|연계|0|—|—|—|—|
|134040|쉐도우 스티치|105|시전|135|27000|2000|1600|28500×4 F12|
|134050|배트 커뮤니온 III|107|OnStart|0|—|—|—|—|
|134060|다크니스 어뎁팅 III|110|OnStart|0|—|—|—|—|
|134070|스로잉 엑스퍼트|120|OnStart|0|—|—|—|—|
|134080|사이펀 바이탈리티|117|OnStart|0|—|—|—|—|
|134081|사이펀 바이탈리티 연계 134081|—|연계|0|—|—|—|—|
|134090|다크니스 블레싱|125|OnStart|0|—|—|—|—|
|134100|시그너스 나이츠|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 시그너스 나이츠의 지정 값을 보정한다. 예를 들어 134010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 134010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9001은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 130015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 130025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 130055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 130065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 130115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 130125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 130175|StatData|SkillPower|150|—|150|
|시작 상시|130205 / 130205|ModStat|FinalDamage|50|—|50|
|시작 상시|132040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|132060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|132070 / —|ModStat|CriticalChance|60|22|81|
|시작 상시|132070 / —|ModStat|CriticalPower|100|22|136|
|시작 상시|132080 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|133070 / —|ModStatR|Attack|150|22|204|
|시작 상시|133080 / —|ModStatR|MaxHp|100|22|136|
|시작 상시|133080 / —|ModStat|AttackPowerToBoss|180|22|244|
|시작 상시|134070 / —|ModStat|SkillPower|150|22|204|
|시작 상시|134070 / —|ModStat|MaxDamageRatio|300|22|408|
|시작 상시|134080 / —|ModStatR|Attack|150|22|204|
|시작 상시|134090 / —|ModStat|FinalDamage|120|22|163|
|시작 상시|134090 / —|ModStat|PiercePower|50|22|68|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|130010|131010|130010|131011 op1 GiveDamagePower1 +15%|
|14|130015|—|—|직접 MainStat +30|
|15|130020|131010|130020|131011 op1 대상 수 +1|
|17|130025|—|—|직접 CriticalChance +50|
|19|130030|131010|130030|131011 op1 GiveDamagePower1 +20%|
|21|130035|131030|130035|131030 op1 DurationMs +50%|
|22|130040|131010|130040|131011 op1 대상 수 +1|
|24|130045|131040|130045|131040 op0 발동 확률 raw +150|
|26|130050|131010|130050|131011 op1 GiveDamagePower1 +20%|
|28|130055|—|—|직접 BaseAttackPower +150|
|32|130060|132010|130060|132011 op1 GiveDamagePower1 +15%|
|34|130065|—|—|직접 HitChance +5|
|37|130070|132010|130070|132011 op1 대상 수 +1|
|39|130075|132020|130075|132020 op1 GiveDamagePower1 +80%, 132021 op1 GiveDamagePower1 +80%|
|42|130080|132010|130080|132011 op1 GiveDamagePower1 +20%|
|44|130085|132030|130085|131042 op1 GiveDamagePower1 +50%|
|47|130090|132010|130090|132011 op1 AttackPowerToBoss +150|
|49|130095|132020|130095|132020 op3 활성화 Stun, 132021 op2 활성화 Stun|
|52|130100|132010|130100|132011 op1 GiveDamagePower1 +20%|
|54|130105|132050|130105|시전자별 최대 중첩 변경 Element_Darkness_Mark 1|
|56|130110|132010|130110|132011 op1 타수 +1|
|58|130115|—|—|직접 MaxDamageRatio +100|
|62|130120|133010|130120|133011 op1 GiveDamagePower1 +10%|
|64|130125|—|—|직접 BaseAttackMaxHitCount +1|
|66|130130|133010|130130|133011 op1 GiveDamagePower1 +11%|
|68|130135|133020|130135|133020 op2 활성화 ModStat BaseAttackPower,100|
|71|130140|133010|130140|133011 op1 AttackPowerToBoss +100|
|73|130145|133050|130145|131043 op0 GiveDamagePower1 +50%|
|76|130150|133010|130150|133011 op1 GiveDamagePower1 +12%|
|78|130155|133030|130155|133030 op0 SkillCoolTimeMs -30%|
|80|130160|133010|130160|133011 op1 GiveDamagePower1 +13%|
|82|130165|133060|130165|131033 op0 GiveDamagePower1 +50%|
|84|130170|133010|130170|133011 op1 AttackPowerToBoss +100|
|86|130175|—|—|직접 SkillPower +150|
|88|130180|133010|130180|133011 op1 GiveDamagePower1 +14%|
|90|130185|133040|130185|133040 op3 활성화 ModStatR Attack,100|
|92|130190|133010|130190|133011 op1 GiveDamagePower1 +15%|
|94|130195|133050|130195|투사체 133050 MaxTargetCount 1 변화|
|96|130200|133010|130200|133011 op1 타수 +1|
|98|130205|133070|130205|ModStat FinalDamage 50|
|102|130210|134010|130210|134011 op1 GiveDamagePower1 +10%|
|104|130215|133020|130215|133020 op1 DurationMs +30%|
|106|130220|134010|130220|134011 op1 GiveDamagePower1 +11%|
|108|130225|134020|130225|투사체 134020 TickTimeMs[0] -200 변화, 투사체 134020 TickTimeMs[1] -200 변화|
|111|130230|134010|130230|134011 op1 AttackPowerToBoss +100|
|113|130235|134040|130235|134040 op1 GiveDamagePower1 +50%|
|116|130240|134010|130240|134011 op1 GiveDamagePower1 +12%|
|118|130245|134050|130245|134050 op1 ModSkillStat Values[3] +50%|
|120|130250|134010|130250|134011 op1 GiveDamagePower1 +13%|
|122|130255|134060|130255|134060 op1 ModSkillStat Values[3] +50%|
|124|130260|134010|130260|134011 op1 AttackPowerToBoss +100|
|126|130265|134030|130265|134030 op0 DurationMs +50%|
|128|130270|134010|130270|134011 op1 GiveDamagePower1 +14%|
|130|130275|134020|130275|134020 op2 활성화 FireProjectile 134020,4,False,100|
|132|130280|134010|130280|134011 op1 GiveDamagePower1 +15%|
|134|130285|134060|130285|131033 op4 활성화 ModStat Weakness,50|
|136|130290|134010|130290|134011 op1 타수 +1|
|138|130295|134050|130295|투사체 132030 MaxFireCount 2 변화|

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


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

133020은 15초간 슬롯 1을 열며 쿨은 30초다. 기본 공격의 같은 시전 틱에 복제 투사체를 요청한다. 134010 op2는 투사체 134011을 생성하고 200ms 간격, 수명 300ms, 최대 1회다. 130275의 134020 op2는 100ms 뒤 4회 요청하고 정기 틱을 재설정하지 않는다. Element_Darkness_Mark 기본 상한 1에 130105·132050·133060이 각 1을 더해 시전자별 최대 4다.

133020과 복제 대상의 실효 레벨이 모두 120이면 서번트 비율은 200 × 1.36 = 272다. 134011의 1타 raw는 2900 × 1.48 = 4292이며 복제분 환산은 4292 × 0.272 = 1167.424다. 피해 단계의 실제 정수화 전 비교값이다. 130135가 여는 BaseAttackPower 100은 별개다.

|작업|처리|RVA|
|---|---|---|
|ModFiredStateMaxStack|해당 시전자가 부여한 상태의 최대 중첩 수에 정수를 더한다. 시전자별로 분리한다.|0x71AD320, 0x71AD3DF, 0x71AD400, 0x760F9B0, 0x760FC80|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|CreateServantProjectile|Values[0]은 서번트 슬롯, Values[1]은 투사체 ID다. 해당 슬롯이 있어야 원 공격 작업에서 생성한다.|0x719FF60, 0x71A006C, 0x71A0092, 0x7061621, 0x7061652|
|SetSkill|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|
|SpawnServant|슬롯에 서번트를 등록하고 종료 시 제거한다. Follow의 200은 이동 동기화 지연 ms다.|0x72E8E10, 0x72E8F51, 0x72E9330, 0x72E937B|
|SetServantSkill|슬롯·원 공격·복제 공격·비율·추가 플래그를 등록한다. 복제 피해는 DamageRatio/1000을 곱한다.|0x71B4E90, 0x71B4FFC, 0x71B5060, 0x71B510F, 0x71B5130, 0x72F2390, 0x74AF082, 0x74AF109, 0x74AF121, 0x74AF125|
|FireProjectile|기존 투사체를 찾아 발사 횟수만큼 즉시 판정을 요청한다. 네 번째 값이 양수면 그만큼 ms 뒤 예약한다. 세 번째 값이 참이면 다음 정기 틱 시각을 재설정한다.|0x71A8670, 0x71A87DA, 0x71A883C, 0x71A8873, 0x7A5AF10, 0x7A5AFDB, 0x7A5AFFB, 0x7A5B020|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|130105.1|ModFiredStateMaxStack|Element_Darkness_Mark 1 → 2 (단독)|99999999 / 0 / —|OnStart, M130105, IsSticky|
|132050.2|ModFiredStateMaxStack|Element_Darkness_Mark 1 → 2 (단독)|99999999 / 0 / —|OnStart, IsSticky|
|133060.2|ModFiredStateMaxStack|Element_Darkness_Mark 1 → 2 (단독)|99999999 / 0 / —|OnStart, IsSticky|
|130195.1|ModSkillProjectile|133050 MaxTargetCount 3 → 4|99999999 / 0 / —|OnStart, M130195, IsSticky|
|130225.1|ModSkillProjectile|134020 TickTimeMs[0] 700 → 500|99999999 / 0 / —|OnStart, M130225, IsSticky|
|130225.2|ModSkillProjectile|134020 TickTimeMs[1] 700 → 500|99999999 / 0 / —|OnStart, M130225, IsSticky|
|130295.1|ModSkillProjectile|132030 MaxFireCount 4 → 6|99999999 / 0 / —|OnStart, M130295, IsSticky|
|131010.2|CreateServantProjectile|슬롯 1 → 투사체 131011 → [131011]|— / 0 / —|cast|
|132010.2|CreateServantProjectile|슬롯 1 → 투사체 132011 → [132011]|— / 0 / —|cast|
|133010.2|CreateServantProjectile|슬롯 1 → 투사체 133011 → [133011]|— / 0 / —|cast|
|134010.2|CreateServantProjectile|슬롯 1 → 투사체 134011 → [134011]|— / 0 / —|cast|
|132030.1|SetSkill|131040.1 Value[0] ← 132030|99999999 / 0 / —|OnStart, IsSticky|
|132050.1|SetSkill|131030.1 Value[0] ← 131032|99999999 / 0 / —|OnStart, IsSticky|
|133060.1|SetSkill|131030.1 Value[0] ← 131033|99999999 / 0 / —|OnStart, IsSticky|
|133020.1|SpawnServant|슬롯 1, Follow, 이동 +200ms|15000 / 0 / —|cast|
|133020.3|SetServantSkill|131010 → 131011, Dot, F22 비율 200 → 272|— / 0 / —|cast, W1 ShadowServant 15000|
|133020.4|SetServantSkill|132010 → 132011, Dot, F22 비율 200 → 272|— / 0 / —|cast, W1 ShadowServant 15000|
|133020.5|SetServantSkill|133010 → 133011, Dot, F22 비율 200 → 272|— / 0 / —|cast, W1 ShadowServant 15000|
|133020.6|SetServantSkill|134010 → 134011, Dot, F22 비율 200 → 272|— / 0 / —|cast, W1 ShadowServant 15000|
|134020.2|FireProjectile|134020 → [134021], 4회, 예약 +100ms, 정기 틱 유지, 간격 ['700', '700']|— / 0 / —|cast, Disabled, 해금 130275|

### 계수 예시

a와 b는 첫째·둘째 인자, S는 공속 raw, M은 시전자별 최대 중첩, c는 계산 시점 대상에 남은 자기 표식 수다. 각 행에서 입력과 결과의 순서는 같다. 실효 레벨을 가정한 절사 전 값이다.

|출처|매크로|식|열|입력|Lv1|Lv120|
|---|---|---|---|---|---|---|
|131031.3|#Element_Darkness_Dot(380)|시전자별 Element_Darkness_Mark 수 × a|12|표식 1, 표식 4|380, 1520|608, 2432|
|131032.3|#Element_Darkness_Dot(750)|시전자별 Element_Darkness_Mark 수 × a|12|표식 1, 표식 4|750, 3000|1200, 4800|
|131033.3|#Element_Darkness_Dot(1450)|시전자별 Element_Darkness_Mark 수 × a|12|표식 1, 표식 4|1450, 5800|2320, 9280|
|131041.1|#ShadowBat(360;250)|a × max(1000 − fireCount × b, b) / 1000|21|fireCount=0, fireCount=1, fireCount=2, fireCount=3, fireCount=4|360, 270, 180, 90, 90|532.8, 399.6, 266.4, 133.2, 133.2|
|131042.1|#ShadowBat(900;250)|a × max(1000 − fireCount × b, b) / 1000|21|fireCount=0, fireCount=1, fireCount=2, fireCount=3, fireCount=4|900, 675, 450, 225, 225|1332, 999, 666, 333, 333|
|131033.TriggerRatio|#Element_Darkness_Ratio(200)|IsBoss ? a : 2 × a|—|보스, 일반|200, 400|200, 400|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|Element_Darkness_Dot|( $CreatureStateCountByFiredCreature(TargetCreature;Element_Darkness_Mark) * {0} )|
|Element_Darkness_Ratio|#if( $CreatureIsBoss(TargetCreature) ; {0} ; ({0} * 2) )|
|ShadowBat|( {0} * $Max( ( 1000 - $ProjectileFireCount() * {1} ) ; {1} ) / 1000 )|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9001.1|ElementalHarmony|15000|예|
|131030.1|Element_Darkness|12000|예|
|131031.1|Element_Darkness_Mark|5000|아니오|
|131032.1|Element_Darkness_Mark|5000|아니오|
|131033.1|Element_Darkness_Mark|5000|아니오|
|133020.1|ShadowServant|15000|예|
|133030.1|DarknessAscension|15000|예|
|133040.1|ShadowMomentum|2000|예|
|134030.1|DarknessEvasion|15000|예|
|134032.1|DarknessEvasion_OnCc|5000|예|
|134081.1|Shield|5000|예|

### 보완 후 미확인

- 예상 패널 및 실시간 정보창에서 초기 타이머가 표시되는 정확한 프레임
- 시전자 소멸·웨이브 교체 시 복제 취소와 서로 다른 크리처 사이의 버프·피해 순서
- 허수아비의 실제 보스·CC 설정
- 지연 후 식을 재평가하는 경우의 fireCount. [반사형의 무지연 첫 발사와 기공 판정](combat-share-and-lifetime.md)은 별도 확인했다.

unreleased.json의 제외 스킬과 교집합이 없다. 서버 개방 여부를 보증하지 않는다.

## 투사체 판정 시점

[공통 호출 경로와 검증 예시](job-sim-rules.md#생성발사피해-시점별-판정) · simRules.projectileSnapshot

일반 직접 피해는 GetDamageR.OnBegin(0x71A991F), 지속 피해는 GetDotR.OnTick(0x71A9C46)에서 시전자를 따라간다. 시전자에게 유효한 최종뎀은 피해 처리 중 0x74AE103에서 조회해 한 번만 반영한다. 설치·발사 시 최종뎀을 따로 저장하지 않는다. 고정 간격은 공속으로 나누지 않는다. 주기 식은 다음 예약 시 평가한다.

### 쉐도우 서번트 133020

소환 시 버프 목록을 복사하지 않는다. 원 공격의 공속이 행동 시계에 반영되고 같은 400ms 틱에서 복제 요청이 나온다. 별도 공속이나 200ms 자동 공격을 추가하지 않는다. 투사체 생성 때 복제 비율과 Dot 플래그 등 네 필드를 복사한다(0x7061652·0x72F2660). 피해는 당시 시전자 스탯으로 계산한 뒤 복제 비율을 적용한다(0x74AF109~0x74AF125). 복제 비율은 133020의 F22, 복제 공격 자체는 원 공격의 레벨을 따른다.

|원 공격|복제 투사체 → 피해 스킬|원 시전 틱|생성 후 예약|거리 지연 인자|
|---|---|---|---|---|
|131010|131011 → 131011|400ms|200ms × 1|0|
|132010|132011 → 132011|400ms|200ms × 1|50|
|133010|133011 → 133011|400ms|200ms × 1|45|
|134010|134011 → 134011|400ms|200ms × 1|40|

예를 들어 134010과 그 복제는 둘 다 134011 피해 작업을 사용한다. 투사체 ID와 복제 정보로 원타·복제를 구분한다. 20% 최종뎀이 원타 뒤 만료되면 복제에는 그 효과가 없다. 서번트가 정상 만료돼도 기존 투사체는 유지된다.

|투사체|직접 연결된 피해 작업|저장·평가 기준|
|---|---|---|
|131010|131011.1 GetDamageR|피해 처리 시 원 시전자 조회|
|131011|131011.1 GetDamageR|생성 시 복제 비율·플래그 고정, 피해 처리 시 원 시전자 조회|
|131040|131041.1 GetDamageR|피해 처리 시 원 시전자 조회|
|132010|132011.1 GetDamageR|피해 처리 시 원 시전자 조회|
|132011|132011.1 GetDamageR|생성 시 복제 비율·플래그 고정, 피해 처리 시 원 시전자 조회|
|132020|132021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|132030|131042.1 GetDamageR|피해 처리 시 원 시전자 조회|
|133010|133011.1 GetDamageR|피해 처리 시 원 시전자 조회|
|133011|133011.1 GetDamageR|생성 시 복제 비율·플래그 고정, 피해 처리 시 원 시전자 조회|
|133050|131043.1 GetDamageR|피해 처리 시 원 시전자 조회|
|134010|134011.1 GetDamageR|피해 처리 시 원 시전자 조회|
|134011|134011.1 GetDamageR|생성 시 복제 비율·플래그 고정, 피해 처리 시 원 시전자 조회|
|134020|—|직접 피해 없음. 후속 작업별 판정|

### 쉐도우 서번트 133020 만료와 마지막 복제

1.19.0 정적 확인 범위는 시전자가 살아 있고 전투가 계속되는 경우다. E는 슬롯 1이 실제로 해제되는 틱이다. 기본 지속 15초에 부착 시점과 지속 보정(104레벨 마스터리 130215 등)을 반영한다. [같은 틱의 공통 처리 순서](job-sim-rules.md)를 따른다.

|시점|시뮬 처리|근거 RVA|
|---|---|---|
|E의 스킬 처리|131010·132010·133010·134010의 두 번째 작업이 이때 실행되고 슬롯과 매핑이 있으면 마지막 복제를 만든다. 시전 시작만으로 예약하지 않는다.|CreateServantProjectile.OnBegin 0x71A006C~0x71A0092, 복제 정보 복사 0x7061652|
|E의 지속 종료|서번트와 스킬 매핑을 제거한다. 이 경로는 이미 만든 투사체나 발사 큐를 지우지 않는다.|SpawnServant.OnEnd 0x72E937B, SetServantSkill.OnEnd 0x71B518A|
|E 및 이후 투사체 갱신|기존 투사체는 저장한 복제 정보를 읽어 원 시전자 쪽에 발사를 등록한다. 이때 슬롯을 다시 검사하지 않는다. 재등록 전 새 복제 요청은 생략한다.|0x7A624A7~0x7A62628, 0x7A62F24~0x7A62F6E, 슬롯 부재 분기 0x71A0074|

예를 들어 134011이 E에서 첫 발사 시각에 도달하면 슬롯 해제 뒤에도 발사 가능하다. E의 스킬 처리 중 새로 만든 134011은 명목상 E+200ms에 한 번 발사할 수 있다(수명 300ms). 이는 발사 조건을 만족한 예시다. 명중과 피해 시각은 별도로 판정한다. 시전자 사망·웨이브 교체·강제 제거가 겹친 경우는 미확인이다.
