# 클로드 전달용 전투 타이밍과 현상수배 동료

클라이언트 1.19.0 · 테이블 133 · GameAssembly.dll RVA · 정적 분석. 실전 로그와 서버 판정은 미확인이다. 직업 자료는 챕터 보스·허수아비용이며 현상수배 부분은 처음엔 개인판 전용이었고 2026-12-15 사용자 결정으로 공유판에도 넣었다. 이 문서와 두 JSON은 분석용으로만 쓴다.

- [job-timing.json](job-timing.json)의 jobs[직업].skills[ID]와 projectiles[ID]를 기존 src/data/<job>-combat.json에 ID로 연결한다. 원본을 덮어쓰지 않는다. 원본의 레벨 곡선·마스터리·simRules·상태·발동 조건도 유지한다.
- [inferno-supporter-timing.json](inferno-supporter-timing.json)은 guild-content.json, companion-combat.json, relic-combat.json의 보완 자료다. (2026-12-15부터 공유판에도 사용)
- 시뮬 검토 순서는 scripts/slim-jobs.mjs의 작업 번호·큐 배열 보존 → src/engine/jobSim.ts의 틱 선택과 지연 → 투사체 → 동료 순이다. 이 자료 작성 중 앱 변경은 없었다.

2026-12-15 추가 확인은 [기공·스공 비교와 참조 수명](combat-share-and-lifetime.md)에 정리했다. 동료 수거 검사의 1초를 피해 종료선으로 쓰지 않는다.

## 1. 현상수배 동료

### 소환과 계승

InfernoWolfTable 22001, DungeonTypeTable InfernoWolf, SkillTable 5, SupporterTable, StatTypeTable.IsSupporterStat 기준이다. 120초 동안 메인, 서브 1, 서브 2 순으로 각 한 번이다. 최초 60000 × 100/1000 = 6000ms, 이후에는 직전 소환 성공 시각 + 35000ms다. 메인을 10초에 부르면 다음 준비 시각은 45초·80초다. 111초에 메인으로 돌아가지 않는다. 자동 사용 가능 상태와 슬롯 구성이 전제다.

|슬롯|가장 이른 소환|기본 종료 (포함)|손목시계 첫 예약*|10중첩 예약*|
|---|---:|---:|---:|---:|
|메인|6초|36초|8.9초|35.9초|
|서브 1|41초|71초|43.9초|70.9초|
|서브 2|76초|106초|78.9초|105.9초|

* 정상 소환 시 같은 틱에 타이머를 처음 평가한다. 표는 메인 시간이 멈추지 않고 작업이 정상 실행된 경우의 예약 시각이다.

1. SupporterManager.InitSupporters 0x7BA3F30, SpawnMainSupporter 0x7BA5B20에서 순차 슬롯과 준비 시각을 검사한다. 0x7BA5FD5에서 순차 소환은 기존 동료 일괄 제거를 건너뛴다.
2. 소환할 때마다 AddCreature 0x7BA60DF → SetSupporterCreatureStatContainer 0x7BA6403 → 리더 조회 0x7BA65A7 → 0x7BA6AC1·0x74B9EEA에서 해당 시점의 계승 대상 스탯을 복사한다. 슬롯 증가와 다음 시각 저장은 0x7BA640E~0x7BA6423이다.
3. 각 동료의 레벨·등급에 맞춰 base = trunc(기본계승률raw × 동료레벨곡선 / 1000), 캐릭터가 비교 레벨보다 낮으면 trunc(base × 캐릭터레벨 / 비교레벨), 최대 900raw를 적용한다. 동료 공격력 기준은 당시 플레이어 전투 공격력 × 적용률 / 1000이다. 마지막 소수 처리 미확인. 원본 companion-combat.json의 attackInheritanceFactorCurves를 쓴다.
4. 육각 수정 목걸이·순환의 고리·바이퍼 버프 중 이미 반영된 계승 스탯만 한 번 복사한다. 이후 플레이어 변화로 기존 복사본을 덮어쓰지 않는다. 40초 소환과 목걸이 타이머가 같은 틱이면 플레이어 갱신이 먼저라 직전 중첩을 쓴다. 41초 서브는 40초 처리 후의 값을 읽는다. 0x7797D88 → 0x7797DCC, 0x72FF8FE.

### 뿔피리와 빛나는 손목시계

|각성|뿔피리 최종뎀 raw|시계 플레이어 Attack raw|시계 동료 1중첩 raw|시계 10중첩 raw|
|---:|---:|---:|---:|---:|
|0|100|100|40|400|
|1|120|120|48|480|
|2|140|140|56|560|
|3|160|160|64|640|
|4|180|180|72|720|
|5|200|200|80|800|
|6|220|220|88|880|
|7|240|240|96|960|

1000raw = 100%. 10중첩 열은 동일 상태의 합계다. 플레이어 스탯창에 반영된 손목시계 Attack을 시뮬에서 다시 더하지 않는다.

- 뿔피리 9051900·9051901 (각성마다 ID +10). 순차 소환도 타입 3을 사용한다(0x7BA76B2 → 0x72ED007 → 0x7307CB2~0x7307CF3). 소환 전에 $CreatureIsSupporterSpawned(UsedCreature) == 0을 검사한다. 0x7783E9C~0x7783EA5와 0x7BA3790은 전체 소환 목록 수를 본다. 0명이면 플레이어 최종뎀을 적용한 뒤 복사하고, 이미 동료가 있으면 재발동 없이 기존 효과를 읽는다. 200ms마다 0명일 때 제거한다. IsCampaignBoss 100ms 후 2배 교체는 현상수배에 없다. 동료에게 별도 배율로 중복 적용하지 않는다.
- 손목시계 9052500 → 9052502. 0x7BA5E01~0x7BA5E8D, 0x7BA5FB6에서 동료 버프 입력을 매번 구성한다. 0x77975A3 StartPassiveSkill, 0x72EC7AF UsePassiveSkill에서 등록한다. 각 동료의 Myself에 Artifact_5_25_1을 최대 10중첩한다. 9052501은 플레이어 상시 공격력, 9052504는 표시 작업이다. 겹쳐도 중첩과 타이머는 개체별로 분리한다.
- 첫 기준은 GetMainTimeMs로 읽은 최초 평가 시각 F다. TriggerTimeMs=[3000,3000]이며 즉시 실행을 지시하는 세 번째 값이 없다. 0x7468C79~0x7468CD2 → 0x74690E8~0x7469111 → 0x7469087에서 F + max(3000 − 100, 0)을 예약한다. 100ms 상수는 0x84FF514다. 이후 0x7468A97·0x7468CDF에서 직전 예약에 3000ms씩 더한다. 첫 중첩은 F+2900, 10번째는 F+29900이다. 매번 100ms를 빼지 않는다.
- 지속시간은 기본 30000ms에 리더 SupporterDurationRatio를 반영한다(0x7BA6316~0x7BA634A). +20%라면 36초라서 35초 간격 소환 때 1초 겹친다. 6·41·76초 소환 예시에서 42·77·112초까지 각각 유지한다. 뿔피리는 마지막 동료가 사라진 뒤 다음 정리 검사까지 유지된다.

### 종료 틱의 마지막 공격

0x7BA63C9~0x7BA63DB에서 종료 시각 E를 저장하고 0x7BA5332~0x7BA5336의 jg는 now > E일 때 제거한다. 0x7BA534C·0x7BA535A의 사망·별도 만료는 앞당길 수 있다. E와 같을 때 살아 있는 동료는 공격 가능하다. 예를 들어 36.0초에 판정이 끝난 공격은 허용하며 36.1초에 새 공격은 시작하지 않는다. 종료 시 추가 공격을 생성하는 규칙은 없다.

DestroySpawnedSupporter 0x7BA54C0 → OnDie 0x7BA5570 → Expire 0x7BA5581·0x6EF0DF4. 만료 개체는 UpdateCreatures에서 건너뛴다(0x6EF7BBA·0x6EF7C70). 일반 투사체의 UpdateProjectileTicked는 0x7A621FE~0x7A62210에서 시전자 IsDead를 확인하고 0x6EEAD52에서 만료도 참이다. 만료 뒤 도착해 이 경로로 새 피해를 만드는 것은 차단한다. 보스에 이미 등록된 지연 작업과 도트는 아래 구분을 따른다. 플레이어가 발사 주체인 나이트워커 서번트 복제에는 이 동료 만료 규칙을 적용하지 않는다.

### 후속 검증 · 클로드가 표시한 여섯 가지 가정 (2026-12-15)

|항목|시뮬 반영 판단|확인 범위|
|---|---|---|
|손목시계 첫 평가|현재 정상 소환 기준 유지|소환 콜백 안에서 등록 즉시 평가한다. 첫 평가는 예약만 하며 첫 중첩은 메인 시간 +2900ms다.|
|만료 후 예약·도트|일괄 절단 수정|시전자 대기열은 멈춘다. 대상에게 넘긴 작업은 만료만으로 지우지 않는다. 아래 예외를 적용한다.|
|뿔피리 정리|전투 0ms 기준 수정|정리 패시브의 실제 등록 시각 H+100ms부터 200ms 간격이다.|
|1000mm 고정|연쇄 첫 대상만 수식과 일치|44010.1·73020.2의 거리 지연 기준은 1부터 세는 순번 ×1000이다. 다른 위치·거리와 Q의 거리 계수는 별도다.|
|반사형 300ms 고정|도달·재선택으로 대체|세 행 모두 SpeedMms 12000이다. 실제 좌표 없는 구간 시간은 미확인이다.|
|공속 초과 진행량 생략|100ms 단위 엔진이라면 이월 구현|정상 종료한 같은 스킬에만 이월한다. 연속시간 계산에서 이미 소수 시간을 보존하면 중복 차감하지 않는다.|

#### 등록과 첫 발동을 구별하는 근거

SkillTriggerType의 OnStart는 16, OnTimer는 17이다. AddCreature의 0x77975A3 → StartPassiveSkill이 0x730CB73에서 패시브 시작 상태를 먼저 기록하고 0x730CBD2에서 시작 트리거를 실행한다. 손목시계 9052500.2는 큐·작업 지연 없이 자기 자신에게 9052502를 등록한다. UsePassiveSkill.OnBegin 0x72EC7AF → 0x72EC8EE → RegisterPassiveSkill 0x730C90B. 시작 상태이고 억제되지 않았으면 0x730C92E~0x730C956에서 타입 0x11을 검사하여 0x730C9A3 → 0x730C9DE의 TriggerSkill을 직접 호출한다. 다음 UpdateTimerSkill을 기다리는 경로가 아니다. 0x7468A97은 예약 시각 전 재평가를 차단한다. 각성 0~7의 동일 구조와 지연 부재를 대조했다.

뿔피리 9051900.4도 플레이어에게 9051901을 같은 방식으로 등록한다. [200,200]에서 첫 검사까지 200−100=100ms다. 이후 0x7468CDF에서 다음 예약을 더한 뒤 0x7468D77에서 소환 여부를 평가한다. 겹친 소환은 새로 등록하지 않으므로 기존 H를 유지한다. 실제 제거 틱 R은 E보다 큰 첫 전투 틱이다. 시간 정지나 재소환이 없으면 H+100+200n 중 R 이상인 첫 시각에 정리한다. 플레이어의 동료 제거 갱신이 캐릭터 타이머보다 앞선다.

|검증 입력 (ms)|기존 0 기준 정리|등록 기준 정리|
|---|---:|---:|
|H=6000, E=36000, R=36100|36200|36100|
|H=41000, E=71000, R=71100|71200|71100|
|H=76000, E=106000, R=106100|106200|106100|
|H=6000, 36초 지속 세 동료가 겹쳐 마지막 E=112000|112200|112100|

#### 동료가 사라질 때 작업을 구분하는 기준

1. 시전자 측. 동료가 제거된 이후에는 동료의 SkillController와 그 큐가 더 진행되지 않는다. 새 시전·남은 행동 틱·아직 발사하지 못한 일반 투사체·대상을 고르기 전 QueueDelayMs 대기는 중지한다. OnDie 0x70498C8~0x70498DF에서 자기 컨트롤러의 예약과 적용 작업을 정리한다. 타 개체 정리 경로 ClearAllAppliedOperation은 0x70499E8~0x70499F0에서 OnStart 목록을 조회하고 0x7049C2B에서 스킬과 시전자별로 제거한다. 모든 보스 예약을 일괄 삭제하는 경로가 아니다.
2. 대상 측. FireOperationToTarget 0x72FC117~0x72FC13F는 선택한 대상의 OperationController에 작업을 넘긴다. 이후 DelayMs와 DistanceDelayMs는 그 대상의 예약이다. UpdateReservedOperations 0x704A884~0x704A8B8은 시전자 참조가 없으면 0x704A910으로 보내고, 참조가 있으면 솔로 시간 정지 여부와 경과 시간을 확인한다. 0x704A96C → BeginReservedOperation 0x704BDBC·0x704BE8C와 OperationInfo.Begin 0x704DE1B는 대상의 만료·사망을 검사한다. get_TargetCreature 0x7054224와 같은 필드다. 시전자 만료 플래그만으로 이 대상 예약을 취소하지 않는다.
3. 이미 붙은 도트. GetDotR.OnTick 0x71A9C46과 GetDamageR.OnBegin 0x71A991F는 ProcessDamage를 공유한다. 0x71A99B4~0x71A99CD에서 대상 사망, 0x71A9A04~0x71A9A0C에서 시전자 참조 유무를 본다. 만료 플래그와 참조 소멸은 다르다. 0x6EF0F53에서 만료 개체를 수거 목록에 넣고 0x6EFA069·0x6EFA0C4·0x6EFA14E에서 참조를 추적한다. 참조·조건·상태가 유지되는 동안 후속 판정 후보를 보존한다. 만료 전 버프를 마지막 값으로 고정하는 근거는 없다.
4. 구현. src/engine/companionSim.ts의 later와 damage에서 하나의 end로 모두 자르면 위 2·3번이 빠진다. 스킬 큐를 통과한 시각과 대상 예약이 끝나는 시각을 분리하고, 보스 측 작업은 전투 종료 T 및 상태 종료·교체·조건으로 제한한다. 모든 동료 행동을 T까지 연장하지 않는다. src/engine/sim.ts에서 손목시계 스택의 추가 생성도 동료 만료에서 멈춘다. 만료 뒤 적용되는 실효 버프 수치는 미확인이다.

|회귀 검사 후보|기대되는 처리|
|---|---|
|E=36000, 811480.1의 Q400 대기가 36100에 끝남|이미 제거된 동료의 큐에서 새 대상 예약을 만들지 않는다.|
|E=36000, 805441.1의 D1000이 35500에 보스에 등록됨|만료만으로 제거하지 않는다. 명목 36500에 대상·참조가 유효하면 처리 후보가 된다. 실제 갱신 순서에 따라 한 틱 차이 가능.|
|805220.2·805320.2 또는 809420.2가 만료 전에 보스에 붙음|각각 500·500·1000ms 주기, 지속 10000ms다. 만료만으로 중단하지 않으며 상태 교체·해제는 별도다.|
|816440.4 D5000|시전자별 SupportSoulMaster_SoulPenetration 상태 조건도 확인한다. 작업 보존만으로 피해를 확정할 수 없다.|

동료 SkillTable의 GetDamageR 242행 중 고정 지연·거리 지연·큐 지연이 하나라도 있는 101행과 GetDotR 3행을 inferno-supporter-timing.json의 afterExpiry.operations에 담았다. 부모 작업의 지연은 별도 추적한다.

#### 이동과 공속 이월

- 131040·132030·162030은 각각 최대 발사 3·4·1회이며 SkillProjectileTable에서 FollowOffsetMm=(0,300,0), SpeedMms=12000, TickTimeMs 미지정이다. 0x7A5D852 이동 → 0x7A5D8E5 HasReachedBounceTarget → 0x7A6049B~0x7A604A4에서 추적 지점과의 Z 제외 잔여 거리 <2 확인 → 0x7A60589 TryFireBounceSkill → 0x7A605D8·0x7A606AA 재탐색 분기다. 단순 등속에서 100ms당 1200mm다. 300ms는 3600mm 이동 예시이며 고정 주기가 아니다. 단일 보스 A→A는 제외되며 이동 좌표는 미확인이다. [추가 분석과 함수 근거](combat-share-and-lifetime.md)를 참조한다.
- 0x730236A~0x730239C에서 배속을 적용한다. UsingSkillInfo.UpdateTick 0x746F411·0x746F47A~0x746F49E에서 진행량에서 지속 D를 뺀다. End 0x746F091~0x746F126은 초과량을 [0,D]로 제한한다. 0x73023AD와 0x7306C1B~0x7306C6D에서 정상 종료 시 스킬 ID로 저장하고, 0x730807E·0x73090E0~0x7309103 → 0x730818C·0x746E966에서 다음 진행량으로 읽는다. 예를 들어 D=1000, 유효 공속 665, 100ms 단위면 6틱에 999, 7틱에 1165.5로 165.5가 남는다. 같은 스킬의 다음 시전은 6틱이면 된다. 이 예시는 틱 단위 진행량 설명이며 별도 시전 대기·취소는 제외했다.

## 2. 15개 직업 공통 처리

|직업|스킬 행|행동 시간 또는 틱 보유|복수 틱|투사체|
|---|---:|---:|---:|---:|
|불독 (archmage-fp)|104|16|1|8|
|썬콜 (archmage-il)|98|17|1|5|
|비숍 (bishop)|98|17|2|2|
|보우마스터 (bowmaster)|94|12|3|2|
|캡틴 (captain)|110|16|2|12|
|다크나이트 (dark-knight)|103|16|0|10|
|플레임위자드 (flame-wizard)|114|18|0|6|
|히어로 (hero)|98|14|0|12|
|신궁 (marksman)|98|16|1|3|
|나이트로드 (night-lord)|98|14|0|3|
|나이트워커 (night-walker)|105|13|0|13|
|팔라딘 (paladin)|95|16|0|2|
|섀도어 (shadower)|103|16|0|5|
|소울마스터 (soul-master)|96|16|0|2|
|윈드브레이커 (wind-breaker)|98|13|1|2|


### 행동과 작업 선택

- SkillTable 원본에서 공통·패시브·강화·마스터리 행까지 직업별로 세었다. 1512행 중 230행에 행동 시간 또는 틱이 있고 229행에 명시적 틱이 있다. 32020 비홀더는 행동 시간만 있어 임의의 타격 틱을 만들지 않는다. actions의 LastFrame과 Events는 연출 자료다. 피해 발생 시점은 SkillTable.TickTimeMs, 작업, 후속 스킬로 정한다.
- GetSkillSpeed 0x72FD100, UsingSkillInfo.UpdateTick 0x746F3E0 → 0x746F428. 유효 공속 S(raw, 상한 1500)에서 배속은 (1000+S)/1000이다. 진행량을 매 틱 deltaMs × 배속만큼 누적한다. 공속이 일정할 때 행동 시간과 행동 틱의 연속시간 기준값은 각각 원값 / 배속이다. 정상 종료 후 같은 스킬의 초과 진행 이월을 고려한다. CanMoveWhileUse가 새 기본 공격을 허용하지는 않는다. 15개 직업 원본에서 IgnoreSkillSpeed 지정은 발견되지 않았다. 정기 타이머·투사체·고정 지연까지 일괄 나누지 않는다.
- UpdateFireSkill 0x746EF84~0x746F014는 진행량 이하의 틱을 순회한다. 0x746EFF3에서 해당 틱의 작업 목록을 넘겨 FireSkill → 0x74701C2 → 0x73094EE·0x73095DF로 이어진다. 0x7309999~0x73099BA는 목록이 있으면 해당 작업 번호만 통과시킨다. 목록이 없는 일반 틱은 매 틱 전체를 후보로 삼고 이후 활성·부모·감시·대상·확률 조건을 검사한다. 타수는 GetDamageR.Values[2]로 별도 처리한다.
- JSON의 operations는 원본 배열 번호가 키다. raw에 조건·Flag·Values·범위·연결을 보존했다. candidateTicksMs는 지정한 행동 틱 중 작업을 고려할 시각이다. 키가 없으면 행동 틱 미지정이다. 패시브·연계·투사체 발동 시각을 사용하며 일괄 전투 0초 실행은 금한다. damage의 castTicksMs와 겹쳐 두 번 예약하지 않는다.
- 64010 빅뱅은 8개 틱 중 500ms의 1번 작업만 직접 피해 5타다. 72020·82020 리트리트 샷은 100ms에 이동하고 600·700·800ms에 1·3번 작업을 검토한다. 54030 메테오는 300·400·500ms마다 3타 작업에 Q1000이 따로 붙는다. 74020 폭풍의 시는 20개, 74021은 35개, 124040 래피드 파이어는 7개, 144020 천공의 노래는 13개 틱이다. 144020의 연계 142052도 매 틱 조건을 평가한다.

### 큐와 예약 지연

1. Q = QueueDelayMs. 0x8005140·0x730A372~0x730A3B0에서 배열 0·1번을 읽는다. 대상이 있고 두 번째 값이 있으면 0x730A3D0~0x730A4FA에서 q0 + trunc(MVector3.Distance(mm) × q1 / 1000)을 쓴다. FiredFromProjectile 플래그와 투사체 발사 정보가 있으면 현재 투사체 위치가 출발점이다. 그 외에는 시전자 위치다. 대상이 없으면 기본 q0만 쓴다.
2. Q가 0 이하면 0x72FAA0C~0x72FAA18에서 바로 대상 작업을 보낸다. 양수면 QueuedOperationQueue.UpdateTick 0x72FCE80~0x72FCF8F에서 누적한다. SyncQueueDelayBySkillSpeed만 GetSkillSpeed·MultStat을 통해 매 틱 공속을 반영한다.
3. 대상별 FireOperationToTarget 0x72FC03B·0x72FC13F·0x72FC144 → ReserveOperation 0x704B4F0으로 이어진다. D = DelayMs, L = DistanceDelayMs. 0x8005160·0x8005180·0x704B804~0x704B814에서 L이 0 이하이면 D만 쓴다. 양수면 D + trunc(기준거리mm × L / 1000)이다. 0x80053C0·0x704B83F~0x704B854·0x704B922에서 ChainTargetInfo가 있으면 대상 순번(1부터) × 1000mm다. 44010 체인 라이트닝의 첫 대상은 +100ms다. 일반 사각형은 긴 축에 따른 좌표차, 원형은 DistanceWithoutZ 등의 분기가 있다(0x704B8C5~0x704BA91). 정확한 판정 원점·실제 위치가 없으면 거리값은 미확인이다.
4. 0x704BBEE~0x704BBF9에서 예약 지연이 0 이하면 즉시 시작한다. 양수면 0x704A6AF → 0x704A96C에서 만기 작업을 시작한다. 스킬 큐·예약 갱신 위상 때문에 두 원값의 합이 실측 밀리초와 항상 일치한다고 보장할 수 없다. 일반 갱신 순서는 0x72FF721 타이머 → 0x72FF72C 수동 → 0x72FF737 기본 → 0x72FF741 예약 스킬 → 0x72FF74B 진행 행동 → 0x72FF75C 작업 큐 → 0x6EF1774 작업 컨트롤러 → 크리처 갱신 뒤 투사체 0x7797E13 또는 0x779808A다.

|검증 예시|기준 계산|
|---|---|
|73041.1 애로우 플래터, 거리 2500mm|Q[0,100] → 250ms. 100ms 고정으로 합산하면 150ms 짧다.|
|123042.2 어셈블 크루, 거리 3000mm|Q[400,50] → 550ms 후 투사체 123042 생성 후보. 뒤이어 주기 200ms의 123043이 최대 한 번 발사된다.|
|124055·124057 배틀쉽 봄버|각 피해 작업은 Q500 통과 뒤 D500이다. 작업별 조건을 검사한다.|
|73020.2 플레시 미라주|Q100 → D500 + 연쇄 첫 대상 L100이다. 단일 보스에서 ExcludeTarget으로 빠질 수 있다.|
|64060 바하뮤트|공속 0, 보정 전 시전 700ms에 생성 → 4000ms 간격 → 64061.1 D1500. 첫 명목 피해는 시전 시작 +6200ms다. 생성 시각 기준으로는 +5500ms다.|

### 투사체·도트

- CreateProjectile 0x7060170 → 0x70604D0 → 0x7A58ED0에서 생성한다. FireProjectile 0x71A8757~0x71A8789는 기존 개체에 [ID, 요청 횟수, 다음 예약 재설정, 지연ms]를 적용한다. 예약 0x7A5B020, 즉시 발사 0x7A5AF10. 예를 들어 134020은 100ms 뒤 4회 판정 요청이며 다음 예약을 재설정하지 않는다. 개체가 없으면 새로 만들지 않는다.
- SetSkill의 Value[0] 교체는 활성 중 생성할 ID를 바꾼다. 캡틴 120245는 124051.1의 124052를 124054로, 124052.1의 124053을 124055로 바꾼다. 나이트워커 132030은 131040.1의 131040을 132030으로 바꾼다. JSON projectileOverride와 parentProjectileIds로 필드 교체와 부모 연결을 추적한다. 대체 전후를 둘 다 발사하지 않는다.
- 주기와 보정은 0x7A5CD93~0x7A5CEDC에서 최초 시전자 시간 또는 직전 예약 시각에 간격을 더한다. TickTimeMs 두 값은 구간 양 끝이다. 0x73105A0~0x7310609의 수정식은 trunc(기본 × (1000 + 비율합)/1000) + 고정합이다. 24070의 #FastByAttackSpeed(1000)는 예약마다 평가한다. 중간 공속 변화로 기존 예약을 소급 변경하지 않는다.
- 0x7A5D6AB~0x7A5D6B3은 직전 경과 시간이 수명을 초과한 경우를 검사한다. 0x7A621C9~0x7A6223F에서 예정 시각·시전자 생존·최대 발사를 검사한다. nominalWithinLifeMs는 원본 고정 주기가 수명 이하인 명목 예약만 열거한다. 마지막 경계의 실제 명중, 재설정·강제 발사·실패·마스터리 보정은 별도다. MaxProjectileCount는 동시 개체 제한, MaxFireCount는 발사 제한, MaxTargetCount는 대상 제한이다.
- mode별로 periodic 47개, dynamic 1개, zero 5개, sentinel 7개(99999999), touch 8개, bounce 3개, noTick 16개다. zero의 0을 무한 반복하지 않는다. noTick에는 직접 SkillIndex가 없다. touch는 접촉과 기존 작업 생존을 확인한다(0x7A5D979 → 0x7A61A4C·0x7A61B57). bounce는 추적·도달·재선택 경로다(0x7A5D903 → 0x7A60589 → 0x7A63DD3). 131040·132030·162030에 고정 300ms를 넣는 것은 (미확인 가정)이다. ChildProjectileIndices는 SkillIndex와 분리해 원문에 남겼다.
- 복제 비율 등 생성 정보와 피해 판정 스탯을 구분한다. GetDamageR은 피해 작업 시작, GetDotR은 각 도트 틱의 FiredCreature를 기준으로 최종뎀을 한 번 읽는다. 0x74AE103 및 JSON의 projectileSnapshot.rva 참조. 작업의 TickTimeMs(T)는 행동·투사체 주기와 별개다. 나이트워커 133020의 정상 만료는 생성된 복제를 취소하지 않는다. 0x71A006C 슬롯 확인 → 0x7061652 복제 정보 저장 → 0x72E937B 슬롯 제거 → 0x7A624A7 저장 정보 사용. 제거 전 같은 틱에 실행된 복제도 가능하다.

### 구현 검토와 미확인

- scripts/slim-jobs.mjs에서 d.queueDelayMs.reduce로 합치면 거리 계수가 사라진다. s.tickOperations, 투사체 IsTouchType·Flag·SpeedMms·ChildProjectileIndices도 보존한다. src/engine/jobSim.ts의 PER_TICK, 피해 틱 수 비교, 큐 합산, 투사체 기본 300ms 경로는 위 표로 회귀 검사한다. 기존 스탯창의 상시 패시브·스탯 마스터리를 추가하지 않는다.
- 미확인 항목은 서버 실측 시각·거리와 접촉 지속·충돌 위치·재탐색·동시 대상 순서, 시전자 참조의 최종 해제 틱과 잔존 버프별 실피해, 별도 강제 취소와 웨이브 전환이다. 출시 제외 목록과 대조했으며 불확실한 아이콘 72031·73090은 스킬로 포함하지 않았다. 직업 검증 완료를 의미하지 않는다.

## 3. 직업별 행동과 투사체 원값

단위는 ms, LastFrame은 프레임이다. 대괄호 안 콜론으로 구분한 숫자는 해당 틱의 작업 번호다. 주요 작업 앞 숫자도 작업 번호다. Q는 큐, D는 고정 지연, L은 거리 계수, T는 작업 주기다. —는 명시값이 없다는 뜻이다. 표는 조건 평가 전이며 세부 조건과 생략된 작업은 JSON의 raw에 있다.

### 불독

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|51010 에너지 볼트|1000|30|600|1 GetDamageR L50|
|51030 매직 가드|600|18|0|1 ModStatR D200, 2 ModStatR D200|
|51040 텔레포트|300|9|200|—|
|52010 플레임 오브|1000|30|600|1 GetDamageR|
|52030 포이즌 브레스|1000|30|600|1 GetDamageR|
|52040 메디테이션|600|18|0|1 ModStatR D200|
|53010 익스플로젼|1000|30|500|1 GetDamageR|
|53020 포이즌 미스트|1000|30|600|1 GetDamageR, 2 CreateProjectile 53020|
|53030 포이즌 리젼|1000|30|600|1 UsePassiveSkill 53031, 2 CreateProjectile 53030|
|54010 플레임 스윕|1000|30|500|1 GetDamageR|
|54030 메테오|1300|38|300, 400, 500|1 GetDamageR Q[1000]|
|54040 플레임 헤이즈|1000|38|600|1 CreateProjectile 54040, 2 CreateProjectile 54041, 6 CreateProjectile 53020|
|54050 인피니티|600|18|0|1 ModStat D1500, 2 ModStatOnTick D1500 T1000|
|54060 이프리트|1200|34|600|1 CreateProjectile 54060|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|52060|52060.1 CreateProjectile|periodic|1000, 1000|20000|—|52061|
|53020|50215.1 ModSkillProjectileR, 50215.2 ModSkillProjectileR, 50245.2 ModSkillProjectile, 53020.2 CreateProjectile, 54040.6 CreateProjectile|periodic|800, 800|20000|—|53021|
|53030|53030.2 CreateProjectile|periodic|2000, 2000|15000|—|53033|
|54020|50225.1 ModSkillProjectile, 50245.3 ModSkillProjectile, 54020.1 FireProjectile|sentinel|99999999, 99999999|20000|2|54021|
|54021|50245.4 ModSkillProjectile|periodic|19800, 19800|20000|1|54021|
|54040|54040.1 CreateProjectile|periodic|100, 100|1900|—|54041|
|54041|54040.2 CreateProjectile|periodic|1900, 1900|2000|1|54042|
|54060|50265.1 ModSkillProjectile, 50265.2 ModSkillProjectile, 54060.1 CreateProjectile|periodic|4000, 4000|30000|—|54061|

### 썬콜

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|41010 에너지 볼트|1000|30|600|1 GetDamageR L50|
|41030 매직 가드|600|18|0|1 ModStatR D200, 2 ModStatR D200|
|41040 텔레포트|300|9|200|—|
|42010 콜드 빔|1000|30|600|1 GetDamageR|
|42030 썬더 볼트|1000|30|600|1 GetDamageR|
|42040 메디테이션|600|18|0|1 ModStatR D200|
|43010 아이스 스트라이크|1000|30|500|1 GetDamageR Q[300]|
|43020 글레이셜 월|1000|30|600|1 GetDamageR|
|43030 썬더 스피어|1000|30|800|1 CreateProjectile 43030|
|44010 체인 라이트닝|1000|27|500|1 GetDamageR L100|
|44020 프리징 브레스|1500|45|1000|1 CreateProjectile 44020|
|44030 블리자드|1300|38|300, 400, 500|1 GetDamageR Q[1000]|
|44040 프로즌 오브|1300|38|700|1 CreateProjectile 44040|
|44050 인피니티|600|18|0|1 ModStat D1500, 2 ModStatOnTick D1500 T1000|
|44060 엘퀴네스|1200|34|600|1 CreateProjectile 44060|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|40105|40105.1 CreateProjectile|periodic|3000, 3000|99999999|—|42021|
|43030|40215.1 ModSkillProjectileR, 40215.2 ModSkillProjectileR, 43030.1 CreateProjectile|periodic|2000, 2000|10000|—|43031|
|44020|44020.1 CreateProjectile|periodic|500, 500|5000|—|44021|
|44040|40285.1 ModSkillProjectile, 40285.2 ModSkillProjectile, 44040.1 CreateProjectile|periodic|500, 500|6000|—|44041|
|44060|40265.1 ModSkillProjectileR, 40265.2 ModSkillProjectileR, 40295.2 ModSkillProjectile, 44060.1 CreateProjectile|periodic|4000, 4000|30000|—|44061|

### 비숍

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|61010 에너지 볼트|1000|30|600|1 GetDamageR L50|
|61030 매직 가드|600|18|0|1 ModStatR D200, 2 ModStatR D200|
|61040 텔레포트|300|9|200|—|
|62010 홀리 애로우|1000|30|600|1 GetDamageR|
|62020 힐|600|18|500|—|
|62030 블레스|600|18|0|1 ModStatR D200|
|63010 샤이닝 레이|1000|30|500|1 GetDamageR|
|63020 홀리 파운틴|1000|30|400|1 CreateProjectile 63020|
|63030 홀리 매직 쉘|1000|30|700|—|
|64010 빅뱅|1000|30|100[2:5:6], 250[3:4:6], 400[2:5:6], 500[1], 550[3:4:6], 700[2:5:6], 850[3:4:6], 1000[2:5:6:7]|1 GetDamageR|
|64020 앤젤레이|900|27|500, 700, 900|1 GetDamageR L100, 3 GetDamageR D200|
|64030 제네시스|1400|42|0|1 UseSkillToTarget 64031|
|64040 어드밴스드 블레스|600|18|0|1 ModStat D200, 3 ModStat D200|
|64050 인피니티|600|18|0|1 ModStat D1500, 2 ModStatOnTick D1500 T1000|
|64060 바하뮤트|1200|36|700|1 CreateProjectile 64060|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|63020|63020.1 CreateProjectile|periodic|200, 200|25000|—|63021|
|64060|64060.1 CreateProjectile|periodic|4000, 4000|30000|—|64061|

### 보우마스터

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10001 일반 기본 공격|1000|30|600|1 GetDamageR L50|
|71010 애로우 블로우|1000|30|500|1 GetDamageR L100|
|72010 바람의 시|1000|30|600|1 GetDamageR|
|72020 리트리트 샷|1000|30|100[2], 600[1:3], 700[1:3], 800[1:3]|1 GetDamageR L100|
|73010 바람의 시 II|1000|30|600|1 GetDamageR|
|73030 피닉스|1000|20|600|1 CreateProjectile 73030|
|73040 애로우 플래터|1000|20|600|1 CreateProjectile 73040|
|74010 언카운터블 애로우|1000|30|500|1 GetDamageR|
|74020 폭풍의 시|5000|150|600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000, 3200, 3400, 3600, 3800, 4000, 4200, 4400|1 GetDamageR L60|
|74021 폭풍의 시 연계 74021|8000|240|600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000, 3200, 3400, 3600, 3800, 4000, 4200, 4400, 4600, 4800, 5000, 5200, 5400, 5600, 5800, 6000, 6200, 6400, 6600, 6800, 7000, 7200, 7400|1 GetDamageR L60|
|74030 샤프 아이즈|600|18|0|1 ClearState D400, 3 ModStat D500, 4 ModStat D600, 5 ModStat D100|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|73030|70155.1 ModSkillProjectile, 70165.1 ModSkillProjectileR, 70165.2 ModSkillProjectileR, 73030.1 CreateProjectile|periodic|3000, 3000|30000|—|73031|
|73040|70205.1 ModSkillProjectile, 73040.1 CreateProjectile|periodic|300, 300|60000|—|73041|

### 캡틴

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10003 일반 기본 공격|1000|30|400|1 GetDamageR L60|
|121010 더블 파이어|1000|30|200|1 GetDamageR L80|
|122010 매그넘 샷|1000|30|200|1 GetDamageR|
|122020 스위프트 파이어|1000|30|200, 400, 600|1 GetDamageR L80|
|122030 서먼 크루|900|27|0|1 CreateProjectile 122030, 2 CreateProjectile 123040|
|122040 백스텝샷|500|9|0|1 GetDamageR L80|
|123010 더블 배럴 샷|1000|30|500|1 GetDamageR|
|123020 불릿 스매시|1000|30|800|1 GetDamageR|
|123030 시즈 봄버|600|19|0|1 CreateProjectile 123030 D700, 2 ModCoolTime Q[700], 3 State Q[800]|
|124010 퍼실레이드|1000|30|200|1 GetDamageR, 2 GetDamageR|
|124020 헤드 샷|1000|30|0|2 GetDamageR D500|
|124030 전함 노틸러스|900|27|700|1 GetDamageR Q[2000]|
|124040 래피드 파이어|1800|54|400, 550, 700, 850, 1000, 1150, 1300|1 GetDamageR L60|
|124050 배틀쉽 봄버|700|18|600|1 CreateProjectile 124050 Q[3000], 2 CreateProjectile 124050 Q[3000], 3 ModCoolTime Q[700], 4 State Q[800]|
|124060 파이렛 스타일|700|21|600|—|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|122030|122030.1 CreateProjectile|periodic|700, 700|1000|—|122031|
|122031|120195.1 ModSkillProjectileR, 120195.3 ModSkillProjectileR, 120215.1 ModSkillProjectileR, 122031.1 CreateProjectile, 122033.1 TeleportProjectileToTarget, 122033.3 TeleportProjectileToTarget|periodic|1500, 1500|20000|—|122032|
|123030|120135.1 ModSkillProjectile, 123030.1 CreateProjectile|periodic|1500, 1500|30000|—|123031, 123032|
|123040|122030.2 CreateProjectile|periodic|800, 800|1000|—|123041|
|123041|120195.2 ModSkillProjectileR, 120195.4 ModSkillProjectileR, 120215.2 ModSkillProjectileR, 122033.2 TeleportProjectileToTarget, 122033.4 TeleportProjectileToTarget, 123041.1 CreateProjectile|periodic|2000, 2000|20000|—|123042|
|123042|123042.2 CreateProjectile|periodic|200, 200|300|1|123043|
|124050|124050.1 CreateProjectile, 124050.2 CreateProjectile|periodic|800, 800|900|1|124051, 124052|
|124051|—|periodic|500, 500|900|1|124053|
|124052|124051.1 CreateProjectile|periodic|2000, 2000|30000|—|124054|
|124053|124052.1 CreateProjectile|periodic|2000, 2000|30000|—|124056|
|124054|120245.1 SetSkill|periodic|2000, 2000|30000|—|124055|
|124055|120245.2 SetSkill|periodic|2000, 2000|30000|—|124057|

### 다크나이트

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|31010 슬래시 블러스트|1000|30|600|1 GetDamageR|
|32010 스피어 풀링|1000|30|600|1 GetDamageR|
|32020 비홀더|600|18|—|1 CreateProjectile 32020 D500, 2 CreateProjectile 32022 D500, 3 CreateProjectile 33060 D500, 4 CreateProjectile 33040 D500|
|32030 비홀더 쇼크|1000|30|600|1 FireProjectile 32020|
|32040 하이퍼 바디|600|18|0|1 ModStatR D200, 2 ModStatR D200|
|33010 라만차 스피어|1000|30|600|1 GetDamageR|
|33020 돌진|900|30|400|1 GetDamageR|
|33030 크로스 오버 체인|800|24|0|1 State D200|
|34010 다크 임페일|1000|30|400|1 GetDamageR|
|34020 궁니르 디센트|1000|30|0|1 GetDamageR Q[600]|
|34021 궁니르 디센트 연계 34021|1000|30|0|1 GetDamageR Q[600]|
|34030 다크 레조넌스|1000|30|600|—|
|34040 매직 크래쉬|1400|42|0|1 GetDamageR Q[900], 2 Dispel Q[900]|
|34061 비홀더스 리벤지 연계 34061|1000|30|600|1 FireProjectile 32020, 2 FireProjectile 34060 Q[500]|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|32020|32020.1 CreateProjectile, 32030.1 FireProjectile, 34061.1 FireProjectile|sentinel|99999999, 99999999|20000|—|32023|
|32021|32023.1 FireProjectile, 33050.1 ModSkillProjectile|sentinel|99999999, 99999999|99999999|—|32021|
|32022|32020.2 CreateProjectile|touch|—|20000|—|32022|
|33040|30195.1 ModSkillProjectile, 32020.4 CreateProjectile|periodic|1000, 1000|20000|—|33041|
|33060|32020.3 CreateProjectile|touch|—|20000|—|33061|
|34060|34061.2 FireProjectile|sentinel|99999999, 99999999|20000|—|34063|
|34061|34063.1 CreateProjectile|periodic|100, 100|500|—|34064|
|34062|34063.2 CreateProjectile|periodic|100, 100|500|—|34064|
|34063|34063.3 CreateProjectile|periodic|100, 100|500|—|34064|
|34064|34063.4 CreateProjectile|periodic|100, 100|500|—|34064|

### 플레임위자드

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9001 엘리멘탈 하모니|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|151010 오비탈 플레임|1000|30|0|1 GetDamageR L70|
|151020 엘리멘트 : 플레임|800|24|500|1 ModStatR Q[300], 2 UsePassiveSkill 152061, 3 UsePassiveSkill 153071, 4 UsePassiveSkill 154031|
|152010 오비탈 플레임 II|1000|30|0|1 GetDamageR L70|
|152020 플레임 볼텍스|900|24|500|1 GetDamageR|
|152030 파이어 블링크|600|18|500|1 UseSkill 152031 Q[400]|
|152032 파이어 블링크 연계 152032|100|—|0|—|
|153010 오비탈 플레임 III|1000|30|0|1 GetDamageR L70|
|153020 플레임 템페스타|800|21|300|1 GetDamageR|
|153030 마엘스트롬|800|21|400|1 GetDamageR|
|153040 스피릿 오브 플레임|600|18|500|1 UseSkill 153048, 2 UseSkill 153049|
|154010 오비탈 플레임 IV|1000|30|0|1 GetDamageR L70|
|154020 블레이징 익스팅션|1400|27|1300|1 CreateProjectile 154020|
|154025 블레이징 익스팅션 연계 154025|1400|27|1100|1 CreateProjectile 154022|
|154040 버닝 리젼|900|27|600|—|
|154070 인페르노라이즈|800|24|600|1 UseSkill 154073 Q[200]|
|154075 인페르노라이즈 연계 154075|300|9|100|1 UseSkill 154072 Q[200]|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|153043|153041.2 CreateProjectile, 153042.1 DestroyProjectile|noTick|—|99999999|—|—|
|153044|153041.1 DestroyProjectile, 153042.2 CreateProjectile|noTick|—|99999999|—|—|
|153046|153041.3 CreateProjectile, 153042.4 DestroyProjectile|noTick|—|1000|—|—|
|153047|153041.4 DestroyProjectile, 153042.3 CreateProjectile|noTick|—|1000|—|—|
|154020|150265.1 ModSkillProjectile, 150265.2 ModSkillProjectile, 154020.1 CreateProjectile|periodic|500, 500|3000|—|154021|
|154022|150265.3 ModSkillProjectile, 150265.4 ModSkillProjectile, 154025.1 CreateProjectile|periodic|700, 700|5000|—|154023|

### 히어로

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|11010 슬래시 블러스트|1000|30|600|1 GetDamageR|
|12010 브랜디쉬|1000|30|600|1 GetDamageR|
|12020 플래시 슬래시|1000|30|600|1 GetDamageR|
|12040 스피릿 블레이드|1000|30|600|—|
|13010 브레이브 슬래시|1000|30|600|1 GetDamageR|
|13020 오라 블레이드|1000|30|400|1 GetDamageR L80|
|13030 돌진|900|30|600|1 GetDamageR|
|13040 스카링 소드|1000|30|600|1 UsePassiveSkill 13041|
|14010 레이징 블로우|1000|30|400|1 GetDamageR|
|14020 인핸스 레이징 블로우|1000|30|400|1 GetDamageR|
|14030 인사이징|1400|42|0|2 GetDamageR Q[1000], 3 GetDotR T1000|
|14040 매직 크래쉬|1400|42|0|1 GetDamageR Q[900], 2 Dispel Q[900]|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|120300|12032.7 DestroyProjectile, 12034.1 CreateProjectile|noTick|—|99999999|—|—|
|120301|12032.1 CreateProjectile, 12033.1 DestroyProjectile, 12035.1 DestroyProjectile|noTick|—|99999999|—|—|
|120302|12032.2 CreateProjectile, 12033.2 DestroyProjectile, 12035.2 DestroyProjectile|noTick|—|99999999|—|—|
|120303|12032.3 CreateProjectile, 12033.3 DestroyProjectile, 12035.3 DestroyProjectile|noTick|—|99999999|—|—|
|120304|12032.4 CreateProjectile, 12033.4 DestroyProjectile, 12035.4 DestroyProjectile|noTick|—|99999999|—|—|
|120305|12032.5 CreateProjectile, 12033.5 DestroyProjectile, 12035.5 DestroyProjectile|noTick|—|99999999|—|—|
|120310|12032.6 CreateProjectile, 12033.11 DestroyProjectile|noTick|—|99999999|—|—|
|120311|12033.6 DestroyProjectile, 12035.6 CreateProjectile|noTick|—|99999999|—|—|
|120312|12033.7 DestroyProjectile, 12035.7 CreateProjectile|noTick|—|99999999|—|—|
|120313|12033.8 DestroyProjectile, 12035.8 CreateProjectile|noTick|—|99999999|—|—|
|120314|12033.9 DestroyProjectile, 12035.9 CreateProjectile|noTick|—|99999999|—|—|
|120315|12033.10 DestroyProjectile, 12035.10 CreateProjectile|noTick|—|99999999|—|—|

### 신궁

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10001 일반 기본 공격|1000|30|600|1 GetDamageR L50|
|81010 애로우 블로우|1000|30|500|1 GetDamageR L100|
|82010 피어싱|1000|30|400|1 GetDamageR L70|
|82020 리트리트 샷|1000|30|100[2], 600[1:3], 700[1:3], 800[1:3]|1 GetDamageR L100|
|83010 피어싱 II|1000|30|400|1 GetDamageR L60|
|83020 프리져|1000|20|600|1 CreateProjectile 83020|
|83030 볼트 스위프트|1000|30|600|1 GetDamageR|
|83040 볼트 플로우|600|20|500|1 UseSkill 83041|
|83042 볼트 플로우 연계 83042|100|—|0|—|
|83050 페인 킬러|1000|30|600|—|
|84010 인핸스 피어싱|1000|30|500|1 GetDamageR L50|
|84020 스나이핑|1000|30|500|1 GetDamageR L50|
|84021 스나이핑 연계 84021|1000|30|500|1 GetDamageR L50|
|84030 샤프 아이즈|600|18|0|1 ClearState D400, 3 ModStat D500, 4 ModStat D600, 5 ModStat D100|
|84040 애로우 일루전|1200|33|0|1 CreateProjectile 84040 Q[1200], 2 State Q[800], 3 CreateProjectile 84041 Q[1200]|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|83020|80155.1 ModSkillProjectile, 83020.1 CreateProjectile|periodic|1500, 1500|30000|—|83021|
|84040|84040.1 CreateProjectile|periodic|1500, 1500|25000|—|84041|
|84041|84040.3 CreateProjectile|periodic|25000, 25000|25000|—|84042|

### 나이트로드

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10002 일반 기본 공격|1000|30|600|1 GetDamageR L70|
|91010 럭키 세븐|1000|30|600|1 GetDamageR|
|91030 다크 사이트|200|6|0|1 UsePassiveSkill 91031 D100|
|92010 슈리켄 버스트|1000|30|600|1 GetDamageR L50|
|92020 윈드 탈리스만|1000|30|600|1 GetDamageR|
|92030 쉐도우 러쉬|300|12|0|—|
|93010 슈리켄 챌린지|1000|30|600|1 GetDamageR|
|93020 트리플 스로우|1000|30|600|1 GetDamageR L130, 3 EffectOnly D100 L130, 4 EffectOnly D200 L130|
|93040 다크 플레어|1000|30|600|1 CreateProjectile 93040|
|94010 쇼다운 챌린지|1000|30|500|1 GetDamageR|
|94020 쿼드러플 스로우|900|21|400|1 GetDamageR L130, 3 EffectOnly D100 L130, 4 EffectOnly D200 L130, 5 EffectOnly D300 L130|
|94030 써든레이드|1300|39|700|1 GetDamageR, 2 GetDotR T1000|
|94040 퍼지 에어리어|600|18|0|1 CreateProjectile 94040 D1200, 2 ModStat D1200|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|93030|93030.1 CreateProjectile, 93030.4 CreateProjectile, 93031.2 FireProjectile|sentinel|99999999, 99999999|99999999|—|93032|
|93040|90215.1 ModSkillProjectileR, 90215.2 ModSkillProjectileR, 93040.1 CreateProjectile|periodic|2000, 2000|20000|—|93041|
|94040|94040.1 CreateProjectile|touch|—|20000|—|94041|

### 나이트워커

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9001 엘리멘탈 하모니|1|—|0|—|
|10002 일반 기본 공격|1000|30|600|1 GetDamageR L70|
|131010 럭키 세븐|1000|30|400|1 CreateProjectile 131010, 2 CreateServantProjectile 131011|
|131030 엘리멘트 : 다크니스|800|24|700|1 UsePassiveSkill 131031, 2 UseSkill 134081|
|132010 트리플 스로우|1000|30|400|1 CreateProjectile 132010, 2 CreateServantProjectile 132011|
|132020 스타더스트|1000|30|600|1 GetDamageR L60, 2 CreateProjectile 132020|
|133010 쿼드러플 스로우|1000|30|400|1 CreateProjectile 133010, 2 CreateServantProjectile 133011|
|133020 쉐도우 서번트|700|21|200|—|
|133030 다크니스 어센션|600|18|500|—|
|134010 퀸터플 스로우|1000|30|400|1 CreateProjectile 134010, 2 CreateServantProjectile 134011|
|134020 다크니스 오멘|700|21|200|1 CreateProjectile 134020, 2 FireProjectile 134020|
|134030 다크니스 이베이젼|700|21|600|2 UsePassiveSkill 134031|
|134040 쉐도우 스티치|2000|60|1600|1 GetDamageR|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|131010|131010.1 CreateProjectile|zero|0, 0|100|1|131011|
|131011|131010.2 CreateServantProjectile|periodic|200, 200|300|1|131011|
|131040|131040.1 CreateProjectile|bounce|—|99999999|3|131041|
|132010|132010.1 CreateProjectile|zero|0, 0|100|1|132011|
|132011|132010.2 CreateServantProjectile|periodic|200, 200|300|1|132011|
|132020|132020.2 CreateProjectile|periodic|400, 400|500|1|132021|
|132030|130295.1 ModSkillProjectile, 132030.1 SetSkill, 134021.1 CreateProjectile|bounce|—|99999999|4|131042|
|133010|133010.1 CreateProjectile|zero|0, 0|100|1|133011|
|133011|133010.2 CreateServantProjectile|periodic|200, 200|300|1|133011|
|133050|130195.1 ModSkillProjectile, 131042.2 CreateProjectile|zero|0, 0|100|1|131043|
|134010|134010.1 CreateProjectile|zero|0, 0|100|1|134011|
|134011|134010.2 CreateServantProjectile|periodic|200, 200|300|1|134011|
|134020|130225.1 ModSkillProjectile, 130225.2 ModSkillProjectile, 134020.1 CreateProjectile, 134020.2 FireProjectile|periodic|700, 700|5000|—|134021|

### 팔라딘

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|21010 슬래시 블러스트|1000|30|600|1 GetDamageR|
|22010 디바인 스윙|1000|30|400|1 GetDamageR|
|22020 페이지 오더|1000|30|600|1 GetDamageR|
|23010 디바인 차지|1000|30|600|1 GetDamageR|
|23020 돌진|900|27|600|1 GetDamageR|
|23030 리스토네이션|700|21|0|1 GetHealByMaxHpR D200|
|23040 노블 디맨드|700|20|0|2 UseSkillToTarget 23041|
|23050 컴뱃 오더스|700|21|0|2 ModStat D200, 3 ModStat D200|
|24010 블래스트|1000|30|500|1 GetDamageR|
|24020 디바인 스티그마|1400|42|500|1 GetDamageR, 2 GetDamageR Q[700]|
|24030 생츄어리|1400|42|800|1 GetDamageR|
|24040 매직 크래쉬|1400|42|0|1 GetDamageR Q[900], 2 Dispel Q[900]|
|24050 디바인 블레싱|800|24|0|2 ModStat D200|
|24060 가디언 스피릿|600|18|0|1 ModStat Q[200], 2 EffectOnly Q[200], 4 UseSkillToTarget 24061|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|23060|23060.1 CreateProjectile|touch|—|99999999|—|23061|
|24070|24070.2 CreateProjectile|dynamic|#FastByAttackSpeed(1000), #FastByAttackSpeed(1000)|1100|1|24071|

### 섀도어

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9000 민첩한 몸놀림|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|101010 더블 스탭|1000|30|600|1 GetDamageR|
|101030 다크 사이트|200|6|0|1 UsePassiveSkill 101031 D100|
|102010 새비지 블로우|1000|30|600|1 GetDamageR|
|103010 엣지 카니발|1000|30|600|1 GetDamageR|
|103020 무스펠 하임|900|30|600|1 GetDamageR|
|103030 메소 익스플로젼|1000|30|600|1 GetDamageR|
|103040 다크 플레어|1000|30|600|1 CreateProjectile 103040|
|103070 인투 다크니스|1000|30|600|—|
|104010 크루얼 스탭|1000|30|500|1 GetDamageR D200|
|104020 암살|700|21|400|1 State D100, 2 GetDamageR|
|104021 암살 연계 104021|700|21|400|1 GetDamageR, 3 ClearState D100|
|104022 암살 연계 104022|700|21|400|1 GetDamageR, 3 ClearState D100|
|104030 써든레이드|1300|39|700|1 GetDamageR, 2 GetDotR T1000|
|104040 연막탄|900|25|0|1 CreateProjectile 104040 D1600, 2 ModStat D1600|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|103040|100215.1 ModSkillProjectileR, 100215.2 ModSkillProjectileR, 103040.1 CreateProjectile|periodic|2000, 2000|20000|—|103041|
|103050|103050.1 CreateProjectile, 103050.4 CreateProjectile, 103051.2 FireProjectile|sentinel|99999999, 99999999|99999999|—|103052|
|104040|104040.1 CreateProjectile|touch|—|20000|—|104041|
|104042|—|touch|—|20000|—|104042|
|104050|104051.3 FireProjectile, 104052.1 CreateProjectile|sentinel|99999999, 99999999|99999999|1|104053|

### 소울마스터

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9001 엘리멘탈 하모니|1|—|0|—|
|10000 일반 기본 공격|1000|30|600|1 GetDamageR|
|161010 솔라 슬래시|1000|30|200|1 GetDamageR|
|161020 엘리멘트 : 소울|800|24|500|1 ModStatR Q[300], 2 UsePassiveSkill 163061, 3 UsePassiveSkill 164061|
|162010 셀레스티얼 비전|1000|30|200|1 GetDamageR|
|162020 솔루나 타임|800|24|400|1 ModStatR Q[300], 3 UsePassiveSkill 164051, 4 UsePassiveSkill 163072|
|162030 코스믹 매터|600|18|500|1 CreateProjectile 162030|
|163010 셀레스티얼 비전 II|1000|30|200|1 GetDamageR|
|163020 코스믹 샤워|700|21|300|1 CreateProjectile 163020|
|163030 라우드 러쉬|600|19|100|1 GetDamageR|
|163031 라우드 러쉬 연계 163031|600|19|100|1 GetDamageR|
|163040 트루 사이트|600|18|500|1 GetDamageR Q[300]|
|164010 셀레스티얼 비전 III|1000|30|200|1 GetDamageR|
|164030 솔루나 슬래시|600|18|200|1 GetDamageR|
|164040 소울 페네트레이션|1200|36|1100|1 GetDamageR, 4 GetDamageR D5000|
|164070 코스믹 버스트|900|27|400|1 GetDamageR|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|162030|162030.1 CreateProjectile|bounce|—|3000|1|162031|
|163020|160215.1 ModSkillProjectile, 160215.2 ModSkillProjectile, 163020.1 CreateProjectile|periodic|300, 300|15000|—|163021|

### 윈드브레이커

|스킬 ID·이름|행동 ms|LastFrame|행동 틱 ms|주요 작업과 지연 ms|
|---|---:|---:|---|---|
|9001 엘리멘탈 하모니|1|—|0|—|
|10001 일반 기본 공격|1000|30|600|1 GetDamageR L50|
|141010 브리즈 애로우|1000|30|600|1 GetDamageR|
|141030 엘리멘트 : 스톰|800|24|500|1 ModStatR Q[300]|
|142010 거스트 샷|1000|30|600|1 GetDamageR L80|
|142020 스파이럴 볼텍스|1000|30|900|1 GetDamageR L70|
|142030 윈드워크|300|9|0|—|
|143010 서리바람의 군무|1000|30|600|1 GetDamageR|
|143020 핀포인트 피어스|1100|33|400|1 GetDamageR L70, 2 GetDamageR Q[600] L70|
|143030 에메랄드 플라워|900|27|0|1 CreateProjectile 143030 Q[900], 2 CreateProjectile 144080 Q[900], 3 UseSkill 144082 Q[900]|
|144010 페어리 턴|1000|30|500|1 GetDamageR|
|144020 천공의 노래|4000|120|1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000, 3200, 3400|1 GetDamageR L60, 2 UseSkill 142052|
|144030 샤프 아이즈|600|18|0|1 ClearState D400, 3 ModStat D500, 4 ModStat D600, 5 ModStat D100|

|투사체|생성·발사·변경 작업 (스킬.작업)|방식|주기 원문|수명 ms|최대 발사|후속 스킬|
|---:|---|---|---|---:|---:|---|
|143030|143030.1 CreateProjectile|touch|—|20000|—|143031|
|144080|143030.2 CreateProjectile|touch|—|20000|—|144081|
