# 챕터 보스 점프와 공격 공백

클라이언트 1.19.0, 테이블 133. 주소는 GameAssembly.dll RVA다. 로컬 추출 표와 정적 함수 분석 기준이며 인게임·서버 대조는 하지 않았다.

**평지 단일 점프는 약 750~800ms로 추정한다. 바이퍼는 공중에서 공격할 수 있다.** 직접 점프하고 공격은 자동에 맡긴다면 `bossJumpMs`의 임시 기본값으로 **400ms**를 제안한다(미확인 가정). 상승 중 자동 예약이 대기하는 시간에 맞춘 값이다. 수동 시전·이미 진행 중인 공격까지 400ms 멈춘다는 뜻은 아니다. 자동 회피 자체도 미확인이므로 완전 방치에는 점프 회피를 기본으로 가정하지 않는다.

## 체공 시간 계산

- `C1Shared.BattleConstant`의 JumpSpeedMms 8300, GravityM −19600, JumpHeightMm 1350. TransformController.Jump 0x7633585~0x7633653은 일반 초기 속도 8300mm/s와 중력 구간 초기값 0을 쓴다. 탑승 속도 재정의, 강제 이동, 중력 잠금, 추가 점프는 제외했다.
- BattleConstant 초기화 0x84FF506·0x84FF514의 기본 전투 틱은 25ms, 캐릭터 틱은 100ms다. IAirMovingContextExtension.UpdateAirInfo 0x7EA0DE3 → AdvanceGravityAndGetAirVelocity 0x7EA1D60 → 0x7EA2E66~0x7EA2F06에서 양수인 캐릭터 틱을 우선 사용한다. 첫 구간과 이후 구간 경계에서 속도에 `trunc(−19600 × 100 / 1000)`을 더한다. 이 함수에서 별도 최대 낙하 속도 제한은 보이지 않았다. 다른 경로의 상한은 미확인이다.
- 위치 계산은 0x762B846 → GetAirMovedOffset 0x7EA2F30·0x7EA3060이다. 기본 100ms 구간마다 중력을 먼저 적용하면 `vₙ = 8300 − 1960n`, `yₙ = yₙ₋₁ + vₙ × 0.1`이다. 출발점 대비 높이는 100ms부터 차례로 634, 1072, 1314, 1360, 1210, 864, 322, −416mm다. 700ms 이후 322 / 7380초를 더하면 약 744ms에 바닥을 통과한다. 25ms마다 착지를 검사하면 750ms, 100ms마다 검사하면 800ms다. 챕터 실전의 검사 주기·착지 보정은 미확인이다. 연속식 `2 × 8300 / 19600 ≈ 847ms`는 첫 구간의 감속을 반영하지 않는다.
- docs/job-timing.json의 15직업과 src/data/viper-combat.json의 바이퍼 111040 모두 EnableDoubleJump가 있다. TransformController.DoubleJump 0x763459D·0x7634637의 기본 옆·위 점프 Y 속도는 각각 4800·11000mm/s다. 두 번째 점프 시점과 방향에 따라 체공이 달라진다. 단일 점프의 직업별 속도 차이는 찾지 못했다.

## 공격 가능 조건

- 로컬 추출본 `docs/viper/client/character.json`의 CreatureTable 11행은 CanUseSkillOnAir=true, BaseAttack.SkillIndex=10000이다. CreatureData.get_CanUseSkillOnAir 0x7FE5460의 +0x200을 CanUseSkill 0x73062EA가 읽는다. 비패시브이며 이 값이 거짓이고 공중이면 CanNotAir로 거절한다. UpdateBaseAttack 0x730119A·0x7301373·0x730147E와 UpdateManualSkill 0x7300680도 이 검사를 쓴다. 다른 직업의 CreatureTable 값은 미확인이다.
- CanUseSkill 0x7306266~0x73062C3은 CanUseIfGround(0x10000)와 CanUseIfAir(0x8000)를 별도로 검사한다. 예를 들어 docs/job-timing.json의 썬콜 43020, 캡틴 122030은 지상 전용이다. 반대로 시전 중 점프를 시작할 때도 Jump 0x76334A3~0x76334CC가 CanMoveWhileUse(4)를 검사한다.
- UpdateReservedSkill 0x73019D9·0x7301B63~0x7301C3E에서 수동 사용은 공중 대기 분기를 건너뛴다. 자동 예약은 공중 Y 속도가 양수면 대기하고, 하강 중에는 조건이 맞으면 0x7301F53에서 UseSkillImmediately로 진행할 수 있다. 위 계산에서 양수 구간은 첫 400ms다. ReserveSkill 0x73067AF가 지연 필드를 −1로 초기화하며 0x7301C06에서 100을 저장해도 그 회차 비교에는 기존 레지스터 값이 쓰인다. AirSkillBlockDelayMs=100을 일괄 가산할 근거는 없다.
- TryManualJump 0x7A54644~0x7A5465B와 HasManualInputInfluence 0x7A54B65~0x7A54B87에는 특정 입력 종류(1)에 300ms 영향 구간이 있다. 상승 시간과 겹칠 수 있다. FinishLanding 0x76363F0과 위 예약 경로에서 일괄 착지 후 공격 지연은 확인되지 않았다. 실제 재개 틱은 미확인이다.

## 회피 방식과 판정

- ManualJump.OnBegin 0x71AB369 → BattlePlayer.TryManualJump 0x7A54605 → TransformController.Jump 경로가 있다. 이동 처리에도 Jump 호출(0x762FC2C·0x762FCCA)이 있다. 보스 경고를 인식해 자동으로 점프·이동하거나 무적을 쓰는 경로는 미확인이다.
- src/data/chapter-bosses.json의 9101010은 피해·기절에 `$CreatureIsGround(TargetCreature) == 1` 조건이 있다. 반면 32-15의 9107210은 patternConditions가 비어 있다. 작업 1은 RectAreaMm=[4000,4000,300,0], QueueDelayMs=[1200]이고 작업 2는 부모 대상에게 2000ms 기절을 건다. BattlePartitionBoard의 IsInRectArea 0x78E68C0은 상하 경계를 포함해 좌표를 비교한다. 상단 300mm가 원자료 기준이며 실제 대상 크기·여유폭 보정과 좌표 확정 시점은 미확인이다. 공중 여부만으로 모든 기절을 피한다고 볼 수 없다.
- 현재 bossCc.ts는 적중 예정 시각부터 공백을 만든다. 실제 점프는 그 전에 시작해야 하므로 400ms는 시점까지 재현하지 못한다. 점프마다 다음 공격이 준비된 시점도 달라진다. 실전 보정에는 점프 시작·정점·착지와 첫 신규 자동 공격 시각을 함께 기록해야 한다.
