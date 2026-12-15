# 바이퍼 시뮬레이터용 길드 전투 자료

Windows 클라이언트 1.19.0, 테이블 133. [결과 JSON](../src/data/guild-content.json)의 version에 번들 해시를 기록했다. [출발 자료](viper/client/guild-combat.json)에 원본 테이블의 조건·작업·위치와 GameAssembly.dll의 계산 경로를 대조했다. 아래 검증값은 정적 분석으로 재계산한 값이다. 라이브 전투 로그와의 일치 여부는 미확인이다.

| JSON 키 | 기본 시간 | 동료 최초 준비 | 첫 적 HP | 방어 / 회피 | 종료·점수 |
|---|---:|---:|---:|---:|---|
| GuildBoss | 50초 | 12초 | 600,000 | 100,000 / 39 | 부활과 시간 연장, 보스 피해 환산 |
| InfernoWolf | 120초 | 6초 | 4,940,000,000 | 30,000 / 140 | 해당 레벨의 보스 1마리 처치 |
| GuildLeague | 35초 | 12초 | 보스 36,000,000 / 쫄 5,400,000 | 보스 10,000 / 85, 쫄 시작 후 1,000 / 105 | 웨이브별 연장, 보스 피해와 쫄 점수 합산 후 환산 |

## 읽는 방법

- 콘텐츠마다 `monsters`, `camps`, `skills[id]`, `dungeonPassiveEffects`, `events`, `guildSkills`가 있다. 토벌전·대항전은 `tierStats`, 현상수배는 `levels`를 조회한다. 최상위 `sharedSkills`, `states`, `macros`, `projectiles`는 공용 조회 자료다. events는 요약이므로 skills와 이중 실행하지 않는다.
- 시간은 ms, 좌표는 mm, 비율은 1,000분율이다. 명중·회피와 고정 방어는 절댓값이다. HP와 점수 상한의 Text 필드는 원자료 정수 문자열이다. JS Number의 안전 정수 범위를 넘는 값은 문자열을 보존한다. 클라이언트 점수 계산은 double이다.
- 원본 SkillTable의 작업 번호는 `operations[].no`다. `tickTimeMs`의 0[1]은 작업 1, 700[2:3]은 700ms의 작업 2~3으로 읽는다. 조건·대상·부모 작업·DelayMs·QueueDelayMs를 보존했다. 초기 쿨은 준비 조건이고, 타이머는 패시브가 붙은 시점 기준이다. 애니메이션과 예약 지연까지 포함한 실제 첫 시전은 미확인이다. null은 원본 필드 생략을 뜻한다.

## 공통 전투 규칙

DungeonTable의 OverrideFamilyIndex → CampFamilyTable.Monster → CreatureStatTable.Stat × MonsterTierTable.StatRatio ÷ 1,000으로 HP·공격·방어·명중·회피를 계산했다. 51개 토벌 티어, 100개 현상수배 레벨, 81개 대항전 티어에서 같은 파생형까지 대조했다. 예를 들어 1064의 첫 HP는 2,000,000 × 300 ÷ 1,000이고 공격은 10 × 300,000 ÷ 1,000 = 3,000이다. 동적 방어 버프와 보호막은 기본 HP·방어에 포함하지 않았다.

**pierceRaw 950은 몬스터 자신의 방어 관통력 95%다.** CreatureStatTable.PiercePower가 공격자에게 적용된다. 바이퍼가 보스를 공격할 때 플레이어 관통력에서 950을 빼면 안 된다. 현상수배 늑대는 해당 필드가 없어 0으로 정리했다. 별도 관통 저항은 미확인이다. [공식 전투 시스템](official/01-전투시스템.md)의 방어 보정은 관통 적용 후 5,000 / (방어 + 6,000)이다. DefencePower와 Defence, ModStatR(Defence)는 구분한다.

| 근거 | 적용 |
|---|---|
| SkillTable 3 | OnStart 자신에게 ImmuneCcBossNoIcon 99,999,999ms. 보스 CC 면역, 대항전 쫄은 해당 없음. StateTable.BossDown은 CC이면서 IgnoreImmune이다. |
| 12 | 1.5초 후부터 1.5초마다 자신에게 AttackPower +10, 최대 1,000중첩. 공격력 Attack과 별개다. 토벌 1064, 대항전 보스, 늑대 1095에 연결된다. |
| 5, DungeonTypeTable | 최초 준비 = 60,000 × SupporterSpawnInitialCoolTimeRatio / 1,000. 200이면 12초, 100이면 6초다. 일반 재소환 기본 쿨 90초, 유지 30초. 초기 비율을 재사용에 다시 곱하지 않는다. 지속·쿨 보정은 [동료 자료](companion-combat.md)를 따른다. |
| DungeonBattleDefineTable | 세 곳 모두 HpPotionRatio와 MpPotionRatio가 1,000으로 회복량 배율은 각각 1이다. MP 기본 쿨 12초, 자동 기본 임계 800 미만. 이 비율은 임계값이나 쿨을 바꾸지 않는다. [MP 계산식과 단계표](viper-mp.md#mp-물약) 참고. |

### 길드 스킬

최상위 guildSkills의 member 166행·mastery 163행은 **습득한 현재 레벨 한 행**을 사용한다. 각 콘텐츠의 enabled/disabled는 던전 조건만 판정했다. 습득·장착·길드 조건과 실제 딜 기여 여부는 별개다. 원본 StatData.EnableDungeonTypes와 SkillTable의 TriggerCondition·EnableCondition을 모두 확인했다.

| 키 | 적용 대상 | 스탯과 레벨별 raw |
|---|---|---|
| member 51 | 세 곳 모두 제외 | 일반 Campaign 전용, DisableInTrial. AttackPower 60 / 120 / 200 |
| member 31·71·101, mastery 41 | 세 곳 모두 제외 | 성장 던전·챕터 보스·월드 보스 한정 |
| mastery 61 / 81 / 82 | 토벌전 | AttackPower 60/120/200, CoolTimeReduceRatio 30/60/100, BuffDurationRatio 60/120/200 |
| mastery 62 | 토벌전 | 10091621~3이 9106491의 행동과 작업 1 지속에 각각 1,000/2,000/3,000ms 추가 |
| member 1001 / 1002 / 1003 | 현상수배 | AttackPower 60/120/200, MaxDamageRatio와 MinDamageRatio 각각 30/60/100 |
| mastery 51 / 1002 / 1004 / 1007 | 현상수배 | AttackPower 60/120/200, 이동 속도 비율·PiercePower·SupporterDurationRatio 각각 30/60/100 |
| mastery 2001 | 현상수배 | FinalDamage 10 × 레벨, 1~100레벨. member 2001은 해금에 늑대 실적이 필요하고 효과는 공통 AttackPower다. |
| member 41, mastery 91·1006 | 공통 보스 대상 | AttackPowerToBoss 10/30/50, 30/60/100, 30/60/100 |
| 노블레스 21개 | 세 곳 모두 제외 | ExpressionMacroTable.ExcludeGuildContent |

스탯 입력에 member 51이 이미 포함된 경우에만 해당 raw를 한 번 뺀다. 예를 들어 3레벨이면 데미지 표시에서 20%p 차감한다. 보스 프리셋에 이미 빠져 있으면 그대로 둔다. 대항전 전용 길드 데미지 행은 두 스킬 테이블에서 찾지 못했다. 대항전의 별도 보너스는 9600013과 9600011에 있다.

## 점수 환산

BossScoreCalculationTable의 Sqrt → root, Ratio → ratio, Step.Value 두 원소 → 가수 × 10^지수다. **limit은 누적 점수의 경계**다. 초과한 점수만 피해량으로 역산한다. 대항전도 같은 함수에 자체 19개 경계를 사용한다.

```js
function score(source, steps) {
  let remaining = source, base = 0
  for (const { root, ratio, limit } of steps) {
    const value = base + ratio * Math.pow(remaining, 1 / root)
    if (limit == null || value <= limit) return value
    remaining = Math.pow((value - limit) / ratio, root)
    base = limit
  }
  return base
}
```

두 표 모두 root와 ratio가 양수이고 마지막 limit은 null이다. 네이티브는 극소 초과분에 IsApproximatelyZeroExt를 검사한다. 위 예시는 그 허용 오차를 생략했다. 아래 소수 6자리는 검증용 반올림이다.

| 콘텐츠 | 원값 | 환산 점수 |
|---|---:|---:|
| 토벌 | 1,000,000 | 284,803.586844 |
| 토벌 | 10,000,000 | 1,710,140.211925 |
| 토벌 | 1,000,000,000 | 37,348,160.302526 |
| 대항 | 5,400,000 | 193,456.946305 |
| 대항 | 41,400,000 | 769,782.569138 |

토벌 피해 1천만은 첫 후보가 2,310,129.700083이다. 첫 경계 1백만을 빼고 1.1제곱한 5,358,530.675548을 다음 단계에 넘긴다. JSON의 scoreChecks에는 중간 계산이 있다.

## 길드 토벌전 · 5001

- 기본 50초, 던전 패시브 없음. 1064는 유한 HP이며 DungeonTable.ReviveBossCount 9,999,999, ReviveHpRatio 1,000이다. 실전에서는 반복 부활하는 피해량 경쟁이다. GuildBossLevelTable 1~10의 CampFamilyIndex는 모두 1이다.
- 9106490 OnDie는 기존 Arcanus_TierUp이 10 미만이면 5초를 더한다. 첫 10회가 조건을 충족하면 총 100초다. 50 미만이면 SetMonsterTier 작업으로 3100001~3100051을 진행한다. BossDown이 없으면 1.3초 피해 면역이다.
- 기존 중첩 9에서 1064이면 ChangeCreatureIndex 1065가 실행된다. 정상적으로 매 처치 1중첩이면 **10번째 처치**다. 3101002는 noAutoSpawn이며 별도 공격 대상이나 두 번째 HP를 동시에 생성하지 않는다. 기존 개체의 보스 판정이 유지되므로 변신 뒤에도 보스 데미지를 적용한다.
- 9106400은 1.2초 틱, 행동 2초. 후속 9106410은 최초 최소 4초, 쿨 7초, 9106411~15의 FireRatio가 각각 1이다. 9106419 적중 시 FinalDamage −100, 15초, 최대 5중첩이다. 매 쿨마다 적중한다고 가정하지 않는다.
- 사망 시 9106420, 다운 후 9106421이 자신에게 Defence 비율 +50씩 부여한다. Arcanus_DefenceUp 상한은 99다. 9106492는 38초마다 투사체를 만들고 9106493을 통해 9106491을 호출한다. 다운은 기본 8초, DefencePower −500이다. 다운 중 9106494의 장판도 남는다. 별도 일반 회복·보호막 작업은 확인되지 않았다.

## 길드 현상수배 · 22001

100개 던전 모두 KillBoss 1, 120초다. **5의 배수 레벨에는 1095, 나머지에는 1094가 한 마리만 등장한다.** 1095만 공용 12가 추가된다. 9700099는 플레이어에게 시작 3초 Revive_Immortal을 부여한다. 늑대의 무적 시간으로 처리하지 않는다.

| 효과 | 발동·수치 |
|---|---|
| 9109332 | 0.5초부터 검사, 최초 1회 늑대에 SupporterWeakness +1,000 |
| 9109330 | 0.5초 간격, HpRatio < 500에서 1회. Defence +150%, Attack +30%, SupporterWeakness +1,500. 정확히 50%에서는 미발동 |
| 9109340 → 9109341 | 첫 2초, 이후 35초 간격으로 100초간 유지. 지연이 없으면 2·37·72초에 쌍으로 생성, 투사체 수명 20초. 한 쌍에서 하나 선택 |
| 9109312 → 9109311 | 기절 구슬. 8초간 BossDown, 웨이브 순서대로 DefencePower −2,000 / −1,000 / −500 |
| 9109313 | 동료 강화 구슬. 이후 소환 동료에 SupporterDamage +1,000, 최대 10중첩 |
| 9109310 / 15 | 충격파 최초 준비 11~13초, 쿨 25초, 예약 2초. 적중 시 FinalDamage −200, 10초 |
| 9109350 / 55 | 연속 공격 최초 5~7초, 쿨 12초. 적중 시 이동 속도 비율 −300, 4초 |
| 9109360 / 65, 9109361 / 66 | 일반 낙하는 1.5~2.5초, 추적 낙하는 7~12초 범위에서 간격을 뽑는다. 예약 1.6초. 후자 적중 시 FinalDamage −100, 5초 |

1단계 절반 미만에서는 방어 30,000 → 75,000, 공격 106,000 → 137,800이다. 레벨별 두 값은 levels에 미리 계산했다.

**동료는 메인 → 왼쪽 서브 1 → 서브 2 순으로 직접 전투에 참여한다.** 성공한 소환 시각에 35초를 더해 다음 슬롯을 준비한다. 보정·지연이 없으면 6·41·76초이고 메인을 10초에 불렀다면 10·45·80초다. 한 번에 세 명을 생성하지 않는다. 유지 시간과 공격은 [동료별 스킬](../src/data/companion-combat.json)을 연결한다.

14챕터 보스 클리어와 길드 가입 후 도전한다. 선택 레벨은 min(100, max(0, 개인 최고 클리어 단계) + 1)이고 CanEnter는 그 값과 같은지 검사한다. clearScore는 최초 클리어 실적이다. 1~5단계 합은 610, 100단계 단독 7,700, 1~100 합은 271,610이다. 매주 일요일 00시 길드 순위를 정산하고 개인 단계·실적은 유지한다. [공식 가이드 저장본](official/10-08-콘텐츠.md#길드-현상수배)과 [11월 5일 패치노트 전재](https://www.inven.co.kr/board/mapleidle/6554/772?my=post)를 대조했다.

## 길드 대항전 · 5002

최초 보스는 0ms, 쫄 6마리는 100ms에 등장한다. 기본 35초, KillBoss 조건은 99,999,999다. 위치는 각 웨이브에서 반복된다.

| 역할 | KillCount % 3이 0 / 1 / 2일 때 ID | 위치 (x, y) mm |
|---|---|---|
| 드래곤 워로드 | 6001 / 6011 / 6021 | (1570, −7000) |
| 지상 2 | 6003 / 6013 / 6023 | (−2930, −7000), (6070, −7000) |
| 공중 4 | 6002 / 6012 / 6022 | (−3930, −5500), (7070, −5500), (−1430, −4800), (4570, −4800) |

1. 9600001이 100ms마다 플레이어 BattleTimer를 쌓는다. 9600013은 매 피해 계산에서 명중 우위에 따라 FinalDamage raw = min(150, max(0, 명중 − 대상 회피) × 5)를 부여한다. 명중 115이면 첫 보스 +150, 첫 쫄 초기 +50이다.
2. 쫄 9600010은 300ms 타깃 불가, 이후 최대 HP 30% 보호막, Defence −9,000, AvoidChance +20이다. 9600012는 800ms마다 −2씩 10회 진행한다. +20은 감시 조건이 있어 종료 순간 최종 회피는 미확인이다. 20초가 지나면 RemoveCreature가 실행된다.
3. 보스 9600006은 시작부터 타깃 불가다. 9600007이 300ms마다 아군 수가 자신만 남았는지 검사하고 타깃 불가 해제와 최대 HP 60% 보호막 생성을 함께 수행한다. 9600008은 300ms마다 보호막 소멸을 검사해 6초간 BossDown, DefencePower −300을 부여한다. 첫 쫄 보호막은 각 1,620,000, 보스는 21,600,000이다.
4. 쫄 사망 9600011은 적에게 AttackPowerToBoss +25, 상한 9,999중첩이다. 보스 9600009의 OnHit 조건은 9600100 이외의 공격과 대상 중첩 > 1이다. 감소식은 −(중첩 / 20 + 1)이다.
5. 보스 9600120은 최초 최소 6초, 쿨 8초, 예약 2초, 적중 시 명중 −5가 5초간 적용된다. 9600111~113은 최초 최소 8초, 쿨 25초이며 각각 이동 속도 −80% 5초, Weakness −200 10초, 화상 10초와 타격별 3초 기절이 있다. 각 작업의 부모 타격을 확인한다.
6. 보스 사망 9600002 → 9600003은 min(20,000, BattleTimer × 100)ms를 **처치마다** 더하고 타이머를 비운다. 100ms 지연으로 KillCount가 붙고 9600000이 1초 후 9600004·5로 7개 캠프를 호출한다. 명목상 다음 웨이브는 사망 후 1.1초다. 9600014가 기본 티어 + KillCount를 적용하며 중첩 상한은 80이다.

**점수 원값 = BossDamageMeter + KillScore**다. 쫄은 사망 처리 시 #GuildLeagueMinionScore = MaxHp − Hp를 더한다. 20초 제거도 SetDied를 거쳐 사망 처리 직전 HP로 평가한다. 예를 들어 첫 쫄 HP가 2,000,000 남았다면 3,400,000이다. 보호막만 깎으면 이 식은 0이다. 보스 피해와 합친 후 한 번 환산한다.

### 바이퍼 대상 분배

SkillUtil.FindSkillTargetCreatures는 범위 후보, 적대·생존·상태 조건, 정렬기와 대상 수 제한을 사용한다. 쫄이 살아 있는 동안 보스는 타깃 후보에서 빼고, 타격 시점의 위치·방향·상태로 판정한다. `viperTargeting`은 원본의 시전 범위와 각 타격 영역을 분리했다. 아래 값은 마스터리·대상 수 보정 전이다.

| 스킬 | RectAreaMm 원문 순서 | 최대 대상과 타수 |
|---|---|---|
| 훅 봄버 114010 | 4800,500,2200,900 | 최대 6대상 × 5타 |
| 피스트 인레이지 114020 | 3800,500,1800,600 | 최대 4대상 × 3타. 부모 타격 대상이 보스일 때 200ms 후 2타 추가 |
| 전함 노틸러스 114030 | 4500,4500,3600,2200 | 최대 15대상 × 5타, 예약 2초 |
| 씨 서펜트 112032 | 4400,300,1400,200 | 최대 5대상 × 2타, 지연 400ms |

## 함수 근거와 미확인 사항

| GameAssembly.dll RVA | 확인한 경로 |
|---|---|
| 0x7BB2E80 → 0x7BB3A90 → 0x7BB4150 | BossScoreCalculator 진입, DungeonFlag별 원값 합산, 단계 환산. 0x7BB53B0은 Step 값 복원 |
| 0x7BB447A / 0x7BB44AF / 0x7BB4514 | 1/root 거듭제곱, 누적 경계 비교, 초과분 역산 |
| 0x74B29A9 → 0x74B29C2 → 0x7799500 | IsBoss 확인 후 IncTotalBossDamagedAmount |
| 0x71B3530 → 0x71B3635 → 0x6EF2520 | RemoveCreature.OnBegin → BattleCreature.SetDied |
| 0x6EF2637 → 0x6EF2C90 → 0x7799520 | CheckContentKillScore가 식을 평가해 IncTotalKillScoreAmount로 전달 |
| 0x7FEA080 / 0x7BA499C / 0x7BA4A86 | 초기 쿨 비율 필드 +0x34, 비율 곱과 1,000 분율 적용 |
| 0x7BA3F30 / 0x7BA5B20 / 0x7BA640E~0x7BA6423 | 순차 슬롯 초기화, 실제 소환, 슬롯 증가 및 다음 준비 시각 저장 |
| 0x7E45170 / 0x7E45250 / 0x7E454E0 | 현상수배 선택 단계·진입 조건·결과 반영. 0x7E45617에서 CurrentScore에 지급 실적을 더함 |
| 0x7462770 / 0x800A470 | SkillUtil.FindSkillTargetCreatures, SkillTargetSorterFactory.Create |
| 0x7A58360 / 0x7A58740 | 물약 적용과 회복량 계산 |

## 후속 검증 · 피해와 대상 선택

아래 RVA는 같은 빌드의 GameAssembly.dll 기준이다. 필드 이름과 enum은 global-metadata.dat v31과 대조했다. 예시는 각 변수의 효과만 분리한 계산이며 서버 실측은 미확인이다.

### 보호막·초과 피해와 토벌전 변신

**보스 피해 미터에는 보호막 흡수량과 남은 HP를 초과한 피해까지 들어간다.** 이미 피해 판정을 통과한 1회분이 기준이다. 무적·회피·타깃 불가로 피해 자체가 성립하지 않은 타격을 미리 가산하지 않는다.

| 판정 예 | 보스 미터 증가 | 쫄 KillScore |
|---|---:|---|
| 피해 100, 보호막 150 | 100 | HP가 그대로면 이 타격의 기여 0 |
| 피해 100, 보호막 60, 남은 HP 20 | 100 | 처치 시 MaxHp − Hp를 한 번 평가 |

0x74B1D23에서 산출 피해 xmm6을 별도 작업값에 복사한다. 0x74B1DC8 → 0x74B554B → DamageShield.ApplyShield(0x74733F0)는 복사본을 깎는다. 0x74B1DE4~0x74B1DF2에서 잔여 피해로 HP를 계산한다. 미터는 0x74B2807에서 양수 여부를 검사하고 0x74B29A9의 IsBoss를 거쳐 0x74B29BB~0x74B29C2에서 보존된 xmm6을 전달한다. 이 값을 다시 보호막 피해와 합치면 이중 계산된다.

변신의 ChangeCreatureIndex.OnBegin(0x705EC80)은 0x705EDA6에서 BattleCreature.AddCreatureIndexChanger(0x6EF3900)를 부른다. 변경자는 +0x1C0에 기록된다. BattleCreature.get_IsBoss(0x6EECCF0)는 명시적 override(+0x1B2/+0x1B3)가 있으면 그 값을 쓰고, 없으면 기존 캠프와 MonsterFamilyNo(+0x15C)의 CampMonsterData.IsBoss(+0x2C, 0x7FDDEA0)를 읽는다. 변신은 해당 슬롯과 override를 바꾸지 않는다. 0x74AAA12~0x74AAA38의 선택식은 45 XOR IsBoss다. 참이면 44(AttackPowerToBoss), 거짓이면 45(AttackPowerExcludeBoss)다. 별도 3101002의 false를 기존 3101001에 덮어쓰지 않는다.

치명타 여부와 무관하게 HP가 소진되는 타격에서는 다음 순서를 구분한다.

1. 0x74B24BB~0x74B25D0에서 던전 부활 한도와 사용 횟수를 비교한다. 남았으면 0x74B256B에서 당시 MaxHp를 조회해 ReviveHpRatio / 1,000을 곱하고 횟수를 증가시킨다. 0x74B2601에서 HP 쓰기 경로로 전달한다.
2. 9106490의 원본 작업 순서는 크기 변경 → 조건부 변신 → BossDown이 없을 때 1,300ms 피해 면역 → 9106420 호출 → 시간 연장 → 조건부 크기 초기화 → 티어 변경이다. SetMonsterTier.OnBegin(0x71B48B0)은 0x71B4992에서 티어를 등록하고 0x71B49B4에서 스탯을 재계산한다.
3. 이 순서로 확인되는 것은 부활 HP 산출 시점과 스킬 작업 순서다. 티어 변경 직후 HP가 새 최대치로 다시 채워지는지, 같은 틱의 후속 타격이 무적에 막히는지는 미확인이다.

### DefencePower와 동료 배율

각 스탯의 최종 raw를 넣는다. 아래 식은 해당 요소만 분리했으며 다른 약점·속성·피해 감소와 중간 정수화는 생략했다.

```text
방어 보정 = 5000 / (관통 적용 후 Defence + 6000)
다운 배율 = (1000 − 대상 DefencePower) / 1000
동료 전용 배율 = (1 + 공격 동료 SupporterDamage / 1000)
               × (1 + 대상 SupporterWeakness / 1000)
```

0x74A9813~0x74A983A에서 방어 보정을 계산한다. 0x74AA40F에서 DefencePower(10)를 읽고 0x74AA431에서 부호를 뒤집어 0x74AA43D에서 별도로 곱한다. StatUtil.MultStat(0x7601F80)의 동작은 기존 값 × (1,000 + raw) / 1,000이다. 방어 적용 전 72,000, 관통 후 방어 30,000이면 10,000이 되고 토벌 다운 −500으로 **15,000**이 된다. 늑대의 −2,000 / −1,000 / −500은 각각 ×3 / ×2 / ×1.5다. 대항전 −300은 ×1.3이다.

동료 판정은 +0x1B0(0x6EECF80)을 사용한다. 일반 Weakness(24)의 처리와 별개로 0x74A9D1C~0x74A9D5B에서 대상 SupporterWeakness(118)를 곱한다. 0x74AA773~0x74AA867에서 동료 공격자의 SupporterDamage(119)를 읽고 0x74ABBF0에서 곱한다. FinalDamage(80)는 0x74AE0EE~0x74AE11F의 별도 배율이다. 같은 스탯의 +1,000과 +1,500은 합쳐서 +2,500이다. raw 1,000은 +100%다.

| 늑대 상태 | 강화 구슬 없음 | 1개 | 2개 |
|---|---:|---:|---:|
| 9109332 적용 후 | ×2 | ×4 | ×6 |
| 9109330까지 적용 후 | ×3.5 | ×7 | ×10.5 |

예를 들어 방어 보정 후 1,000, 일반 받는 피해 증가 15%, 최종 데미지 20%, 늑대 절반 미만, 구슬 1개를 적용받은 동료라면 1,000 × 1.15 × 1.2 × 3.5 × 2 = **9,660**이다. 절반 미만 방어 상승은 따로 반영한다. 구슬은 이후 소환분에 적용하고 이미 소환된 동료에 대한 실시간 갱신은 미확인이다.

### 시전 대상과 다수 타격

일반 Enemy 직사각형 스킬에서 도발·별도 타깃 지정이 없을 때의 기준이다. 좌표 차이는 검색 중심과 크기 보정을 거친 후보 위치 사이의 mm 값이다.

| 단계 | 우선순위 |
|---|---|
| 시전 대상 | Enemy의 SkillTargetFilterAttribute는 RandomSelect=false, Tauntable=true, MaxPositionScoreSkillTargetSorter다. 점수 = −(abs(dx) + trunc(abs(dy) × 1.25)). 큰 점수 우선 |
| 직사각형 광역 작업 | 사망·타깃 불가 후보를 제거하고 −(abs(dx) + abs(dy))가 큰 순서로 보정된 MaxHitCount까지 남긴다. 별도 보스 우선 규칙은 발견되지 않았다. |

예를 들어 둘 다 범위 안인 A(1100, 0)와 B(0, 1000)가 있으면 시전은 A, 광역 작업에서 1명만 남길 때는 B가 먼저다. 첫 시전 대상에게만 모든 타격을 몰아주지 않는다. 피스트 인레이지의 Parent 추가타는 보스 조건을 별도로 통과해야 한다.

근거는 SkillTargetType.Enemy 속성의 타입 인덱스 0xE6A4, 0x7463098의 가중치 플래그 1, GetNearScore(0x78E3D30), 0x7463334의 정렬기 생성과 0x800B140·0x800B190의 비교다. QueuedOperationQueue.FireOperationToTarget은 0x72FB583에서 플래그 0을 전달하고 0x72FB6E0~0x72FB70A에서 사망·타깃 가능·근접 수를 거른다. FilterCreaturesByNearCount(0x7464B30)는 0x7464C9C에서 엄격한 대소 비교를 한다. 동점의 최초 열거 순서는 미확인이다.

## 후속 검증 · 길드 스탯과 지속시간

**일반 사냥의 캐릭터 정보 패널에는 보유 중인 노블레스 OnStart 효과가 활성화된 동안 반영된다.** ChangeGuildNoblesseSkillBuffInfo.CreateBuffInfo(0x6C4A800)는 0x6C4A94E에서 선택된 SkillIndex를 런타임 레벨 1로 등록한다. 게임의 표시 레벨은 GuildNoblesseSkillTable.GuildSkillInfo.Level이다. 각 SkillTable 행의 #ExcludeGuildContent는 Campaign에서는 참, 세 길드 콘텐츠에서는 거짓이다. ModStatBase.OnBegin(0x71AFE70)과 최종 스탯 캐시(0x74BA7F2 → 0x74BA855 → 0x73162BA)를 거친다. [현재 정보 창과 예상 능력치의 차이](stat-window-vs-power.md#추가-검증--현재-정보-패널과--상세)를 구분한다.

| 효과 | 스킬 ID 순서 | 화면 레벨 | 화면 효과 |
|---|---|---|---|
| 데미지 | 10092011 / 13 / 15 | 1 / 3 / 5 | 2 / 6 / 10% |
| 보스 몬스터 데미지 | 10092021~25 | 1~5 | 2 / 4 / 6 / 8 / 10% |
| 방어 관통력 | 10092031~35 | 1~5 | 2 / 4 / 6 / 8 / 10% |
| 최종 데미지 | 10092041~43 | 1~3 | 3 / 6 / 10% |
| 일반 몬스터 데미지 | 10092051~55 | 1~5 | 2 / 4 / 6 / 8 / 10% |

10092012·14는 SkillTable에 있지만 지급표에서 연결을 찾지 못했다. 21개는 선택 가능한 레벨 행이며 모두 합산하지 않는다. JSON의 excludedNoblesse에 지급 인덱스와 설명 키를 보존했다. 화면 효과는 설명상의 수치다. 현재 패널에서 역산할 때 합산 스탯은 해당분만 빼고 최종 데미지는 (1 + 표시값) / (1 + 해당 효과) − 1, 관통은 (표시값 − 해당 효과) / (1 − 해당 효과)를 쓴다. 이 식의 단위는 1 = 100%이며 반올림·상한 때문에 원래 값 복원에는 오차가 생긴다. 보스 프리셋 예상값에 일괄 차감하지 않는다.

| 마스터리 | 적용 및 예시 |
|---|---|
| 81 | CoolTimeReduceRatio는 체감 누적이다. 0x72F3C7F~0x72F3C9D에서 최종 비율을 음수로 적용한 뒤 0x72F3D5F~0x72F3DE6에서 고정 CoolTimeReduce를 ApplyReduceCoolTime(0x72F45C0)에 전달한다. 피스트 16초에 기존 20%와 3레벨 10%를 합치면 28%다. 11.52초에서 고정 1초를 빼면 10.52초다. 고정 감소로 7초 아래에 진입하는 부분은 절반 효율이고 고정 감소만으로 4초 아래로 내리지 않는다. |
| 82 | StateTable.Buff가 참인 상태에 기존 BuffDurationRatio와 합산한다. 0x760449C~0x76044DE에서 raw를 읽고 0x705A6F1~0x705A84C에서 지속시간을 계산한다. 다른 수정자가 없을 때 15초 윈드 부스터에 기존 10%와 3레벨 20%면 19.5초다. 바이퍼지션과 TimeLeap 버프도 해당한다. AssaultMode와 BossDown은 이 플래그가 없다. |
| 1007 | 현상수배의 SupporterDurationRatio에 합산한다. 0x7BA6316~0x7BA634A에서 소환 기본 지속시간을 보정한다. 기존 10%와 3레벨 10%면 30초 → 36초다. 순차 소환 35초 쿨은 그대로다. |
| 62 | 10091621~23의 토벌 조건 검사 후 9106491의 행동과 작업 1을 각각 같은 양만큼 늘린다. 두 변경을 더해서 2배 연장하지 않는다. 미습득부터 3레벨까지 8 / 9 / 10 / 11초다. |

## 후속 검증 · 투사체와 패턴

9106492의 38초는 **자동 생성 주기**다. SkillTriggerManager.TriggerSkill(0x7468860)은 0x7468A8F에서 BattleField.GetMainTimeMs를 읽는다. TriggerTimeMs 앞 두 값은 0x7468B64·0x7468BE6에서 읽어 0x7468C6B의 NextIntExt에 넣는 간격 범위다. 세 번째 즉시 발동 인자가 없는 경우 최초 평가 시각과 틱 보정을 사용한다(0x7468C79~0x7468CE6, 0x74690A2~0x7469111). 이후에는 이전 예약 시각에 간격을 더한다. 시작 패시브가 정상적으로 유지되면 전투 약 38초·76초에 생성된다. 처치나 직전 줍기 시점에 38초를 더하지 않는다.

생성 후보는 x가 3,600 또는 −4,800, y가 1,400 / 2,450 / 3,500인 여섯 오프셋이다. 투사체 9106492는 반경 300mm, 100ms 간격 검사, 최대 발사 1회다. ProjectileInfo.UpdateProjectileTicked(0x7A61F90)는 0x7A626E1~0x7A62847에서 범위·적대·생존·타깃 가능 후보를 검사한다. 적격 대상이 범위에 들어와야 9106493 → 9106491이 이어진다. 별도 공격이나 줍기 버튼 조건은 없다. 생성과 동시에 다운을 예약하지 않는다.

| 패턴 | 판정과 시뮬 처리 |
|---|---|
| 토벌 9106411~15·9106494 | 각 작업 오프셋의 RectAreaMm [700,700,5000,0,Down], 작업별 지연 후 500ms 동안 100ms 간격 검사. 9106419 피해 작업의 Parent에 최종 데미지 −100이 연결된다. |
| 늑대 9109310·15 | 시전자 기준 AreaOffsetMm [0,1750,2375], 반경 3,750mm, 기본 예약 2초. SyncQueueDelayBySkillSpeed와 CancelReserve 적용 대상이다. |
| 늑대 9109361·66 | FiredTargetPlatform 기준 반경 800mm, 예약 1.6초. 위치를 벗어나는 경우와 명중·회피 판정을 구분한다. |

GetDamage(0x71A8DC0)와 GetDamageR(0x71A9960)은 피해 경로를 공유한다. 0x74AD377~0x74AD38A에서 HitChance(66)와 AvoidChance(67)를 비교하는 경로가 있고 StateController.CheckDebuffAvoid(0x7609B40)는 별도다. 범위에 들어왔다고 디버프를 확정하지 않는다. 위치 로그가 없으면 미피격·피격 시나리오를 나눠 비교한다.

**미확인** 항목은 JSON의 unconfirmed에 모았다. 특히 서버 표시 반올림, 부활 후 새 티어 HP 반영 틱, 투사체의 동료 단독 접촉, MISS 후 Parent 디버프, 쫄 강제 제거 시 9600011 수혜자와 80중첩 이후 재생성은 별도 실측이 필요하다.
