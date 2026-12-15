# 공유용 계산기 공개 범위 점검

2026-12-14 한국 서비스 기준 · Windows 1.19.0 · 테이블 133. 원본 번들 SHA-256은 [unreleased.json](../src/data/unreleased.json)의 `version`에 있다.

**일반 장비 48행을 공유본에서 제외할 것을 권장한다.** 실제 성장표의 상한을 넘어야 처음 등장하는 보상이다. 향후 출시 여부나 시점은 미확인이다. 유물·동료·스킬·스테이지·PNG에서 같은 수준의 근거가 있는 항목은 찾지 못했다. 빈 배열은 전 항목의 라이브 출시를 보증하지 않는다.

## 판단 기준

- 기준일 이후 시작하는 콘텐츠이거나, 현재 진입할 수 없는 구간에만 획득처가 연결되고 공개 표와도 일치하면 제외 대상으로 삼았다. 과거 이벤트, 보유 가능한 단종품, 캐릭터별 미해금 상태는 유지한다.
- 테이블에 이름만 남거나 직접 참조가 없을 때는 `uncertain`으로 분리했다. 서버 지급, 운영자 설정, 과거 출시 이력은 클라이언트만으로 전부 확인할 수 없다. 검토 항목을 일괄 차단하지 않는다.
- 공개 근거는 12월 14일 [넥슨 NOW 엘리트 몬스터 소환](https://now.nexon.com/service/maplestoryidle?page=89cc5e36-11ed-4799-bf04-d5ec680f2498) API에서 다시 조회한 40개 확률표와 [저장본](now/소환-엘리트_몬스터_소환.md)이다. 등급 40의 마지막 두 항목은 미스틱 하급 0.4%, 중급 0.25%다. [장비 부 옵션 변환 비용 공개 사례](https://m.inven.co.kr/board/mapleidle/6554/791?my=opi&p=1)도 중급까지 다룬다.

## 장비 판정과 검증 방법

`GearGachaLevelTable`과 `GearGachaLevelStepCostTable`의 최고 등급은 모두 40이다. `RewardGroupTable`에서 장비 코드의 양수 확률 보상 그룹을 찾고, 그 그룹을 호출하는 일반·미니언 BOXLEVEL을 역추적했다. 아래 그룹의 부모는 모두 41~50이다. 364개 테이블에서 이 범위의 BOXLEVEL 코드는 보상 그룹 정의 외에는 발견되지 않았다. 별도 `CustomGearTable` 지급 연결도 없다.

| 일반 장비 | 아이템 ID 범위 | 보상 그룹 | 최초 등급 |
|---|---|---|---:|
| 미스틱 상급 | 603001~603008 | GEAR_MYSTIC_TIER3 | 41 |
| 미스틱 최상급 | 604001~604008 | GEAR_MYSTIC_TIER4 | 43 |
| 미스틱+ 하급 | 611001~611008 | GEAR_MYSTICPLUS_TIER1 | 45 |
| 미스틱+ 중급 | 612001~612008 | GEAR_MYSTICPLUS_TIER2 | 47 |
| 미스틱+ 상급 | 613001~613008 | GEAR_MYSTICPLUS_TIER3 | 49 |
| 미스틱+ 최상급 | 614001~614008 | GEAR_MYSTICPLUS_TIER4 | 50 |

각 행은 모자·상의·하의·장갑·망토·어깨장식·벨트·신발 8종이다. `ContentTable`에 50등급 조건이 있다는 사실만으로는 그 등급에 도달할 수 없다. `GearDefuseOptionTable.IsHide`는 자동 분해 옵션에 적용된다. 이미 소환 가능한 레전드리+와 미스틱에도 설정되어 있어 출시 판정에서 제외했다.

## 공유본에 적용할 때

1. `gear`는 문자열이다. `String(item.id)`로 비교한다. `gear-options.items`와 `equipment.gear`는 각각 315 → 267행이다. `icons.gear`의 ID와 `icons.gearCodes`의 대응 코드도 제거한다. 나머지 장비가 같은 PNG 53개를 모두 사용하므로 `images`는 비어 있다.
2. 옵션 자체를 공개한다면 위 여섯 접두사 각각에 주 옵션 01~06, 부 옵션 001~014를 붙인 전용 옵션 120개도 제외한다. 예를 들어 60301~60306과 603001~603014다. `gear-options.options`와 `viper-mp.maxMp.sources.GearOptionTable[].OptionIndex`에 적용한다. 후자에서는 12행이 해당한다. 숫자가 겹치는 잠재·에디셔널의 `Index`는 유지한다.
3. `gear-options.changeCosts`의 Grade6 티어 3·4, Grade6_1 티어 1~4와 일반 장비 선택지의 해당 등급을 숨긴다. `gear-formula.examples`는 gearId로 20개 중 17개를 제외한다. 여정과 마법 부여의 Grade6_1은 독립적인 분류이므로 전역 문자열 치환을 피한다.
4. 원본 JSON이 그대로 배포되면 화면에서 가려도 다운로드할 수 있다. 공유용 파일 생성 시 필터를 적용하고 이 목록·근거 문서도 공유본에서 제외하는 편이 안전하다. 이번 작업은 목록과 문서만 만들었다.

## 나머지 범위

기존 src/data JSON 20개와 public/maple JSON 6개 및 PNG 1,426개를 점검했다. 이미지 경로는 public/maple 기준이며 1,426개 모두 icons 또는 equipment에 경로가 있었다.

| 자료 | 확인 내용 |
|---|---|
| relics, relic-combat, relic-potential | 39종 이름이 [유물 상자](now/소환-유물_상자.md)에 있고 39개 ArtifactCode 모두 양수 보상 그룹에 있다. 장착 스킬 418개는 SkillTable과 대조했다. |
| companions, companion-combat | 69종 이름이 [동료 소환](now/소환-동료_소환.md)에 있고 69개 SupporterCode 모두 양수 보상 그룹에 있다. 스킬 599개는 본문이 있다. |
| equipment, gear-options, gear-formula, icons | 일반 256행 중 48행 제외 권고, 14행 검토. 특수 장비 54행은 CustomGear 연결, 반지 5행은 GameEventGearEnhance 연결이 있다. 무기 465행의 등급·티어 조합은 모두 양수 소환표에 있다. [무기 소환](now/소환-무기_소환.md)은 19등급 이터니티 하급까지 공개했다. |
| chapter-bosses, leveling, leveling-calc, journey, journey-trail | 캠페인과 보스는 50챕터까지, 발자취는 20~50이다. [11월 26일 업데이트 보도](https://m.inven.co.kr/board/mapleidle/6554/819?category=소식)에서 48~50 추가를 확인했다. 일반·시련을 구분했다. 레벨·던전·여정 보상 각 행의 서버 개방 상태는 별도 검증하지 못했다. |
| scrolls, inscriptions, starforce | 주문서 31행은 초기화 포함, 마법 부여 127종은 보상 그룹과 대조했다. [전용 주문서](now/장비_슬롯_강화-주문서_강화_(전용_주문서).md), [주머니](now/아이템-마법_부여_주머니.md), [스타포스](now/장비_슬롯_강화-스타포스.md) 공개 자료를 참고했다. |
| hero-ability, hero-power, viper-combat, viper-mp, viper-mp-calc | 용사의 힘 9단계, 어빌리티 6등급, 생성 가능 직업 16종을 대조했다. 직업 스킬 요구 레벨은 최대 125, 캐릭터 표는 140까지다. 바이퍼·MP·보스 스킬 ID는 모두 SkillTable에 있다. 각 파생 스킬의 실제 발동 여부는 미확인이다. |
| stat-catalog, combat-power-verification, preset-power, stat-window-vs-power | 스탯 사전과 검증 입력·계산 예시를 함께 검색했다. 독립된 신규 콘텐츠를 특정할 근거가 없었다. |

[12월 17일 업데이트 예고 보도](https://m.inven.co.kr/board/mapleidle/6554/834?iskin=mapleidle&my=post)의 아카이럼·목걸이2는 이번 자료에서 대응하는 신규 레이드나 장비 슬롯을 찾지 못했다. leveling의 CYGNUSPENDANT2는 시그너스 이벤트 목걸이 레벨 2다.

## 불확실 목록 읽기

| kind | 수 | 사유 |
|---|---:|---|
| gear | 14 | 노말·레어 어깨장식 8, 노말 벨트 4, 노말 신발 2. 일반 보상 그룹에 없으며 초기·구형 장비 가능성이 있다. |
| gearOption | 237 | 1,420개 중 장비 315행에서 직접 참조하지 않는 옵션이다. 전용 옵션 120개와 겹치지 않는다. |
| skill | 2 | 72031, 73090은 icons.skills 1,278개 중 SkillTable 본문이 없는 두 ID다. |
| item | 3 | PASS_SUMMON_CUBE_1~3의 지급·판매 이력이 불명확하다. |
| image | 8 | 위 두 스킬 PNG, 직접 참조가 불명확한 스프라이트 5개, 패스 공용 이미지 1개다. |

총 264개는 유형별 검토 행 수다. 한 스킬과 그 이미지처럼 같은 내용을 가리킬 수 있다. 업데이트 후에는 소환 상한과 각 보상 그룹의 최초 진입 등급, 특수 지급 경로, 이미지 공유 여부를 다시 확인한다.
