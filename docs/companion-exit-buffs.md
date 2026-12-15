# 메인 동료 퇴장과 플레이어 버프

> 표의 스킬 번호(8113xx)는 바이퍼 **3차**(viper:unique, 공속·크뎀 12%) 것. 4차(viper:legendary)는 811400 소환 공속·크뎀 15%, 811420 스톤, 811440 OnStart 크리티컬로 같은 구조 → 같은 결론 (Claude 확인, companion-combat.json)

클라이언트 1.19.0, 테이블 133. GameAssembly.dll RVA와 IL2CPP 메타데이터, `src/data/companion-combat.json`의 `skills[id].raw.Operations` 및 `stateRows`를 대조했다. 정상 전투 중 메인 동료의 소환 시간 만료를 다룬다.

**퇴장 시 동료의 OnStart 목록에 등록된 스킬이 다른 생존 개체에 건 작업을 시전자와 스킬 번호로 찾아 제거한다.** 전설 바이퍼의 경우 크리티컬 두 효과는 제거되고 스톤과 소환 공속은 자체 만료까지 유지되는 것으로 판단한다. 다른 해제나 덮어쓰기가 없다는 조건이다.

|StateTable 행|스킬과 작업 번호|퇴장 시 판정|근거|
|---|---|---|---|
|SupportViper_SerpentStone|811320.1|유지|Friend 최종 데미지 +15%, 12,000ms. OnStart 없음. 2번은 동료 자신에게 적용|
|SupportViper_Summon|811300.1|유지|Friend 공속 +12%, 지연 100ms, 15,000ms. OnStart 없음. 2번 크리티컬 데미지 +12%는 1번을 Watch|
|SupportViper_CriticalChanceUp|811330.1|제거|OnStart, Friend 크리티컬 확률 +15%, 지연 100ms, 99,999,999ms|
|SupportViper_CriticalPowerUp|811330.2|제거|같은 OnStart 스킬의 Parent 1 대상 크리티컬 데미지 +10%, 99,999,999ms|

네 행 모두 Positive, MaxStack 1, StackRule Override다. 앞 두 행은 Buff=true이고 뒤 두 행에는 Buff가 생략됐다. StateData의 전체 속성에 시전자 소멸 시 제거 플래그는 없다. ShowIconByFiredCreature는 네 행 모두 생략됐다. 이 경로의 삭제 조건에 Buff나 지속시간 비교는 없다.

## 호출 근거

1. SupporterManager.Update에서 현재 시각이 소환 종료 시각을 넘으면(0x7BA5332~0x7BA5336, 엄격한 >) 0x7BA52E5에서 DestroySpawnedSupporter(0x7BA54C0)를 호출한다. 0x7BA5570에서 동료의 OperationController.OnDie를 먼저 호출하고 0x7BA5581에서 BattleCreature.Expire로 넘어간다.
2. OnDie → 0x70498C8 ClearAllAppliedOperation(0x70498F0). 0x70499E8~0x70499F0에서 SkillTriggerManager.GetSkillTriggerInfoList(0x7469C20)에 0x10을 넘긴다. C1Shared.SkillTriggerType의 OnStart 값은 16이다. 조회한 목록이 없으면 반환한다.
3. 0x7049A80에서 전투 개체들을 얻고 0x7049B7A~0x7049B98에서 자신과 사망한 대상을 건너뛴다. 0x7049BF8~0x7049C2B에서 대상의 OperationController.RemoveOperationsOfSkillAndFireCreature(0x704FD80)에 동료 개체 번호와 목록의 스킬 번호를 넘긴다. 일치 작업을 모아 0x705039A에서 RemoveOperation을 호출한다. 별도 StateController.ClearStateByFiredCreature(0x760B430)는 ClearState.OnBegin에서 호출된다(0x705F836).
4. 남은 작업은 대상의 OperationController.UpdateOperations → OperationInfo.UpdateTick(0x704AD33)에서 지속시간을 처리한다(0x704DB02~0x704DB4A). [만료 동료의 참조 유지](combat-share-and-lifetime.md)와 별개로 위 명시적 해제를 먼저 고려한다.

## 계산기 반영 범위

직업 공통 경로다. 추출 표에서 Friend·Ally 대상 스킬의 ModStat 중 TargetType이 Myself가 아니고 DurationMs가 양수인 작업을 세면 OnStart 59건은 모두 99,999,999ms, 나머지 31건은 모두 90,000,000ms 미만이다. 이 집계는 Parent의 실제 대상과 개별 조건을 판정하기 전의 행 수다.

`companionSim.ts`는 현재 FOREVER(90,000,000ms) 이상 효과를 동료 종료 시점에 자른다. 네 효과에 대해 현행 처리 유지가 타당하다. 61.3초에 부여된 스톤은 66초 퇴장 후에도 73.3초까지로 계산한다. 36초 소환의 공속은 기본 지속 기준 51.1초에 이미 끝난다. 향후 짧은 OnStart나 긴 일반 효과가 생기면 작업의 원본 스킬 등록 여부를 보존해 판정하는 편이 정확하다. `addCompBuff`에서 일괄 절단하지 않는다.

인게임·서버 실측, 종료 시각과 같은 틱의 타격 순서, 다른 직업의 간접 발동·개별 해제·Watch 조건별 실제 종료 시각은 미확인이다.
