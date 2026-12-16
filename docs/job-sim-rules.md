# 공유판 직업 시뮬레이터 판정 규칙

Windows 클라이언트 1.19.0 · 테이블 133 · 챕터 보스 및 허수아비 · 2026-12-14

15개 직업의 기존 JSON과 문서는 보존했다. 추가된 `simRules`와 각 문서 마지막 보완 표가 이전 미확인 목록보다 우선한다. 아래 RVA는 설치본 GameAssembly.dll의 이미지 기준 상대 주소다. 이름이 난독화된 함수는 호출 위치와 동작으로 표시했다. 정적 코드와 테이블을 대조했고 실전 로그를 재생한 결과는 아니다.

## 적용 순서

1. 공격자와 대상의 상태를 구분한다. 마스터리는 배운 노드의 effectSkillId만 활성화한다. operations 아래 entries는 원본 작업 위치의 색인이다. raw.Operations 실행에 더해 같은 효과를 다시 실행하지 않는다.
2. 시전할 때 활성 교체를 적용하고 스킬의 실제 틱마다 지정된 작업을 실행한다. 작업 번호는 1부터, Values와 배열 인덱스는 0부터 시작한다. 0번 작업을 지정한 보정은 스킬 단위다. 조건·부모 성공·Disabled·감시 종료·지연·쿨과 발동 확률은 원본을 따른다.
3. 시전, 공격 적중, 타격 적중을 별도 이벤트로 처리한다. 투사체 ID와 스킬 ID는 같은 숫자여도 별도 객체다. MaxTargetCount와 MaxHitCount는 단일 보스의 타수에 곱하지 않는다.
4. 계수 식은 해당 시점의 상태를 넣어 평가하고 지정된 값 위치에만 레벨 열을 적용한다. 비율 raw 1000은 100%다. 피해 계수 3500은 공격력 기준 350%이고 가산 스탯 350은 +35%다.

## 피해 파이프라인

|단계|처리와 근거 RVA|
|---|---|
|등록|ModDamagePipelineStatBase.OnBegin 0x71AC950과 ModAttrDamagePipelineStatBase.OnBegin 0x71AB760이 피해 보정과 캐시 억제를 등록한다. OnEnd 0x71ACA80·0x71AB860에서 수명을 끝낸다.|
|값 조회|GetPlusedStat 0x71AC6D0·0x71AB560에서 OperationInfo를 사용해 각각 Values[3]·[2]를 평가한다. 0x70590AD와 0x70590DC에서 활성 오버라이드를 확인한다.|
|필터|0x74A4E40·0x74A504F 등은 스킬 및 작업, 0x74A5D29·0x74A5DF6은 속성 필터다. SkillAttrFlag는 Neutral 1, Ice 2, Lightning 4, Fire 8, Poison 16이다. 후속 피해 스킬 자체의 SkillTable.AttrFlag를 확인한다.|
|같은 채널|StatModifiersInfo.Apply 0x7602280 → CalculateTotalPlusedStat 0x74710C0. 기본 가산 경로는 0x7472123·0x7472604에서 더한다. 별도 연쇄 비율 계산기가 있는 스탯에 이 일반식을 확대하지 않는다.|
|다른 채널|0x74AB2CE에서 GetAllGiveDamagePowerStatTypes를 순회하고 0x74AB3CE에서 채널값을 읽는다. 0x74AB54D의 StatUtil.MultStat 0x7601F80이 누적 피해에 (1000 + 채널 raw)/1000을 곱한다.|
|최종뎀|0x74AE0EE~0x74AE11F는 별도 FinalDamage(80) 조회와 곱셈이다. 10285는 14020 op1의 최종뎀만 바꾼다. GiveDamagePower2·3을 스탯창 데미지나 최종뎀에 더하지 않는다.|

**기공·스공 분류**: 작업의 IsBaseAttack || 피해를 내는 스킬 TriggerFlag의 ReplaceBaseAttack(0x2000)으로 DamageFlag.BaseAttack을 정한다 (GetDamageR.ProcessDamage 0x71A9A71~0x71A9AA9). 투사체 자식이 false로 발사돼도 자기 플래그로 기공이다. 부모 분류를 자식에 복사하지 않는다. 근거와 16직업 비율은 [combat-share-and-lifetime.md](combat-share-and-lifetime.md).

썬콜은 대상 Ice, 불독은 시전자별 ArchMagePoison 수를 c로 둔다. 채널 2는 30c이며 40205 또는 50205 적용 시 50c로 **교체**한다. 채널 3은 일치하는 속성에만 40c다. 해당 두 채널에 다른 효과가 없고 c=5이면 일반 공격 중 속성 미일치는 ×1.15, 일치는 ×1.38, 교체 후 일치는 ×1.50이다. 불독 50295의 ArchMageBurn 추가분은 54061 op1의 채널 1이다. 복합 속성에서 두 항목이 동시에 매칭되는 경우는 미확인이다.

## 발동 횟수와 CC

|이벤트|단일 대상 일반 5타 1회|주의점|
|---|---|---|
|OnActiveSkill|해당 시전 1회|사용 조건 검사 후의 이벤트다.|
|OnAttack|적중한 공격당 1회|동일 시전에서 별도 공격이 일어나면 각각 판정한다.|
|OnHit|적중한 타격당 1회, 전부 맞으면 5회|한 틱의 5타와 서로 다른 5틱을 구분한다.|
|OnTryAttack|공격당 1회 (시뮬은 OnAttack과 같이 피해 작업 시각에 판정)|플레임위자드 154071 = 154072 보스 적중 시 154074 ×3. 실제 이벤트 시각은 미확인 ([job-damage-share-four.md](job-damage-share-four.md))|
|OnWaveStart|보스전 시작 시 1회 (예약이 0ms 틱 전에 들어와 첫 틱에 100ms 경과)|플레임위자드 153045 → 153048 0ms → 여우 상태 100ms, 자동 시전은 200ms부터 인식 ([fox-feather-hp-mp.md](fox-feather-hp-mp.md))|

**마스터리 ModStatAddValue**는 대상 작업의 ModStats 종류에 더한다 (0x74A5535 → TryGetModPlusStat 0x8006600 → GetModStatTypes 0x80064E0). 일반 몬스터 작업(신궁 83021, 보우마스터 73031, 불독 53032, 썬콜 43031, 플레임위자드 154073)의 증가분은 보스에 넣지 않고, 작업 번호별로 더한다 (op0 = 전체). 앱 자료의 `toBoss`(scripts/slim-jobs.mjs)가 이 구분이다.

[저장된 공식 전투 가이드 417~423행](official/01-전투시스템.md#L417)에서 발동 단위를 확인했다. GetDamageR.ProcessDamage 0x71A9960과 0x74ACE69~0x74ACE93의 타격 이벤트·인덱스 증가가 관련 경로다. OnAttack.CheckSkillTriggerFlag 0x746A060과 OnHit.CheckSkillTriggerFlag 0x746BFF0은 피해 Dot 0x400과 트리거 CanTriggerOnDot 0x40000을 검사한다. 추가·지속 피해는 기본 제외하고 예외 플래그가 있는 52020·53031·70275 등은 조건과 쿨을 다시 검사한다. SkillTriggerManager.TriggerSkill은 0x7468EA4에서 확률, 0x7468FCC에서 사용을 처리한다. 판정 횟수가 성공 횟수는 아니다.

Frozen.GetStateName 0x71A8D20과 StateController.IsImmuneToState 0x7610330의 CC 검사 0x76104C3~0x76104D4를 대조했다. StateTable.Frozen은 CC, Debuff이고 StatType=None이다. 챕터 보스 공용 3의 ImmuneCcBossNoIcon은 CC를 허용하지 않는다. 빙결 실패로 부모 피해나 별도 Ice 스택을 지우지 않는다. 허수아비는 보스 여부와 CC 면역을 분리한다.

## 지속시간, 타이머, 표시창

- OperationInfo.CalculateFinalDurationMs 0x705A300에서 0x705A6F1에 IStateModifier.CalcDurationWithStat 0x7604470을 호출한다. StateData.Buff가 참이면 0x760449C~0x76044DE에서 **대상**의 BuffDurationRatio(87)를 읽는다. 상태 보정까지 없을 때 기본 지속시간 × (1000 + 대상 raw)/1000이다. 예를 들어 15000ms에 raw 100이면 16500ms다.
- 0x705A812~0x705A84C에서 작업 비율 및 고정 변경, 상태 비율 및 고정 변경이 순서대로 적용된다. WatchOperationNo만 있는 작업은 감시 대상 수명과 독립적으로 지속 증가를 한 번 더 적용하지 않는다. 영구·접촉·강제 종료·시간 경계는 일반 유한 상태와 구분한다. 각 JSON의 buffStates는 StateTable 판정용이며 시전마다 전부 켜지는 목록이 아니다.
- 투사체 수명은 GetDurationTimeMsExt 0x8006C50 → 0x8006C90의 전용 보정이다. 공통 BuffDurationRatio를 일괄 적용하지 않는다. **캡틴 120215**는 122031·123041에 이 비율을 별도로 연결하고 200ms 재계산을 지정한다. OnRecalculate 0x71AF1FB~0x71AF213이 변경값을 저장하고 GetMultedStat 0x71AF390이 읽는다. 살아 있는 투사체도 다음 수명 검사에서 현재 보정값을 사용한다.
- [패널 분석](stat-window-vs-power.md)과 대조한 예상 패널은 0x7313284 시작 패시브 → 0x73132A3 UpdateTick(1000,1000) 1회 → 0x73132C5 재계산 → 0x7313314 캐시다. 실시간 정보창과 다른 경로다. 0x6EF145B에서 스킬 갱신, 0x72FF721에서 타이머, 0x72FF75C에서 작업 큐를 갱신한다.
- TriggerSkill 0x7468A97은 현재 주 시각과 NextTriggerTimeMs를 비교한다. 0x7468C79~0x7468CD2에서 최초 초기화와 TriggerTimeMs[2]를 확인하며 즉시 실행 지정이 없으면 0x74690A2 → 0x7469087~0x746908E로 예약 후 반환하는 분기가 있다. 23080·63060의 [300,300]에는 세 번째 값이 없다. **패널이 1000ms 한 번 갱신된다는 사실만으로 300ms 버프 포함을 확정할 수 없다.** 패널 진입 전 최초 초기화, 실시간 표시 여부는 미확인이다. 스탯창에서 자동 차감하지 않는다.

패널의 1000ms 인자는 개체 갱신에 전달된다. 타이머가 읽는 시계는 0x7468A8F → BattleField.GetMainTimeMs 0x77964B0 → MainTimeManager.GetCurrentTimeMs 0x77964ED다. 두 값을 동일시하지 않는다. OnTimer 타입은 0x746D230에서 17로 확인된다. 이미 패시브가 시작된 개체에 등록하는 경로는 0x730C92E~0x730C956의 조건에 따라 0x730C9DE에서 즉시 TriggerSkill을 호출할 수도 있다. 따라서 일반 전투 중 이미 발동한 버프와 패널 신규 생성 시점을 분리한다.

## 투사체·서번트·버프 계승

- CreateProjectile.OnBegin 0x7060170 → CreateProjectileInternal 0x70604D0 → ProjectileContainer.CreateProjectile 0x7A58ED0은 생성이다. FireProjectile은 살아 있는 기존 투사체를 선택한다. 0x71A8757·0x71A876A·0x71A8789에서 횟수, resetNextFireTime, delayMs를 읽는다. 지연 예약은 0x7A5B020, 즉시 발사는 0x7A5AF10이다. 0x7A5AFDB~0x7A5AFE2에서 요청 수만큼 판정 후 참일 때만 0x7A5AFFB로 다음 시점을 다시 잡는다. 4회·100ms는 100ms 간격 4발이 아니다. 범위·생존·발사 제한에 따라 실제 적중 수가 달라진다.
- 반사형(131040·132030·162030, 주기 없음·속도 12000)은 맞힌 대상을 제외 목록에 넣어 단일 보스에서 A→A 재타격이 없다. 무지연 첫 작업의 ProjectileFireCount는 0이고 성공 뒤 1 오른다. 133050 같은 파생 투사체는 별도 판정이다 ([combat-share-and-lifetime.md](combat-share-and-lifetime.md)).
- 투사체 필드는 0x73105A0~0x7310609에서 비율 보정 후 고정량을 더한다. ResetNextTickTimeMs 0x7A5CCE0에서 구간 양 끝을 별도 보정하고 0x7A5CED2에서 추출한다. 0번과 1번을 각각 −200으로 바꿔도 고정 주기는 200ms만 줄어든다.

### 생성·발사·피해 시점별 판정

Windows 1.19.0 정적 분석 결과다. **일반 투사체는 원래 시전자를 참조하고, 서번트 투사체는 여기에 생성 시점의 복제 정보를 함께 보관한다.** 복제 피해를 원 공격의 최종 숫자에 일괄 비례시키면 두 타격 사이에 바뀐 버프·대상 상태를 놓친다.

|시점|조회하거나 고정하는 값|함수 및 호출 RVA|
|---|---|---|
|생성|OperationInfo에서 원래 FiredCreature를 얻고 서번트 번호는 별도로 넘긴다. ProjectileInfo에는 시전자 참조가 남는다.|get_FiredCreature 0x704E440과 같은 참조 경로 0x7060724~0x706077B, 인자 0x706174E, ProjectileContainer.CreateProjectile 0x7061763, +0x50에 연결 0x7A59028~0x7A59047|
|복제 생성|새 ServantSkillInfo에 원 공격 ID, 복제 스킬 ID, DamageRatio, AddDamageFlag 네 필드를 복사한다. 복제 비율은 소환 전체가 아니라 생성된 투사체별 고정값이다.|0x7061621~0x7061664, CopyServantSkillInfoFrom 0x72F2660~0x72F267F, SetServantSkillInfos 0x7A591AF|
|수명 검사|업데이트마다 기존 경과 ms를 현재 보정 수명과 비교한다. 초과하면 종료하며, 같은 값이면 이 비교에서 중단하지 않는다.|UpdatePositionAndUseSkill 0x7A5D69B~0x7A5D6BC, GetDurationTimeMsExt 0x8006C50, ApplyModifiedProjectileValue 0x8006C90|
|다음 정기 틱 예약|이때 간격 식과 전용 보정을 평가해 다음 시각을 저장한다. 이미 예약한 시각을 공속 변경 직후마다 비례 이동시키지 않는다. 명시적 재설정은 별도다.|ResetNextTickTimeMs 0x7A5CDFD~0x7A5CEDC, FireImmediately 0x7A5AFFB|
|정기·강제 발사|+0x50의 시전자를 다시 읽고 그 스킬 컨트롤러에 후속 작업을 넣는다. 투사체에 보관한 복제 정보가 있으면 함께 넘긴다.|정기 0x7A5D66B~0x7A5D678, 0x7A5D9DE~0x7A5D9E1. 강제 0x7A5AF54~0x7A5AF61, 0x7A5AFD8~0x7A5AFDB. 후속 0x7A61FB9, 0x7A622D7, 0x7A6246C~0x7A624D8, 0x7A62628, 0x7A62F1B~0x7A62F6E|
|작업 큐|QueuedOperationQueue의 _myCreature가 FiredCreature가 된다. 별도 ServantSkillInfo도 함께 기록한다. QueueDelayMs와 DelayMs는 분리한다.|0x730A57D → 0x72FA54B~0x72FA558, 0x72FA71D, SetFiredCreature 0x72FA7A5, SetServantSkillInfo 0x72FA853. 큐 처리 0x72FCF8F → ReserveOperation 0x72FC13F, 즉시 시작 0x704BBF9 또는 예약 시작 0x704A96C|
|직접 피해·지속 피해|GetDamageR은 OnBegin, GetDotR은 각 OnTick에서 공통 ProcessDamage를 호출한다. 실제 피해 계산 시점은 발사 예약보다 늦을 수 있다.|0x71A991F, 0x71A9C20~0x71A9C46, ProcessDamage 0x71A9960|
|계수 평가|Values[0] 읽기와 스킬 레벨 보정 경로를 피해 처리에서 호출한다. 식 자체의 상태 조회·캐싱은 각 식의 조건을 따른다.|0x71A9A21~0x71A9A2C → 0x7056A40, 표값 0x7056FA9, 레벨 0x705760B·0x7057753, 계수 0x7057819|
|공격자 스탯|대상 StatController와 구별해 FiredCreature의 StatController를 읽는다. 해당 분기에서 활성화된 보정만 적용한다.|0x71A99EB, 0x71A9A04, 0x71A9AC6~0x71A9AD2, 0x74A7D3F~0x74A7D49, 0x74A8A9D~0x74A8AA7, 0x74AC756~0x74AC765|
|서번트 추가 처리|복제 정보의 Dot 플래그를 반영하며 피해 계산 중 복제 비율/1000을 곱한다. 소환 시 플레이어 최종뎀을 별도 저장해서 다시 곱하지 않는다.|0x74A89DC~0x74A8A1D, 0x74AF082, 0x74AF109~0x74AF125. DamageRatio 필드 +0x48 확인 0x72F2390|

**공격자 스탯 조회 근거.** Attack 7은 0x74A7DEB~0x74A7DF6, PiercePower 42는 0x74A950C~0x74A9519, AttackPower 9는 0x74AA4D8~0x74AA4E5, 보스·일반 분기는 0x74AAA12~0x74AAA38이다. CriticalChance 13은 0x74ACAD8~0x74ACAF5, CriticalPower 14는 0x74ADC17~0x74ADC2F, FinalDamage 80은 0x74AE0EB~0x74AE11F다. 이 주소는 스탯을 사용하는 분기의 근거다. 모든 Dot이 치명타를 낸다거나 모든 공격 시 패시브를 재발동한다는 뜻은 아니다. 스킬 한정 보정에는 실제 피해 스킬과 작업 번호를 사용한다.

**공속과 버프.** ServantInfo의 필드는 슬롯·개체 번호·이동 지연·위치·방향·스킬 매핑 등이다. ServantContainer.UpdateTick 0x72F1AB0은 위치와 방향을 갱신한다. AddServant의 CloneForKkanbuCreatureCache 0x72E92DB는 0x72E92ED의 생성 이벤트용 캐시로 전달된다. 이 캐시를 복제 피해 입력으로 쓰는 근거는 없다. 133020의 지속 중 131010·132010·133010·134010이 행동 시계 400ms에 도달하면 op2에서 슬롯 1을 조회한다. 슬롯이 없으면 생성하지 않는다(0x71A006C~0x71A0092). 따라서 원 공격 공속 효과가 복제 **요청 빈도**에 한 번 들어간다. 별도 공격 시계나 복제분에 공속을 다시 곱할 근거는 없다. 네 복제 투사체는 생성 후 200ms에 한 번 발사하도록 설정되며 거리 지연은 추가로 분리한다.

**같은 틱의 처리 순서** (1.19.0 정적 확인)

BattleField.UpdateTickInternal(0x7797C20)의 두 분기 모두 플레이어 → 크리처 → 투사체 순이다. 호출 RVA는 각각 0x7797D88 → 0x7797DCC → 0x7797E13, 0x7797FFF → 0x7798043 → 0x779808A다. 아래 순서는 같은 시전자의 일반 전투 갱신에서 관련 단계만 추린 것이다.

|단계|처리와 근거 RVA|
|---|---|
|스킬|0x6EF145B에서 SkillController.UpdateTick. 진행 중 행동과 작업 큐를 0x72FF74B·0x72FF75C에서 처리한다. 큐 지연을 통과하고 작업 지연도 0 이하이면 0x704BBEE~0x704BBF9에서 즉시 시작한다.|
|서번트·예약 작업|0x6EF14ED에서 서번트를 갱신한다. 0x6EF1774의 OperationController는 실행 시각이 된 예약 작업(0x704A6AF)을 진행 중 작업(0x704A6B9)보다 먼저 처리한다.|
|지속 종료|OperationInfo.UpdateTick에서 경과 시간을 늘리고(0x704D890), 일반 비고정 작업은 경과 시간이 지속시간 이상이면 종료한다(0x704DB0F~0x704DB4A). 이후 상태 갱신은 0x6EF17B6이다.|
|투사체|크리처 갱신 후 예약 발사와 활성 투사체를 처리한다(0x7A5A7CD·0x7A5A7DF). 발사 시각과 최대 횟수를 검사한다(0x7A621C9·0x7A6222F). 발사와 실제 피해 시각은 지연에 따라 달라진다.|

따라서 [나이트워커의 복제](night-walker-combat.md)는 같은 틱의 슬롯 제거 전에 생성될 수 있고, 정상 만료로 기존 복제가 취소되지 않는다. 버프도 피해 작업이 스탯을 읽기 전에 해제됐는지로 판정한다. 모든 버프를 틱 시작에 일괄 해제하면 이 순서가 달라진다. 다른 크리처 간 선후 관계와 시전자 사망·웨이브 전환 시 취소는 미확인이다.

### 구현 검증 예시

아래는 다른 배율을 1로 고정한 계산 예시다. 실측 로그가 아니다.

|상황|기대 결과|
|---|---|
|Lv1 나이트워커의 동일한 기본 기여분 1000, 원타 시 최종뎀 +20%, 복제 피해 전 만료|원타 1200. 복제분은 1000 × 0.2 = 200이다. 원타 1200의 20%인 240으로 고정하지 않는다.|
|원타 후 같은 버프가 새로 켜짐|원타 1000, 복제분 1000 × 1.2 × 0.2 = 240이다.|
|복제 생성 시 비율 200, 발사 전 새 매핑이 272로 갱신됨|기존 복제 투사체는 200을 유지한다. 갱신 후 생성한 투사체부터 272를 쓴다. 실제 매핑 갱신의 발생 조건은 별도다.|
|바하뮤트가 생성 후 4초에 발사하고 64061의 지연 1500ms 동안 최종뎀 버프가 끝남|다른 지연이 없으면 명목상 5.5초의 처리 시점 스탯을 쓴다. 다음 정기 발사는 생성 후 8초다.|
|캡틴 120215 활성, 122031·123041의 기본 수명 20000ms, 전용 보정이 raw 100으로 바뀜|보정 반영 후 수명 한도는 22000ms다. 시작 시각은 유지하며 경과 시간을 초기화하지 않는다. 이미 종료된 투사체를 되살리지 않는다.|

## 수식과 수치 검증

ExpressionMacroTable의 MacroCondition 원문은 직업별 macros에 있다. 숫자 예시는 실효 레벨 기준이다. Values의 지정 위치에만 SkillOperationData.ApplySkillLevelFactor 0x80061E0·0x8006330 → CalcLevelFactorExt 0x7F097A0·0x7F097F0을 적용한다. Lv120에서 F12=1600, F21=1480, F22=1360이다. 정수형과 실수형 경로가 있어 예시는 마지막 정수화 전 raw로 기록했다.

|매크로|입력과 결과|Lv1 → Lv120|
|---|---|---|
|FlashSlash(3500)|콤보 0~2 / 3 이상|3500 → 5600 / 5250 → 8400|
|CosmicShower(2800,200)|자기 표식 0 / 4, 기본 최대 4|2800 → 4480 / 560 → 896|
|TriflingWhim(360,200)|자기 표식 0 / 4, 기본 최대 4|360 → 532.8 / 72 → 106.56|
|ShadowBat(900,250)|발사 카운터 0 / 3 이상|900 → 1332 / 225 → 333|

CosmicShower와 TriflingWhim은 각자 별개 표식을 쓰며 식은 a × (M+1−c) × b/1000이다. M은 시전자별 최대, c는 해당 시전자가 대상에 남긴 현재 수다. ShadowBat은 a × max(1000−발사 수×b, b)/1000이다. ProjectileFireCount.Evaluate 0x778BDF0이 투사체 필드 +0x164를 읽는다. 큐 등록 0x7A62F6E 이후 증가 0x7A63192가 있으므로 실제 첫 평가에 0과 1 중 무엇이 보이는지는 미확인이다.

## 변경 작업 색인


|작업|관련 함수 RVA|규칙|
|---|---|---|
|ModDamagePipelineStat|0x71AC950, 0x71AC6D0, 0x71ACA4F, 0x71ACA5F, 0x74A4E40, 0x74AB2CE, 0x74AB3CE, 0x74AB54D|스킬·작업 필터로 피해 계산 시 Values[3]을 지정 스탯의 가산 채널에 등록한다. 0/0은 전체다.|
|ModAttrDamagePipelineStat|0x71AB760, 0x71AB560, 0x71AB839, 0x71AB849, 0x74A5D29, 0x74A5D6A, 0x74A5DF6|피해 스킬의 AttrFlag가 일치할 때 Values[2]를 해당 채널에 가산한다. 단일 속성에서 다른 속성 행을 중복 적용하지 않는다.|
|Frozen|0x71A8D20, 0x7610330, 0x76104C3, 0x76104D4|Frozen은 CC다. ImmuneCcBossNoIcon이면 빙결은 실패하고 직접 피해는 남는다. Ice 카운터와 별개이며 자체 피해 배율은 없다.|
|ChangeSkill|0x705F0E0, 0x705F247, 0x705F260, 0x705F2E0, 0x705F320, 0x72FE550|원본 ID를 대체 ID로 조회한다. 세 번째 값은 아이콘 변경이다. 종료 시 등록을 제거해 남은 교체 규칙 또는 원본으로 돌아간다.|
|SetSkill|0x71B5490, 0x71B559A, 0x71B55C0, 0x71B560A, 0x70590AD|스킬·작업·필드의 값을 덮어쓴다. Value 인덱스는 0부터, 작업 번호는 1부터다. op0은 스킬 전체다. 종료 시 덮어쓰기를 제거한다.|
|FireProjectile|0x71A8670, 0x71A87DA, 0x71A883C, 0x71A8873, 0x7A5AF10, 0x7A5AFDB, 0x7A5AFFB, 0x7A5B020|기존 투사체를 찾아 발사 횟수만큼 즉시 판정을 요청한다. 네 번째 값이 양수면 그만큼 ms 뒤 예약한다. 세 번째 값이 참이면 다음 정기 틱 시각을 재설정한다.|
|CreateProjectile|0x7060170, 0x7060345, 0x70604D0, 0x7061763, 0x7A58ED0|새 투사체 생성을 요청한다. 개수·수명·접촉과 주기 규칙을 적용한다. 즉시 발사 요청과 구분한다.|
|ModSkillProjectile|0x71AEFE0, 0x71AF105, 0x71AF160, 0x73105A0, 0x7310609|투사체 필드의 고정 증감이다. 배열은 지정한 인덱스 하나만 변경한다. 대상 수 상한은 타수가 아니다.|
|ModSkillProjectileR|0x71AF390, 0x73105A0, 0x73105D2, 0x73105E8, 0x7310607, 0x7310609|trunc(기본값 × (1000 + 비율 합)/1000) + 고정 합. TickTimeMs의 0과 1은 간격 범위 양 끝이다.|
|ModSkillDisabled|0x71AEA30, 0x71AEB90, 0x71AEC3A, 0x71AEC60, 0x71AECAA|지정 작업을 비활성으로 등록한다. 종료 시 등록을 제거한다. Parent와 Watch 및 상태 수명을 따른다.|
|ModCoolTime|0x71ABB20, 0x71ABD0C, 0x73032F0, 0x72F6F17, 0x72F6F20, 0x72F6F24|작업이 실행될 때 대상의 진행 중인 쿨 레코드 DurationMs에 부호 있는 ms를 더한다. 다음 시전의 기본 쿨은 유지한다.|
|ModCoolTimeR|0x71ABD40, 0x71ABF2C, 0x7303430, 0x72F2DF0, 0x72F75CC, 0x72F75F2|진행 중 쿨에 trunc(InitialDurationMs × raw/1000)을 더한다. 남은 시간에 비례하지 않는다.|
|LockProjectilePosition|0x71AAE20, 0x71AAEF7, 0x71AAF05, 0x71AAFF0, 0x71AB09A|지정 투사체 이동을 막고 종료 시 차단을 해제한다. 직접 배율 변화는 없고 공간 판정에 영향을 줄 수 있다.|
|ModStateMaxStack|0x71B1380, 0x71B149A, 0x71B14B0, 0x76072D0, 0x76073D3|대상 상태의 최대 중첩 수에 정수를 더한다. 현재 중첩을 지급하지 않는다.|
|ModFiredStateMaxStack|0x71AD320, 0x71AD3DF, 0x71AD400, 0x760F9B0, 0x760FC80|해당 시전자가 부여한 상태의 최대 중첩 수에 정수를 더한다. 시전자별로 분리한다.|
|SpawnServant|0x72E8E10, 0x72E8F51, 0x72E9330, 0x72E937B|슬롯에 서번트를 등록하고 종료 시 제거한다. Follow의 200은 이동 동기화 지연 ms다.|
|SetServantSkill|0x71B4E90, 0x71B4FFC, 0x71B5060, 0x71B510F, 0x71B5130, 0x72F2390, 0x74AF082, 0x74AF109, 0x74AF121, 0x74AF125|슬롯·원 공격·복제 공격·비율·추가 플래그를 등록한다. 복제 피해는 DamageRatio/1000을 곱한다.|
|CreateServantProjectile|0x719FF60, 0x71A006C, 0x71A0092, 0x7061621, 0x7061652|Values[0]은 서번트 슬롯, Values[1]은 투사체 ID다. 해당 슬롯이 있어야 원 공격 작업에서 생성한다.|
|SaveWarpSpot|0x71B3D90, 0x71B3DD5, 0x71B3DF0, 0x71B3E3A|복귀 좌표만 저장하고 종료 시 지운다. 자체 딜은 없다. 함께 붙는 공격력과 복귀 시 제거 작업은 별개다.|

ChangeSkill의 세 번째 인자는 0x705F1C8~0x705F1D3에서 저장되고 GetChangeIcon 0x705F320에서 읽힌다. 교체만으로 쿨 공유를 추정하지 않는다. SetSkill은 기존 필드 교체, ModSkill은 증감이다. 두 개 이상이 동시에 등록된 경우 0x70590AD의 마지막 유효 오버라이드 경로를 확인하되 실제 등록 순서가 없으면 임의로 높은 ID를 우선하지 않는다.

ModCoolTime은 0x72F6F17~0x72F6F24에서 현재 DurationMs에 더한다. ModCoolTimeR은 InitialDurationMs(+0x44) 기준이다. 초기 20초, 남은 12초에서 −500이면 10초를 빼서 2초가 된다. 텔레포트의 Campaign 및 trial 조건을 허수아비와 챕터 보스에 강제하지 않는다.

## 교차 확인과 한계

15개 직업의 SkillTable 원본과 18종 대상 작업 130개를 대조했다. CreateProjectile은 비교 기준으로 기존 projectiles와 raw.Operations를 사용한다. [미출시 목록](../src/data/unreleased.json)의 제외 스킬과 겹치는 행은 없다. 불확실한 아이콘 전용 72031·73090은 스킬로 추가하지 않았다. 서버 개방을 확정하는 검사는 아니다.

원본 JSON의 기존 unconfirmed는 이전 조사 시점 기록이다. 이번 확인 범위는 simRules, 남은 쟁점은 simRules.unconfirmed에 기록했다. 앱·축약 스크립트·배포물은 변경하지 않았다.

[hero](hero-combat.md) · [paladin](paladin-combat.md) · [dark-knight](dark-knight-combat.md) · [archmage-il](archmage-il-combat.md) · [archmage-fp](archmage-fp-combat.md) · [bishop](bishop-combat.md) · [bowmaster](bowmaster-combat.md) · [marksman](marksman-combat.md) · [night-lord](night-lord-combat.md) · [shadower](shadower-combat.md) · [captain](captain-combat.md) · [night-walker](night-walker-combat.md) · [wind-breaker](wind-breaker-combat.md) · [flame-wizard](flame-wizard-combat.md) · [soul-master](soul-master-combat.md)
