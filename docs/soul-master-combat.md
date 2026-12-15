# 소울마스터 공유판 전투 자료

Windows 1.19.0 · 테이블 133 · 2026-12-14 · 챕터 보스 1인 대상과 허수아비
[전투 JSON](../src/data/soul-master-combat.json) · [MP JSON](../src/data/soul-master-mp.json) · [공통 전투 근거](viper-combat.md) · [MP 근거](viper-mp.md)

## 입력과 시간

- HeroTable CreatureIndex 16. 주스탯 STR, 부스탯 DEX. StatConversion 가중치는 1000과 250이다. 공격력의 스탯 기여분은 **STR + DEX/4**. 계산기 역산 모델은 (고정 공격력 + 스탯 기여분) × (1 + 공격력%) × 스킬 배율이다. 표시 공격력에 이 기여분을 또 더하지 않는다.
- 일반 공격 10000, 차수별 대체 공격 161010, 162010, 163010, 164010. 한 번에 선택한 대체 공격만 계산한다. MP 부족으로 등록 후보를 쓸 수 없으면 해당 업데이트를 건너뛴다. 10000으로 자동 대체하지 않는다.
- 60초는 공유판 비교 구간이다. 허수아비의 보스 여부는 입력으로 분리한다. 챕터 보스의 공용 3은 ImmuneCcBossNoIcon을 부여한다. StateTable에서 CC는 차단하고 일반 디버프는 허용한다. 면역 전용 분기와 부모 작업의 성공 조건은 별도로 검사한다.
- SkillTable의 DurationTimeMs는 시전 길이, TickTimeMs는 작업 예약이다. Hero.SoulMaster.json의 actions는 30fps 연출 참고용이다. 이번 직업 액티브에는 IgnoreSkillSpeed가 없다. GetSkillSpeed 0x72FD100, UpdateUsingSkill 0x7302120 기준 행동 시계 배율은 (1000 + 실효 공속 raw)/1000이다. 공속 추가는 s + (1500 − s) × 추가 raw/1500이다. 쿨과 버프 수명까지 이 속도로 나누지 않는다. 9001은 공속 150을 15초간 부여한다.
- tickOperations의 operationNos가 지정되면 그 작업만 실행한다. null은 명시 필터 없음이다. Disabled는 해금 전 건너뛰고 ParentOperationNo는 부모가 잡은 대상, WatchOperationNo는 상태 의존 관계로 처리한다. DelayMs, QueueDelayMs, DistanceDelayMs를 구분한다. SyncQueueDelayBySkillSpeed는 큐 지연의 속도 동기화다.
- SkillProjectileTable의 시간은 생성 기준이다. ProjectileInfo.UpdateProjectileTicked의 0x7A61F90 및 0x7A62F24~0x7A62F6E에서 후속 작업을 스킬 큐로 넘긴다. 독립 공격력이나 공속을 가진 별도 캐릭터로 산정할 근거가 없다. 일반 피해는 피해 처리 시 원 시전자의 최종뎀을 조회한다.

## 단일 대상 구현 메모

아래 수치는 기본 Lv1이다. 비율 raw 1000은 100%다. Attack 비율은 공격력, AttackPower는 데미지, AttackPowerToBoss는 보스 데미지다.


- 162020은 163030을 163031로 교체한다. 쿨 그룹은 163030이다. 162021은 솔루나 상태에서 기본 공격 효과 스킬 사용 시 162022를 연결하고 해금에 따라 162023·162024 작업을 검사한다. 163020은 15초간 300ms 간격으로 163021을 예약하며 대상 표식과 #CosmicShower 식을 사용한다.
- 164040은 16000 × 3타 후 기절 면역 대상에 5200ms 상태를 남긴다. 자기 표식이 있으면 5000ms 지연 후 13000 × 3타다. CC 면역 보스에서 이 분기를 누락하지 않는다. 160295는 Weakness 150을 10초 부여하는 op5를 연다. 163040의 Weakness 100은 15초다.

### 작업을 읽는 방법

- damage[].castTicksMs는 해당 공격이 예약되는 시전 틱만 담는다. 빈 배열은 OnAttack, 투사체 등 별도 발동 경로를 확인한다. GetDamageR의 Dot 플래그는 자체 반복이 없다. GetDotR은 dotDamage 배열에서 지속과 반복 간격을 읽는다.
- operationLinks에서 호출·교체·활성화 작업을 찾고 raw.Operations의 조건을 적용한다. enabledBySkillIds는 작업을 여는 출처다. 초기 Disabled 상태와 이후 비활성화도 확인한다. 마스터리 op0은 스킬 단위다.
- 대상의 Weakness는 적용 후 피해에 (1 + 합산 raw/1000)을 곱한다. 서로 다른 최종뎀 효과는 독립 곱이다. MaxHitCount는 적 수 상한이다. 식으로 저장된 계수와 확률은 문자열로 유지했다. # 함수의 인수를 평가 결과로 쓰지 않는다.
- 아래 작업표에서 별도 표기가 없는 시간 단위는 ms다. 원본 조건은 그대로 보존했다. 보조 스킬의 ‘연계 + 번호’는 탐색용 이름이다.

### 투사체와 설치기

|투사체|생성 스킬|실행 스킬|자식 투사체|수명|간격 원문|발사 상한|대상 상한|
|---|---|---|---|---|---|---|---|
|162030|162030|162031|—|3000|—|1|—|
|163020|163020|163021|—|15000|300, 300|—|1|

생성 스킬이 비어 있으면 자식 연결 또는 생성 ID 교체를 확인한다. projectiles와 skills는 별도 ID 공간이다. projectileTiming은 고정 간격의 명목 예약이다. 0 간격, 접촉, 동적 주기는 실제 발사 수를 확정하지 않았다.

### 발동 조건과 상태 전이

|ID|이벤트|확률 raw|타이머|조건|
|---|---|---|---|---|
|162021|OnActiveSkill|1000|—|$Trigger.IsBaseAttack == 1 && $CreatureStateCount(UsedCreature;SM_SolunaTime) > 0|
|163050|OnTimer|1000|4000, 4000|—|
|163070|OnStart|1000|—|$CreatureHasPassiveSkill(UsedCreature;164050) == 0|
|164030|—|1000|—|$CreatureStateCount(FiredCreature;SM_SolunaTime) > 0|

### 피해·버프·연계 작업

F열은 Values 안의 position부터 적용하며 번호는 0부터 센다. 작업 번호는 1부터 시작한다. 지연은 Delay / Queue / Distance 순이다. 조건 칸의 P와 W는 각각 부모와 감시 작업 번호다.

|ID.op|작업|값 원문|position·F열|상태 / 최대 중첩|지속 / 틱|지연|대상 / 상한|조건·플래그|
|---|---|---|---|---|---|---|---|---|
|9001.1|ModStat|AttackSpeed, 150|—|ElementalHarmony / 1|15000 / —|— / — / —|Myself / 1|—|
|9001.2|ModStatR|RunSpeedMms, 100|—|ElementalHarmony_2 / 1|— / —|— / — / —|Myself / 1|W1|
|10000.1|GetDamageR|500|—|— / —|— / —|— / — / —|Myself / 1|—|
|161010.1|GetDamageR|260, None, 2|0, 21|— / —|— / —|— / — / —|Myself / 3|—|
|161020.1|ModStatR|Attack, 150|1, 21|SM_ElementSoul / 1|12000 / —|— / 300 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|161020.2|UsePassiveSkill|163061|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|161020.3|UsePassiveSkill|164061|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|161030.1|EnableDoubleJump|—|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|161040.1|ModStatR|MaxHp, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|161040.2|ModStatR|Defence, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|162010.1|GetDamageR|400, None, 3|0, 21|— / —|— / —|— / — / —|Myself / 5|—|
|162020.1|ModStatR|Attack, 30|1, 21|SM_SolunaTime / 1|15000 / —|— / 300 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|162020.2|ChangeSkill|163030, 163031|—|— / —|— / —|— / — / —|Parent / 1|P1, W1|
|162020.3|UsePassiveSkill|164051|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|162020.4|UsePassiveSkill|163072|—|— / —|— / —|— / — / —|Parent / 1|P1, W1, Disabled|
|162021.2|UseSkill|162022|—|— / —|— / —|— / 200 / —|Myself / 1|SyncQueueDelayBySkillSpeed|
|162021.4|UseSkill|162023|—|— / —|— / —|— / 200 / —|Myself / 1|Disabled, SyncQueueDelayBySkillSpeed|
|162021.6|UseSkill|162024|—|— / —|— / —|— / 200 / —|Myself / 1|Disabled, SyncQueueDelayBySkillSpeed|
|162022.1|GetDamageR|200, Dot, 2|0, 21|— / —|— / —|— / — / 120|Myself / 5|—|
|162023.1|GetDamageR|700, Dot, 2|0, 21|— / —|— / —|— / — / 100|Myself / 7|—|
|162024.1|GetDamageR|700, Dot, 2|0, 21|— / —|— / —|— / — / 80|Myself / 8|—|
|162030.1|CreateProjectile|162030|—|— / —|— / —|— / — / —|Myself / 1|—|
|162031.1|GetDamageR|1000, None, 2|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|162031.2|GetDamageR|1300, None, 3|0, 12|— / —|— / —|— / — / —|ProjectilePosition / 6|—|
|162040.1|ModStat|AttackSpeed, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|162050.1|ModStat|BaseAttackPower, 100|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|162060.1|ModStat|MinDamageRatio, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|162070.1|ModSkill|161020, 1, Value, 50, 1|3, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|162080.1|ModStatR|Attack, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163010.1|GetDamageR|800, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|163020.1|CreateProjectile|163020|—|— / —|— / —|— / — / —|Myself / 1|—|
|163020.2|ClearState|SM_CosmicShower_Damaged, 1|—|— / —|— / —|— / — / —|Myself / 1|—|
|163021.1|GetDamageR|#CosmicShower(2800;200), Dot, 1|0, 12|— / —|— / —|— / — / —|Enemy / 1|—|
|163021.2|State|—|—|SM_CosmicShower_Damaged / 4|5000 / —|— / — / —|Parent / 1|P1|
|163021.3|ClearState|SM_CosmicShower_Damaged, 1|—|— / —|— / —|— / — / —|Myself / 1|ExcludeTarget|
|163030.1|GetDamageR|3000, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 7|—|
|163030.2|DashFromMyself|2900, 0, 300, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|163030.3|Stun|—|—|— / —|1000 / —|— / — / —|Parent / 1|P1|
|163030.4|DashFromMyself|2900, 0, 300|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|163031.1|GetDamageR|4300, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 8|—|
|163031.2|DashFromMyself|2900, 0, 300, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|163031.3|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1|
|163031.4|DashFromMyself|2900, 0, 300|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|163040.1|GetDamageR|7800, None, 1|0, 12|— / —|— / —|— / 300 / —|Enemy / 15|SyncQueueDelayBySkillSpeed|
|163040.2|ModStat|Weakness, 100|1, 21|SM_TrueSight / 1|15000 / —|— / — / —|Parent / 15|P1|
|163050.1|GetHealByMaxHpR|10|0, 22|— / —|— / —|— / — / —|Myself / 1|—|
|163051.1|ModStat|Toughness, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163060.1|ModSkillEnabled|161020, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163061.1|ModStat|CriticalChance, 80|1, 22|SM_ElementSoul_2 / 1|99999999 / —|— / — / —|Myself / 1|—|
|163061.2|ModStat|CriticalPower, 180|1, 22|SM_ElementSoul_2C / 1|99999999 / —|— / — / —|Parent / 1|P1|
|163070.1|ModSkillEnabled|162021, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163070.2|ModSkillEnabled|162021, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163070.3|ModSkillDisabled|162021, 1|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163070.4|ModSkillDisabled|162021, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163071.1|ModSkillEnabled|162020, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|163072.1|ModStat|BaseAttackPower, 100|1, 22|SM_SolunaTime_BAP / 1|99999999 / —|— / — / —|Myself / 1|—|
|163080.1|ModStat|FinalDamage, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164010.1|GetDamageR|2900, None, 5|0, 21|— / —|— / —|— / — / —|Myself / 6|—|
|164020.1|ModStatR|Attack, 120|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164020.2|ModStat|CriticalPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164030.1|GetDamageR|22000, None, 2|0, 12|— / —|— / —|— / — / —|Myself / 7|—|
|164030.2|DashFromMyself|1500, 0, 300, SamePlatform|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsGround(FiredCreature) == 1|
|164030.3|DashFromMyself|1500, 0, 300|—|— / —|— / —|— / — / —|Myself / 1|$CreatureIsAir(FiredCreature) == 1|
|164040.1|GetDamageR|16000, None, 3|0, 12|— / —|— / —|— / — / —|Myself / 14|—|
|164040.2|Stun|—|—|— / —|1500 / —|— / — / —|Parent / 1|P1|
|164040.3|State|—|—|SM_SoulPenetration / 1|5200 / —|— / — / —|Parent / 1|P1, $CreatureIsStateImmune(TargetCreature;Stun) == 1|
|164040.4|GetDamageR|13000, None, 3|0, 12|— / —|— / —|5000 / — / —|Parent / 1|P1, $CreatureStateCountByFiredCreature(TargetCreature;SM_SoulPenetration) > 0|
|164040.5|ModStat|Weakness, 150|—|SM_SoulPenetration_Weakness / 1|10000 / —|— / — / —|Parent / 1|P4, Disabled|
|164050.1|ModSkillEnabled|162021, 5|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.2|ModSkillEnabled|162021, 6|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.3|ModSkillDisabled|162021, 1|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.4|ModSkillDisabled|162021, 2|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.5|ModSkillDisabled|162021, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.6|ModSkillDisabled|162021, 4|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.7|ModSkillStat|162024, 1, FinalDamage, 1900|3, 21|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164050.8|ModSkill|162020, 1, Value, 120, 1|3, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164051.1|ModStat|FinalDamage, 80|—|SM_SolunaTime_FD / 1|99999999 / —|— / — / —|Myself / 1|—|
|164060.1|ModSkillEnabled|161020, 3|—|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164061.1|ModStat|FinalDamage, 200|1, 22|SM_ElementSoul_3 / 1|99999999 / —|— / — / —|Myself / 1|—|
|164070.1|GetDamageR|15000, None, 4|0, 12|— / —|— / —|— / — / —|Myself / 12|—|
|164080.1|ModStat|BaseAttackPower, 80|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164080.2|ModStat|FinalDamage, 50|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164090.1|ModStat|SkillPower, 150|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164090.2|ModStat|MaxDamageRatio, 300|1, 22|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164100.1|ModSkillStat|162031, 0, FinalDamage, 800|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164100.2|ModSkillStat|163021, 0, FinalDamage, 250|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164100.3|ModSkillStat|163030, 0, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|
|164100.4|ModSkillStat|163031, 0, FinalDamage, 300|3, 23|— / —|99999999 / —|— / — / —|Myself / 1|IsSticky|

## 스킬과 레벨

HeroSkillTable 31개에 일반 기본 공격과 후속 작업을 함께 적었다. 시간은 ms, 피해는 작업별 Lv1 raw × 타수다. 시전 틱마다 무조건 전부 반복하지 않는다. 대상 수가 생략된 경우 raw.SkillTargetType, TargetCount와 부모 작업의 범위를 따른다. 명시 초기 쿨은 없다. 쿨 그룹은 rules.sharedSkillCooldown에서 확인한다.

|ID|스킬|해금|발동|MP|쿨|행동|틱|피해|
|---|---|---|---|---|---|---|---|---|
|9001|엘리멘탈 하모니|—|시전|80|60000|1|0|—|
|10000|일반 기본 공격|—|시전|0|—|1000|600|500×1|
|161010|솔라 슬래시|—|시전|15|—|1000|200|260×2 F21|
|161020|엘리멘트 : 소울|15|시전|10|28000|800|500|—|
|161030|소울 리프|미션 518|OnStart|0|—|—|—|—|
|161040|소울 가디언|10|OnStart|0|—|—|—|—|
|162010|셀레스티얼 비전|30|시전|25|—|1000|200|400×3 F21|
|162020|솔루나 타임|45|시전|50|30000|800|400|—|
|162021|솔루나 타임 연계 162021|—|OnActiveSkill|0|—|—|—|—|
|162022|솔루나 타임 연계 162022|—|연계|0|—|—|—|200×2 F21|
|162023|솔루나 마스터리 연계 162023|—|연계|0|—|—|—|700×2 F21|
|162024|솔루나 마스터리 연계 162024|—|연계|0|—|—|—|700×2 F21|
|162030|코스믹 매터|35|시전|45|14000|600|500|—|
|162031|코스믹 매터 연계 162031|—|연계|0|—|—|—|1000×2 F12, 1300×3 F12|
|162040|님블 핑거|33|OnStart|0|—|—|—|—|
|162050|피지컬 트레이닝|38|OnStart|0|—|—|—|—|
|162060|소드 마스터리|43|OnStart|0|—|—|—|—|
|162070|소울 블레싱|40|OnStart|0|—|—|—|—|
|162080|이너 트러스트|50|OnStart|0|—|—|—|—|
|163010|셀레스티얼 비전 II|60|시전|50|—|1000|200|800×5 F21|
|163020|코스믹 샤워|69|시전|70|22000|700|300|—|
|163021|코스믹 샤워 연계 163021|—|연계|0|—|—|—|#CosmicShower(2800;200)×1 F12|
|163030|라우드 러쉬|63|시전|55|26000|600|100|3000×2 F12|
|163031|라우드 러쉬 연계 163031|—|시전|55|26000|600|100|4300×2 F12|
|163040|트루 사이트|66|시전|50|27000|600|500|7800×1 F12|
|163050|윌 오브 스틸|60|OnTimer|0|—|—|—|—|
|163051|윌 오브 스틸 연계 163051|—|OnStart|0|—|—|—|—|
|163060|소울 블레싱 II|74|OnStart|0|—|—|—|—|
|163061|소울 블레싱 II 연계 163061|—|연계|0|—|—|—|—|
|163070|솔루나 마스터리|72|OnStart|0|—|—|—|—|
|163071|솔루나 마스터리 연계 163071|—|OnStart|0|—|—|—|—|
|163072|솔루나 마스터리 연계 163072|—|OnStart|0|—|—|—|—|
|163080|이너 샤우트|75|OnStart|0|—|—|—|—|
|164010|셀레스티얼 비전 III|100|시전|130|—|1000|200|2900×5 F21|
|164020|소울 플레지|107|OnStart|0|—|—|—|—|
|164030|솔루나 슬래시|103|시전|120|11000|600|200|22000×2 F12|
|164040|소울 페네트레이션|105|시전|150|24000|1200|1100|16000×3 F12, 13000×3 F12|
|164050|마스터 오브 더 소드|110|OnStart|0|—|—|—|—|
|164051|마스터 오브 더 소드 연계 164051|—|OnStart|0|—|—|—|—|
|164060|소울 블레싱 III|125|OnStart|0|—|—|—|—|
|164061|소울 블레싱 III 연계 164061|—|OnStart|0|—|—|—|—|
|164070|코스믹 버스트|115|시전|150|19000|900|400|15000×4 F12|
|164080|언포시어블|117|OnStart|0|—|—|—|—|
|164090|소드 엑스퍼트|120|OnStart|0|—|—|—|—|
|164100|시그너스 나이츠|100|OnStart|0|—|—|—|—|

### 강화와 MP

HeroSkillEnhanceTable의 차수별 투자 상한은 60/90/120/120이다. 4차 120행은 Attack 15260, MaxHp 76300이다. 각 레벨 행은 skillEnhanceByJob에 있다. 현재 차수는 max(1, 저장 강화 레벨), 이전 차수는 해당 상한이다. 해금은 별도로 검사한다. referenceFullySpentFormula는 미확인 가정이다.

- FollowLevelIndex를 먼저 따라간 뒤 해당 차수 추가 레벨과 모든 스킬 레벨을 더한다. DisableSkillLevel이면 레벨 보정을 생략한다. +n은 고정 쿨·타수·해금 레벨을 바꾸지 않는다. 실효 레벨을 120으로 자르지 않는 모델을 쓰되 런타임 최종 상한은 미확인이다.
- ValueLevelFactors [위치, 열]은 Values의 0부터 시작하는 위치에만 적용한다. levelFactorCurves의 열과 레벨은 원표 번호 그대로다. F12·21은 공격 등을, F22는 주로 패시브를, F23은 시그너스 나이츠의 지정 값을 보정한다. 예를 들어 164010 계열 기본 타격의 실효 120은 2900 × 1480/1000 = 4292, 모든 스킬 +1이면 F21이 1484가 된다.
- MP는 기본값 + trunc(기본값 × (F20 − 1000)/1000) 이후 스킬별·전역 소모 보정을 적용한다. 164010의 보정 전 MP는 Lv1 130, Lv120 330이다. 9001은 레벨에 관계없이 80이다. MP JSON의 cost.formula에 절사 순서를 기록했다. recovery.effects는 직업 자체 회복만 담는다.

## 표시 능력치와 전투력

[표시창 분석](stat-window-vs-power.md)의 공통 경로를 적용한 역산 후보이다. 예상 패널은 0x7313284에서 시작 스킬 실행 후 0x73132A3에서 1000ms 한 번만 갱신한다. 일반 전투력 입력은 별도로 조립한다. 직접 StatData는 유지하고, 실제 배운 시작 스킬 중 화면에 반영된 분만 제거한다. 초기 타이머는 별도 전환값으로 둔다. 실전 정보창은 statWindow의 전투 조건부 행도 현재 활성 여부를 확인한다.

공속은 효과 a에 대해 (표시 raw − a)/(1 − a/1500), 최종뎀은 표시 배율을 각 효과 배율로 나눈다. ModStatR Attack은 공격력의 비율 채널이라 고정 공격력에서 숫자를 빼지 않는다. 주스탯 변동은 공격력과 스탯 비례분에 함께 반영한다. SkillOperationData.ApplySkillLevelFactor 0x8006483, 0x7F097F0 기준 아래 표의 Lv120은 실효 레벨 예시로 양수 절사 후 고정 증가분 적용 전이다. 동적 식은 원문을 유지했다.

|구분|스킬 / 마스터리|작업|스탯|기본 raw 또는 식|열|Lv120|
|---|---|---|---|---|---|---|
|직접 스탯 유지|— / 160015|StatData|MainStat|30|—|30|
|직접 스탯 유지|— / 160025|StatData|CriticalChance|50|—|50|
|직접 스탯 유지|— / 160055|StatData|BaseAttackPower|150|—|150|
|직접 스탯 유지|— / 160065|StatData|HitChance|5|—|5|
|직접 스탯 유지|— / 160115|StatData|MaxDamageRatio|100|—|100|
|직접 스탯 유지|— / 160125|StatData|BaseAttackMaxHitCount|1|—|1|
|직접 스탯 유지|— / 160175|StatData|SkillPower|150|—|150|
|시작 상시|160045 / 160045|ModStatR|Attack|50|—|50|
|시작 상시|161040 / —|ModStatR|MaxHp|100|22|136|
|시작 상시|161040 / —|ModStatR|Defence|150|22|204|
|시작 상시|162040 / —|ModStat|AttackSpeed|50|22|68|
|시작 상시|162050 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|162060 / —|ModStat|MinDamageRatio|150|22|204|
|시작 상시|162080 / —|ModStatR|Attack|80|22|108|
|시작 상시|163051 / —|ModStat|Toughness|50|22|68|
|시작 상시|163072 / —|ModStat|BaseAttackPower|100|22|136|
|시작 상시|163080 / —|ModStat|FinalDamage|150|22|204|
|시작 상시|164020 / —|ModStatR|Attack|120|22|163|
|시작 상시|164020 / —|ModStat|CriticalPower|150|22|204|
|시작 상시|164051 / —|ModStat|FinalDamage|80|—|80|
|시작 상시|164061 / —|ModStat|FinalDamage|200|22|272|
|시작 상시|164080 / —|ModStat|BaseAttackPower|80|22|108|
|시작 상시|164080 / —|ModStat|FinalDamage|50|22|68|
|시작 상시|164090 / —|ModStat|SkillPower|150|22|204|
|시작 상시|164090 / —|ModStat|MaxDamageRatio|300|22|408|

## 마스터리 58개

HeroSkillMasteryTable의 요구 레벨은 연구 가능 조건이다. 선행 노드, 연구 시간과 비용은 각각 requireMasteryId, researchSeconds, costs에 담았다. effectSkillId로 SkillTable을 연결한다. op0은 스킬 단위, 나머지는 원본 Operations 번호다. % 표시가 없는 변경량은 raw다. GiveDamagePower1은 해당 공격의 피해 채널이다.

|레벨|노드|부모|효과 ID|변경|
|---|---|---|---|---|
|12|160010|161010|160010|161010 op1 GiveDamagePower1 +15%|
|14|160015|—|—|직접 MainStat +30|
|15|160020|161010|160020|161010 op1 대상 수 +1|
|17|160025|—|—|직접 CriticalChance +50|
|19|160030|161010|160030|161010 op1 GiveDamagePower1 +20%|
|21|160035|161020|160035|161020 op1 DurationMs +50%|
|22|160040|161010|160040|161010 op1 대상 수 +1|
|24|160045|161040|160045|ModStatR Attack 50|
|26|160050|161010|160050|161010 op1 GiveDamagePower1 +20%|
|28|160055|—|—|직접 BaseAttackPower +150|
|32|160060|162010|160060|162010 op1 GiveDamagePower1 +15%|
|34|160065|—|—|직접 HitChance +5|
|37|160070|162010|160070|162010 op1 대상 수 +1|
|39|160075|162030|160075|162031 op0 GiveDamagePower1 +50%|
|42|160080|162010|160080|162010 op1 GiveDamagePower1 +20%|
|44|160085|162040|160085|162040 op1 ModStat Values[1] +70|
|47|160090|162010|160090|162010 op1 AttackPowerToBoss +150|
|49|160095|162020|160095|162022 op1 대상 수 +2, 162023 op1 대상 수 +2, 162024 op1 대상 수 +2|
|52|160100|162010|160100|162010 op1 GiveDamagePower1 +20%|
|54|160105|162020|160105|162020 op1 DurationMs +30%|
|56|160110|162010|160110|162010 op1 타수 +1|
|58|160115|—|—|직접 MaxDamageRatio +100|
|62|160120|163010|160120|163010 op1 GiveDamagePower1 +10%|
|64|160125|—|—|직접 BaseAttackMaxHitCount +1|
|66|160130|163010|160130|163010 op1 GiveDamagePower1 +11%|
|68|160135|163030|160135|163030 op1 GiveDamagePower1 +50%, 163031 op1 GiveDamagePower1 +50%|
|71|160140|163010|160140|163010 op1 AttackPowerToBoss +100|
|73|160145|163020|160145|163021 op0 GiveDamagePower1 +50%|
|76|160150|163010|160150|163010 op1 GiveDamagePower1 +12%|
|78|160155|163040|160155|163040 op1 GiveDamagePower1 +100%|
|80|160160|163010|160160|163010 op1 GiveDamagePower1 +13%|
|82|160165|163060|160165|163061 op2 ModStat Values[1] +100|
|84|160170|163010|160170|163010 op1 AttackPowerToBoss +100|
|86|160175|—|—|직접 SkillPower +150|
|88|160180|163010|160180|163010 op1 GiveDamagePower1 +14%|
|90|160185|163030|160185|163030 op0 SkillCoolTimeMs -30%, 163031 op0 SkillCoolTimeMs -30%|
|92|160190|163010|160190|163010 op1 GiveDamagePower1 +15%|
|94|160195|163070|160195|162022 op0 GiveDamagePower1 +40%, 162023 op0 GiveDamagePower1 +40%, 162024 op0 GiveDamagePower1 +40%|
|96|160200|163010|160200|163010 op1 타수 +1|
|98|160205|163040|160205|163040 op0 SkillCoolTimeMs -25%|
|102|160210|164010|160210|164010 op1 GiveDamagePower1 +10%|
|104|160215|163020|160215|투사체 163020 TickTimeMs[0] -100 변화, 투사체 163020 TickTimeMs[1] -100 변화|
|106|160220|164010|160220|164010 op1 GiveDamagePower1 +11%|
|108|160225|164030|160225|164030 op1 GiveDamagePower1 +50%|
|111|160230|164010|160230|164010 op1 AttackPowerToBoss +100|
|113|160235|164040|160235|164040 op0 GiveDamagePower1 +100%|
|116|160240|164010|160240|164010 op1 GiveDamagePower1 +12%|
|118|160245|164050|160245|164050 op7 ModSkillStat Values[3] +80%|
|120|160250|164010|160250|164010 op1 GiveDamagePower1 +13%|
|122|160255|164070|160255|164070 op0 GiveDamagePower1 +50%|
|124|160260|164010|160260|164010 op1 AttackPowerToBoss +100|
|126|160265|164030|160265|164030 op0 SkillCoolTimeMs -30%, 164030 op1 대상 수 +3|
|128|160270|164010|160270|164010 op1 GiveDamagePower1 +14%|
|130|160275|164060|160275|164061 op1 ModStat Values[1] +100|
|132|160280|164010|160280|164010 op1 GiveDamagePower1 +15%|
|134|160285|164050|160285|162020 op3 활성화 UsePassiveSkill 164051|
|136|160290|164010|160290|164010 op1 타수 +1|
|138|160295|164040|160295|164040 op5 활성화 ModStat Weakness,150|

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
- 코스믹 샤워의 동일 대상 감쇠와 5초 지연 판정 시점


## 공유판 시뮬 보완 규칙

[공통 규칙과 함수 RVA](job-sim-rules.md) · JSON의 simRules 기준. 이전 본문에서 미확인으로 둔 발동 단위와 매크로 식은 이 절을 우선한다.

162020 op2는 솔루나 상태 op1을 감시한다. 163070·164050은 162021 작업을 단계별로 끈다. 160215로 163020 주기는 300 → 200ms다. 163021의 표식은 5초이며 op3은 ExcludeTarget이다.

|작업|처리|RVA|
|---|---|---|
|ModSkillProjectile|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|
|ChangeSkill|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|
|ModSkillDisabled|지정 작업을 비활성으로 등록한다. 종료 시 등록을 제거한다. Parent와 Watch 및 상태 수명을 따른다.|0x71AEA30, 0x71AEB90, 0x71AEC3A, 0x71AEC60, 0x71AECAA|

아래 시간은 ms다. M은 마스터리, P는 부모 작업, W는 수명을 감시하는 작업이다. 99999999는 장기 유지 원값이다. 시전 틱 이후의 작업 지연과 발사 예약 지연을 구분한다.

|출처.op|작업|변경·연결|지속 / 지연 / 큐|발동·조건|
|---|---|---|---|---|
|160215.1|ModSkillProjectile|163020 TickTimeMs[0] 300 → 200|99999999 / 0 / —|OnStart, M160215, IsSticky|
|160215.2|ModSkillProjectile|163020 TickTimeMs[1] 300 → 200|99999999 / 0 / —|OnStart, M160215, IsSticky|
|162020.2|ChangeSkill|163030 → 163031, 감시 상태 종료 시 복귀|— / 0 / —|cast, P1, W1 SM_SolunaTime 15000|
|163070.3|ModSkillDisabled|162021.1 EffectOnly 끔|99999999 / 0 / —|OnStart, IsSticky, $CreatureHasPassiveSkill(UsedCreature;164050) == 0|
|163070.4|ModSkillDisabled|162021.2 UseSkill 끔|99999999 / 0 / —|OnStart, IsSticky, $CreatureHasPassiveSkill(UsedCreature;164050) == 0|
|164050.3|ModSkillDisabled|162021.1 EffectOnly 끔|99999999 / 0 / —|OnStart, IsSticky|
|164050.4|ModSkillDisabled|162021.2 UseSkill 끔|99999999 / 0 / —|OnStart, IsSticky|
|164050.5|ModSkillDisabled|162021.3 EffectOnly 끔|99999999 / 0 / —|OnStart, IsSticky|
|164050.6|ModSkillDisabled|162021.4 UseSkill 끔|99999999 / 0 / —|OnStart, IsSticky|

### 계수 예시

a와 b는 첫째·둘째 인자, S는 공속 raw, M은 시전자별 최대 중첩, c는 계산 시점 대상에 남은 자기 표식 수다. 각 행에서 입력과 결과의 순서는 같다. 실효 레벨을 가정한 절사 전 값이다.

|출처|매크로|식|열|입력|Lv1|Lv120|
|---|---|---|---|---|---|---|
|163021.1|#CosmicShower(2800;200)|a × (M + 1 − c) × b / 1000|12|M=4 c=0, M=4 c=1, M=4 c=2, M=4 c=3, M=4 c=4|2800, 2240, 1680, 1120, 560|4480, 3584, 2688, 1792, 896|

### ExpressionMacroTable 원문

|매크로|MacroCondition|
|---|---|
|CosmicShower|( {0} * ( $CreatureFiredStateMaxCount(SM_CosmicShower_Damaged) +1 - $CreatureStateCountByFiredCreature(TargetCreature;SM_CosmicShower_Damaged) ) * {1} / 1000 )|

### 상태 지속시간

StateTable.Buff 분류다. 별도 지속시간을 가진 유한 상태를 모았다. Watch로만 연결된 작업은 감시 상태를 따른다.

|출처.op|상태|기본 ms|지속 증가 대상|
|---|---|---|---|
|9001.1|ElementalHarmony|15000|예|
|161020.1|SM_ElementSoul|12000|예|
|162020.1|SM_SolunaTime|15000|예|
|163021.2|SM_CosmicShower_Damaged|5000|아니오|
|163040.2|SM_TrueSight|15000|아니오|
|164040.3|SM_SoulPenetration|5200|아니오|
|164040.5|SM_SoulPenetration_Weakness|10000|아니오|

### 보완 후 미확인

- 예상 패널 및 실시간 정보창에서 초기 타이머가 표시되는 정확한 프레임
- 시전자 소멸·웨이브 교체·버프와 피해가 같은 틱일 때의 처리 순서
- 동일 틱 처리 순서와 허수아비의 실제 보스·CC 설정
- 같은 틱 표식 소비와 재부여 순서

unreleased.json의 제외 스킬과 교집합이 없다. 서버 개방 여부를 보증하지 않는다.

## 투사체 판정 시점

[공통 호출 경로와 검증 예시](job-sim-rules.md#생성발사피해-시점별-판정) · simRules.projectileSnapshot

일반 직접 피해는 GetDamageR.OnBegin(0x71A991F), 지속 피해는 GetDotR.OnTick(0x71A9C46)에서 시전자를 따라간다. 시전자에게 유효한 최종뎀은 피해 처리 중 0x74AE103에서 조회해 한 번만 반영한다. 설치·발사 시 최종뎀을 따로 저장하지 않는다. 고정 간격은 공속으로 나누지 않는다. 주기 식은 다음 예약 시 평가한다.

|투사체|직접 연결된 피해 작업|저장·평가 기준|
|---|---|---|
|162030|162031.1 GetDamageR, 162031.2 GetDamageR|피해 처리 시 원 시전자 조회|
|163020|163021.1 GetDamageR|피해 처리 시 원 시전자 조회|
