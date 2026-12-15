# 아크메이지(불,독) 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/archmage-fp-combat.json) · [MP JSON](../src/data/archmage-fp-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 5. 주스탯 INT, 부스탯 LUK. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **INT + LUK/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 51010, 52010, 53010, 54010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.ArchMageFP.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9000은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 52020의 독 속성 조건은 52020과 53033을 제외한다. ArchMagePoison은 기본 최대 5개다. 53050은 시전자별 독 수 × 30을 GiveDamagePower2에, 54090은 불·독에 수 × 40을 GiveDamagePower3에 넣는다. 53031은 자기 연계 53032를 제외한 불 속성 OnHit에서 독이 있고 2초 잠금이 없을 때 53032를 호출한다.
- 미스트 이럽션 54020은 53020 영역 내 적 사망이 조건이다. 단일 보스 생존 중 주기 피해로 추가하지 않는다. 54031은 자기를 제외한 공격 시 30%, 쿨 1초다. 54060은 30초간 4초마다 54061을 예약한다. 53080은 MP 35% 이상일 때 최종뎀 150과 MP 소모율 100을 켠다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|52060|52060|52061|—|20000|1000, 1000|—|3|
|53020|53020, 54040|53021|54020, 54021|20000|800, 800|—|10|
|53030|53030|53033|—|15000|2000, 2000|—|—|
|54020|—|54021|—|20000|99999999, 99999999|2|10|
|54021|—|54021|—|20000|19800, 19800|1|10|
|54040|54040|54041|—|1900|100, 100|—|—|
|54041|54040|54042|—|2000|1900, 1900|1|10|
|54060|54060|54061|—|30000|4000, 4000|—|3|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|51011|OnTryAttack|1000|—|$Trigger.SkillIndex == 51010|
|52020|OnHit|500|—|$Trigger.SkillAttrFlag & SkillAttrFlag.Poison && $Trigger.SkillIndex != 52020 && $Trigger.SkillIndex != 53033|
|52060|OnAttack|500|—|$Trigger.SkillAttrFlag & SkillAttrFlag.Fire && $Trigger.SkillIndex != 52061|
|52080|OnAttack|500|—|—|
|53031|OnHit|1000|—|$Trigger.SkillIndex != 53032 && $Trigger.SkillAttrFlag & SkillAttrFlag.Fire|
|53041|OnTimer|1000|20000, 20000, 1|—|
|53060|OnAttack|250|—|—|
|54020|OnEnemyDie|1000|—|$ExistCreatureInProjectileArea(TargetCreature;53020;UsedCreature)|
|54031|OnAttack|300|—|$Trigger.SkillIndex != 54031|
|54043|OnAttack|50|—|$Trigger.SkillAttrFlag & SkillAttrFlag.Fire|
|54080|OnAttack|250|—|—|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9000.1|ModStat|AttackSpeed, 150|—|10070 / 1|15000 / —|— / — / —|Myself / 1|—|
|9000.2|ModStatR|RunSpeedMms, 100|—|10070_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|51010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / 50|Enemy / 1|—|
|51011.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|TriggerTarget / 2|ExcludeTarget|
|51020.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|51030.1|ModStatR|Attack, 120|1, 21|MagicGuard / 1|15000 / —|200 / — / —|Myself / 1|—|
|51030.2|ModStatR|Defence, 120|1, 21|MagicGuard_2 / 1|— / —|200 / — / —|Myself / 1|W1|
|51040.1|DashFromMyself|2500, 0, 0, ManualDirection|—|— / —|— / —|— / — / —|Myself / 1|—|
|51040.2|ModCoolTimeR|51040, -500|—|— / —|— / —|— / — / —|Myself / 1|$CheckDungeonType(Campaign) > 0 && $CheckIsTrial() == 0|
|52010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|52020.1|GetDotR|120|0, 21|ArchMagePoison / 5|20000 / 1000|— / — / —|TriggerTarget / 1|—|
|52030.1|GetDamageR|2000, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 6|—|
|52030.2|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1|
|52040.1|ModStatR|Attack, 200|1, 21|Meditation / 1|15000 / —|200 / — / —|Ally / 0|—|
|52050.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|52060.1|CreateProjectile|52060, OperationCenterPosition|—|— / —|— / —|— / — / —|TriggerTarget / 1|—|
|52061.1|GetDamageR|130, Dot, 1|0, 21|— / —|— / —|— / — / —|Enemy / 1|—|
|52070.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|52080.1|GetMpR|15|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|53010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|53020.1|GetDamageR|1600, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 10|—|
|53020.2|CreateProjectile|53020|—|— / —|— / —|— / — / —|Myself / 1|—|
|53021.1|GetDamageR|700, Dot, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|53030.1|UsePassiveSkill|53031|—|PoisonRegion / 1|15000 / —|— / — / —|Myself / 1|—|
|53030.2|CreateProjectile|53030|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|53031.1|UseSkillToTarget|53032|—|— / —|— / —|— / — / —|TriggerTarget / 1|$CreatureStateCountByFiredCreature(TargetCreature;PoisonRegion_Attack) == 0 && $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) > 0|
|53032.1|GetDamageR|1200, None, 2|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|53032.2|State|—|—|PoisonRegion_Attack / 1|2000 / —|— / — / —|Enemy / 1|—|
|53032.3|UseSkillToTarget|53032|—|— / —|— / —|— / 500 / —|Enemy / 1|ExcludeTarget, $CreatureStateCountByFiredCreature(TargetCreature;PoisonRegion_Attack) == 0 && $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) > 0|
|53033.1|GetDotR|80|0, 21|ArchMagePoison / 5|20000 / 1000|— / — / —|Enemy / 1|$CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) == 0|
|53040.1|ModStatR|Defence, 250|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|53040.2|UsePassiveSkill|53041|—|— / —|99999999 / —|— / 100 / —|Myself / 1|IsSticky|
|53041.1|State|—|—|ImmuneDebuff / 1|2000 / —|— / — / —|Myself / 1|—|
|53050.1|ModDamagePipelineStat|0, 0, GiveDamagePower2, $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 30|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|53050.2|ModStat|Toughness, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|53060.1|ModStat|Weakness, 120|1, 22|ElementalReset / 1|7000 / —|— / — / —|TriggerTarget / 1|—|
|53070.1|ModStat|CriticalChance, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|53070.2|ModStat|CriticalPower, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|53080.1|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|53080.2|ModStat|MpConsumeRatio, 100|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky, WatchCondition, $CreatureFinalStat(FiredCreature;MpRatio)>=350|
|54010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|54020.1|FireProjectile|54020, 1, TRUE, 100|—|— / —|— / —|— / — / —|Myself / 1|—|
|54021.1|GetDamageR|30000, None, 1|0, 12|— / —|— / —|500 / — / —|Enemy / 1|Disabled|
|54022.1|ModSkillEnabled|54021, 1|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54030.1|GetDamageR|6000, None, 3|0, 12|— / —|— / —|— / 1000 / —|FiredTargetGround / 7|—|
|54031.1|GetDamageR|9500, Dot, 1|0, 21|— / —|— / —|— / 1000 / —|TriggerTarget / 1|Disabled|
|54040.1|CreateProjectile|54040|—|— / —|— / —|— / — / —|Myself / 1|—|
|54040.2|CreateProjectile|54041|—|— / —|— / —|— / — / —|Myself / 1|—|
|54040.6|CreateProjectile|53020|—|— / —|— / —|— / — / —|Myself / 1|Disabled|
|54041.1|GetDotR|1500|0, 12|ArchMageBurn / 5|10000 / 500|— / — / —|Enemy / 0|$CreatureIsBoss(TargetCreature) == 1|
|54041.2|GetDotR|1500|0, 12|ArchMageBurn / 5|20000 / 500|— / — / —|Enemy / 0|$CreatureIsBoss(TargetCreature) == 1|
|54042.1|GetDamageR|12000, None, 3|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|54043.1|GetDotR|1500|0, 12|ArchMageBurn / 5|10000 / 500|— / — / —|TriggerTarget / 1|Disabled, $CreatureIsBoss(TargetCreature) == 1|
|54043.2|GetDotR|1500|0, 12|ArchMageBurn / 5|20000 / 500|— / — / —|TriggerTarget / 1|Disabled, $CreatureIsBoss(TargetCreature) == 1|
|54050.1|ModStat|FinalDamage, 150|1, 21|Infinity / 1|15000 / —|1500 / — / —|Myself / 1|—|
|54050.2|ModStatOnTick|FinalDamage, 10, 10|1, 21|InfinityStack / 1|— / 1000|1500 / — / —|Myself / 1|W1|
|54060.1|CreateProjectile|54060|—|— / —|— / —|— / — / —|Myself / 1|—|
|54061.1|GetDamageR|35000, None, 1|0, 12|— / —|— / —|— / 1000 / —|Enemy / 1|—|
|54070.1|ModStat|BuffDurationRatio, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54080.1|ModStat|FinalDamage, 30|1, 22|ArcaneAim / 5|10000 / —|— / — / —|Myself / 1|—|
|54090.1|ModAttrDamagePipelineStat|Fire, GiveDamagePower3, $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 40|2, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54090.2|ModAttrDamagePipelineStat|Poison, GiveDamagePower3, $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 40|2, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.1|ModSkillStat|53032, 1, FinalDamage, 100|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.2|ModSkillStat|53020, 1, FinalDamage, 100|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.3|ModSkillStat|53021, 1, FinalDamage, 100|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.4|ModSkillStat|52061, 1, FinalDamage, 500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.5|ModSkillStat|52020, 1, FinalDamage, 1500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.6|ModSkillStat|53033, 1, FinalDamage, 1500|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|54100.7|ModSkillStat|52030, 1, FinalDamage, 800|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9000|민첩한 몸놀림|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|51010|에너지 볼트|—|시전|15|—|1000|600|260×2 F21|
|51011|에너지 볼트 연계 51011|—|OnTryAttack|0|—|—|—|260×2 F21|
|51020|마나 웨이브|미션 518|OnStart|0|—|—|—|—|
|51030|매직 가드|15|시전|5|30000|600|0|—|
|51040|텔레포트|10|시전|10|10000|300|200|—|
|52010|플레임 오브|30|시전|25|—|1000|600|400×3 F21|
|52020|엘리멘탈 드레인|50|OnHit|0|—|—|—|—|
|52030|포이즌 브레스|38|시전|45|18000|1000|600|2000×3 F12|
|52040|메디테이션|40|시전|50|30000|600|0|—|
|52050|매직 액셀레이션|33|OnStart|0|—|—|—|—|
|52060|이그나이트|35|OnAttack|0|2500|—|—|—|
|52061|이그나이트 연계 52061|—|연계|0|—|—|—|130×1 F21|
|52070|스펠 마스터리|43|OnStart|0|—|—|—|—|
|52080|MP 이터|45|OnAttack|0|500|—|—|—|
|53010|익스플로젼|60|시전|50|—|1000|500|800×5 F21|
|53020|포이즌 미스트|63|시전|70|35000|1000|600|1600×3 F12|
|53021|포이즌 미스트 연계 53021|—|연계|0|—|—|—|700×1 F12|
|53030|포이즌 리젼|69|시전|65|27000|1000|600|—|
|53031|포이즌 리젼 연계 53031|—|OnHit|0|—|—|—|—|
|53032|포이즌 리젼 연계 53032|—|연계|0|—|—|—|1200×2 F12|
|53033|엘리멘탈 드레인 연계 53033|—|연계|0|—|—|—|—|
|53040|엘리멘탈 어댑팅|60|OnStart|0|—|—|—|—|
|53041|엘리멘탈 어댑팅 연계 53041|—|OnTimer|0|—|—|—|—|
|53050|익스트림 매직|66|OnStart|0|—|—|—|—|
|53060|엘리멘탈 리셋|72|OnAttack|0|—|—|—|—|
|53070|매직 크리티컬|74|OnStart|0|—|—|—|—|
|53080|엘리먼트 앰플리피케이션|75|OnStart|0|—|—|—|—|
|54010|플레임 스윕|100|시전|130|—|1000|500|2900×5 F21|
|54020|미스트 이럽션|103|OnEnemyDie|0|4000|—|—|—|
|54021|미스트 이럽션 연계 54021|—|연계|0|—|—|—|30000×1 F12 해금 필요|
|54022|미스트 이럽션 연계 54022|—|OnStart|0|—|—|—|—|
|54030|메테오|105|시전|105|33000|1300|300,400,500|6000×3 F12|
|54031|메테오 연계 54031|—|OnAttack|0|1000|—|—|9500×1 F21 해금 필요|
|54040|플레임 헤이즈|107|시전|150|25000|1000|600|—|
|54041|플레임 헤이즈 연계 54041|—|연계|0|—|—|—|—|
|54042|플레임 헤이즈 연계 54042|—|연계|0|—|—|—|12000×3 F12|
|54043|플레임 헤이즈 연계 54043|—|OnAttack|0|—|—|—|—|
|54050|인피니티|110|시전|90|30000|600|0|—|
|54060|이프리트|115|시전|180|80000|1200|600|—|
|54061|이프리트 연계 54061|—|연계|0|—|—|—|35000×1 F12|
|54070|마스터 매직|117|OnStart|0|—|—|—|—|
|54080|아케인 에임|120|OnAttack|0|—|—|—|—|
|54090|퍼번트 드레인|125|OnStart|0|—|—|—|—|
|54100|메이플 용사|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 메이플 용사의 지정 값을 보정한다. 예를 들어 54010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 54010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9000은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 50015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 50025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 50055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 50065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 50115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 50125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 50175|StatData|SkillPower|150|—|150|
|시작 조건·재계산|50095 / 50095|ModStat|AttackSpeed|70|—|70|
|시작 상시|52050 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|52070 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|53040 / —|ModStatR|Defence|250|22|340|
|시작 상시|53050 / —|ModStat|Toughness|50|22|68|
|시작 상시|53070 / —|ModStat|CriticalChance|80|22|108|
|시작 상시|53070 / —|ModStat|CriticalPower|120|22|163|
|시작 조건·재계산|53080 / —|ModStat|FinalDamage|150|22|204|
|시작 조건·재계산|53080 / —|ModStat|MpConsumeRatio|100|—|100|
|시작 상시|54070 / —|ModStat|BuffDurationRatio|100|22|136|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|50010|51010|50010|51010 op0 GiveDamagePower1 +15%, 51011 op0 GiveDamagePower1 +15%|
|14|50015|—|—|직접 MainStat +30|
|15|50020|51010|50020|51011 op0 대상 수 +1|
|17|50025|—|—|직접 CriticalChance +50|
|19|50030|51010|50030|51010 op0 GiveDamagePower1 +20%, 51011 op0 GiveDamagePower1 +20%|
|21|50035|51030|50035|51030 op0 SkillCoolTimeMs -30%|
|22|50040|51010|50040|51011 op0 대상 수 +1|
|24|50045|51040|50045|51040 op0 SkillCoolTimeMs -30%|
|26|50050|51010|50050|51010 op0 GiveDamagePower1 +20%, 51011 op0 GiveDamagePower1 +20%|
|28|50055|—|—|직접 BaseAttackPower +150|
|32|50060|52010|50060|52010 op1 GiveDamagePower1 +15%|
|34|50065|—|—|직접 HitChance +5|
|37|50070|52010|50070|52010 op1 대상 수 +1|
|39|50075|52030|50075|52030 op1 GiveDamagePower1 +70%|
|42|50080|52010|50080|52010 op1 GiveDamagePower1 +20%|
|44|50085|52040|50085|52040 op1 DurationMs +30%|
|47|50090|52010|50090|52010 op1 AttackPowerToBoss +150|
|49|50095|52080|50095|ModStat AttackSpeed 70|
|52|50100|52010|50100|52010 op1 GiveDamagePower1 +20%|
|54|50105|52060|50105|52061 op1 GiveDamagePower1 +100%|
|56|50110|52010|50110|52010 op1 타수 +1|
|58|50115|—|—|직접 MaxDamageRatio +100|
|62|50120|53010|50120|53010 op1 GiveDamagePower1 +10%|
|64|50125|—|—|직접 BaseAttackMaxHitCount +1|
|66|50130|53010|50130|53010 op1 GiveDamagePower1 +11%|
|68|50135|53020|50135|53020 op1 GiveDamagePower1 +50%, 53021 op1 GiveDamagePower1 +50%|
|71|50140|53010|50140|53010 op1 AttackPowerToBoss +100|
|73|50145|53030|50145|53030 op2 활성화 CreateProjectile 53030|
|76|50150|53010|50150|53010 op1 GiveDamagePower1 +12%|
|78|50155|53030|50155|53032 op1 GiveDamagePower1 +50%|
|80|50160|53010|50160|53010 op1 GiveDamagePower1 +13%|
|82|50165|53060|50165|53060 op0 SkillTriggerRatio +100%|
|84|50170|53010|50170|53010 op1 AttackPowerToBoss +100|
|86|50175|—|—|직접 SkillPower +150|
|88|50180|53010|50180|53010 op1 GiveDamagePower1 +14%|
|90|50185|53020|50185|53020 op0 SkillCoolTimeMs -30%|
|92|50190|53010|50190|53010 op1 GiveDamagePower1 +15%|
|94|50195|53030|50195|53032 op1 AttackPowerExcludeBoss +1000|
|96|50200|53010|50200|53010 op1 타수 +1|
|98|50205|53050|50205|53050 op1 ModDamagePipelineStat Values[3] 설정 $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 50|
|102|50210|54010|50210|54010 op1 GiveDamagePower1 +10%|
|104|50215|53020|50215|투사체 53020 TickTimeMs[0] -50%, 투사체 53020 TickTimeMs[1] -50%|
|106|50220|54010|50220|54010 op1 GiveDamagePower1 +11%|
|108|50225|54020|50225|투사체 54020 MaxFireCount 1 변화, 54020 op0 SkillCoolTimeMs -1000|
|111|50230|54010|50230|54010 op1 AttackPowerToBoss +100|
|113|50235|54030|50235|54031 op1 활성화 GetDamageR 9500,Dot,1|
|116|50240|54010|50240|54010 op1 GiveDamagePower1 +12%|
|118|50245|54040|50245|54040 op6 활성화 CreateProjectile 53020, 투사체 53020 MaxProjectileCount 1 변화, 투사체 54020 MaxProjectileCount 1 변화, 투사체 54021 MaxProjectileCount 1 변화|
|120|50250|54010|50250|54010 op1 GiveDamagePower1 +13%|
|122|50255|54020|50255|54021 op1 GiveDamagePower1 +100%|
|124|50260|54010|50260|54010 op1 AttackPowerToBoss +100|
|126|50265|54040|50285|54043 op1 활성화 GetDotR 1500, 54043 op2 활성화 GetDotR 1500|
|128|50270|54010|50270|54010 op1 GiveDamagePower1 +14%|
|130|50275|54060|50295|피해 계산 보정 54061 1 GiveDamagePower1 $CreatureStateCountByFiredCreature(TargetCreature;ArchMageBurn) * 200|
|132|50280|54010|50280|54010 op1 GiveDamagePower1 +15%|
|134|50285|54030|50275|54030 op1 GiveDamagePower1 +50%, 54031 op1 GiveDamagePower1 +50%|
|136|50290|54010|50290|54010 op1 타수 +1|
|138|50295|54060|50265|투사체 54060 DurationTimeMs 10000 변화, 투사체 54060 MaxTargetCount 3 변화|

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
- 동일 독·화상 재부여 때 기존 틱 보존과 사망 처리 순서


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

53050·54090은 자신이 건 ArchMagePoison 수를 쓴다. 50205는 중첩당 30을 50으로 교체한다. 50295는 54061 op1에 자기 ArchMageBurn 수 × 200을 GiveDamagePower1로 추가한다. 54020은 영역 내 적 사망 시 기존 투사체에 100ms 뒤 1회 요청한다.

속성이 일치하는 단일 타격에 5중첩을 가정하면 GiveDamagePower2와 3의 곱은 1.15 × 1.20 = **1.38**이다. 교체 마스터리 후에는 1.25 × 1.20 = **1.50**이다. 속성이 일치하지 않으면 채널 3 기여분은 0이다. 별도의 Weakness·최종뎀·채널 1은 이 예시에서 제외했다.

|작업|처리|RVA|
|---|---|---|
|SetSkill|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|
|ModSkillProjectileR|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ModDamagePipelineStat|스킬·작업 필터로 피해 계산 시 Values[3]을 지정 스탯의 가산 채널에 등록한다. 0/0은 전체다.|0x71AC950, 0x71AC6D0, 0x71ACA4F, 0x71ACA5F, 0x74A4E40, 0x74AB2CE, 0x74AB3CE, 0x74AB54D|
|ModCoolTimeR|진행 중 쿨에 trunc(InitialDurationMs × raw/1000)을 더한다. 남은 시간에 비례하지 않는다.|0x71ABD40, 0x71ABF2C, 0x7303430, 0x72F2DF0, 0x72F75CC, 0x72F75F2|
|FireProjectile|기존 투사체를 찾아 발사 횟수만큼 즉시 판정을 요청한다. 네 번째 값이 양수면 그만큼 ms 뒤 예약한다. 세 번째 값이 참이면 다음 정기 틱 시각을 재설정한다.|0x71A8670, 0x71A87DA, 0x71A883C, 0x71A8873, 0x7A5AF10, 0x7A5AFDB, 0x7A5AFFB, 0x7A5B020|
|ModAttrDamagePipelineStat|피해 스킬의 AttrFlag가 일치할 때 Values[2]를 해당 채널에 가산한다. 단일 속성에서 다른 속성 행을 중복 적용하지 않는다.|0x71AB760, 0x71AB560, 0x71AB839, 0x71AB849, 0x74A5D29, 0x74A5D6A, 0x74A5DF6|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|50205.1|SetSkill|53050.1 Value[3] ← $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 50|99999999 / 0 / —|OnStart, M50205, IsSticky|
|50215.1|ModSkillProjectileR|53020 TickTimeMs[0] 800 → 400|99999999 / 0 / —|OnStart, M50215, IsSticky|
|50215.2|ModSkillProjectileR|53020 TickTimeMs[1] 800 → 400|99999999 / 0 / —|OnStart, M50215, IsSticky|
|50225.1|ModSkillProjectile|54020 MaxFireCount 2 → 3|99999999 / 0 / —|OnStart, M50225, IsSticky|
|50245.2|ModSkillProjectile|53020 MaxProjectileCount 1 → 2|99999999 / 0 / —|OnStart, M50245, IsSticky|
|50245.3|ModSkillProjectile|54020 MaxProjectileCount 1 → 2|99999999 / 0 / —|OnStart, M50245, IsSticky|
|50245.4|ModSkillProjectile|54021 MaxProjectileCount 1 → 2|99999999 / 0 / —|OnStart, M50245, IsSticky|
|50265.1|ModSkillProjectile|54060 DurationTimeMs 30000 → 40000|99999999 / 0 / —|OnStart, M50295, IsSticky|
|50265.2|ModSkillProjectile|54060 MaxTargetCount 3 → 6|99999999 / 0 / —|OnStart, M50295, IsSticky|
|50295.1|ModDamagePipelineStat|54061.1 → GiveDamagePower1 가산 $CreatureStateCountByFiredCreature(TargetCreature;ArchMageBurn) * 200|99999999 / 0 / —|OnStart, M50275, IsSticky|
|53050.1|ModDamagePipelineStat|0.0 → GiveDamagePower2 가산 $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 30|99999999 / 0 / —|OnStart, IsSticky|
|51040.2|ModCoolTimeR|51040 쿨 -500 raw (초기 쿨 기준)|— / 0 / —|cast, $CheckDungeonType(Campaign) > 0 && $CheckIsTrial() == 0|
|54020.1|FireProjectile|54020 → [54021], 1회, 예약 +100ms, 정기 틱 재설정, 간격 ['99999999', '99999999']|— / 0 / —|OnEnemyDie, $ExistCreatureInProjectileArea(TargetCreature;53020;UsedCreature)|
|54090.1|ModAttrDamagePipelineStat|Fire → GiveDamagePower3 가산 $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 40|99999999 / 0 / —|OnStart, IsSticky|
|54090.2|ModAttrDamagePipelineStat|Poison → GiveDamagePower3 가산 $CreatureStateCountByFiredCreature(TargetCreature;ArchMagePoison) * 40|99999999 / 0 / —|OnStart, IsSticky|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9000.1|10070|15000|예|
|51030.1|MagicGuard|15000|예|
|52020.1|ArchMagePoison|20000|아니오|
|52040.1|Meditation|15000|예|
|53030.1|PoisonRegion|15000|아니오|
|53032.2|PoisonRegion_Attack|2000|아니오|
|53033.1|ArchMagePoison|20000|아니오|
|53041.1|ImmuneDebuff|2000|예|
|53060.1|ElementalReset|7000|아니오|
|54041.1|ArchMageBurn|10000|아니오|
|54041.2|ArchMageBurn|20000|아니오|
|54043.1|ArchMageBurn|10000|아니오|
|54043.2|ArchMageBurn|20000|아니오|
|54050.1|Infinity|15000|예|
|54080.1|ArcaneAim|10000|예|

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
|52060|52061.1 GetDamageR|피해 처리 시 원 시전자 조회|
|53020|53021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|53030|53033.1 GetDotR|피해 처리 시 원 시전자 조회|
|54020|54021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|54021|54021.1 GetDamageR|피해 처리 시 원 시전자 조회|
|54040|54041.1 GetDotR, 54041.2 GetDotR|피해 처리 시 원 시전자 조회|
|54041|54042.1 GetDamageR|피해 처리 시 원 시전자 조회|
|54060|54061.1 GetDamageR|피해 처리 시 원 시전자 조회|
