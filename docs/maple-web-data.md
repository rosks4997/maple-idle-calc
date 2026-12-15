# 바이퍼 계산기 연동 가이드

[로컬 계산기와 이미지 찾기](viper/client/progression.html) · [TypeScript 계산 모듈](../src/engine/growth/scrollJourney.ts) · [확률·비용 테스트](../src/engine/growth/scrollJourney.test.ts)

Windows 클라이언트 **1.19.0**, 테이블 **133**을 2026-12-13에 확인했다. 추출할 때 설치 폴더의 게임 파일을 읽기만 했다. JSON의 `version.bundleSha256`으로 원본 버전을 비교할 수 있다. 예시 화면은 로컬 HTML로 열 수 있고, React 앱에는 새 탭이나 전역 상태를 추가하지 않았다.

## 웹에서 읽기

Vite 개발 서버에서는 다음 파일을 정적 URL로 읽는다. `public`을 URL에 넣지 않는다. 이미지도 같은 출처의 루트 기준 경로다.

| 파일 | 데이터 |
|---|---|
| [icons.json](../public/maple/icons.json) | 앱 ID, 게임 ID, 이름으로 찾는 PNG 주소 |
| [equipment.json](../public/maple/equipment.json) | 장비 315행의 직업·성별 변형과 무기 465행 |
| [scrolls.json](../public/maple/scrolls.json) | 초기화 1종과 강화 주문서 30종, 보너스, 결과별 확률, 비용 |
| [inscriptions.json](../public/maple/inscriptions.json) | 장비 마법 부여 127행의 대상 스탯, 최소·최대, 단계, 성공률, 비용 |
| [journey.json](../public/maple/journey.json) | 여정의 보물 필요 경험치 1~1,000레벨, 4종 × 5단계, 가속 확률 |
| [journey-trail.json](../public/maple/journey-trail.json) | 20~50챕터 발자취 31개, 옵션 651개, 추가 능력치, 재설정·잠금 비용, 상자 축복 확률 |

```ts
// src/tabs/ 아래에서 사용할 때
import { calculateScrollPlan, treasureProgress, treasureBoost } from '../engine/scrollJourney'
import type { MapleIcons, ScrollData, JourneyData } from '../engine/scrollJourney'

async function localData<T>(name: string): Promise<T> {
  const r = await fetch('/maple/' + name + '.json')
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) {
    throw new Error(name + ' 자료를 찾을 수 없습니다.')
  }
  return r.json()
}

const [icons, scrolls, journey] = await Promise.all([
  localData<MapleIcons>('icons'), localData<ScrollData>('scrolls'), localData<JourneyData>('journey'),
])

const result = calculateScrollPlan(scrolls, {
  ids: [10001, 1053, 1053, 1053, 1054, 1053, 1053, 1053, 1053, 10002],
  membership: true, guildLevel: 3, target: 5, stopWhenImpossible: true,
  characterLevel: 115,
})
const gauge = treasureProgress(journey, 1, 90)
const boost = treasureBoost(journey, 1, 90)
```

`guildLevel`은 **주문서 성공률 길드 스킬 레벨** 0~3이다. 해당 스킬의 길드 레벨 조건은 7이다. 이미지 매핑은 앱이 시작될 때 한 번 읽어 공유한다. 파일을 읽을 수 없으면 기존 텍스트와 부위 아이콘을 유지한다.

### 이미지 키

| 예시 | 설명 |
|---|---|
| `icons.companions['viper:legendary']` | `src/data/companions.json`의 `id` 69개. 직업별로 등급 간 동일 이미지 사용 |
| `icons.companionSlots[id]`, `icons.companionArt[id]` | 동료의 가로형 슬롯과 일러스트 |
| `icons.skills['114010']`, `icons.skills['114020']` | 훅 봄버, 피스트 인레이지. 바이퍼 목록 31개 확인 |
| `icons.skillSprites['ICON_QUICKNESS']` | 원본 스프라이트 키. 민첩한 몸놀림은 스킬 ID 9000과 연결 |
| `icons.relics['육각 수정 목걸이']`, `icons.artifacts['402']` | 앱 유물명 39개 및 게임 유물 번호 |
| `icons.parts.Glove`, `icons.parts.Ring2` | 장비 부위 15개. 두 번째 반지는 첫 번째 반지와 같은 그림 |
| `icons.gear['101001']`, `icons.gearCodes.GEAR_10_1_CAP` | 바이퍼 기준 기본 이미지. 개별 장비는 숫자 ID 우선 |
| `icons.weapons.WEAPON_VIPER_1_1` | 무기 코드. 모델 원본은 `equipment.weapons[].modelIcon` |
| `icons.items.MAGIC_SCROLL`, `icons.items.Gold` | 주문의 흔적과 메소 등 재화 |
| `icons.scrolls['1054']`, `icons.inscriptions['10201']` | 주문서, 마법 부여 주문서 |
| `icons.journey['20']` | 20챕터 여정 보스 초상화 |

웹에서 `<img src={icons.companions[c.id]} alt={c.name} loading="lazy" />` 형태로 사용한다. 작은 아이콘은 CSS `object-fit: contain`과 `image-rendering: pixelated`를 쓰고, 큰 동료 일러스트는 기본 보간을 권장한다. 동료 69명은 16개 직업의 초상화를 공유한다. 등급과 각성 효과는 별도 UI로 표현한다.

**매핑 기준과 예외**

- 총 1,426개 RGBA PNG를 추출했다. 전체 스킬 스프라이트는 555개다. 숫자형 스프라이트 이름과 별도 `SkillIconPath` 참조가 같은 파일을 가리킬 수 있다. 동료 소환 스킬의 인물 초상화는 동료 성별을 사용했다.
- 유물 한글명은 [유물 상자 결과](now/소환-유물_상자.md)의 순서를 ID에 연결하고 앱 등급·이름 집합과 그림을 대조한 매핑이다. 한국어 언어 파일에서 이름을 직접 읽지는 않았다.
- 장비의 기본 경로는 `MalePirate`로 잡았다. `equipment.gear[].variants.FemalePirate` 등으로 바꿀 수 있다. 전용 경로가 빈 어깨장식 8개와 벨트 4개는 `fallback=true`이며 부위 아이콘을 사용했다. 서로 다른 그림이 같은 이름인 21개는 원래 사각형이 큰 쪽을 기본 선택하고 `alternateGear`에 나머지를 보관했다. 무기 464개는 아이템 표, 초보자 무기 1개는 모델 번호로 연결했다.
- PNG는 추출 원본으로 제공한다. `public/maple/`과 `docs/viper/client/`는 Git 제외 경로다. 로컬 Vite 빌드에서는 `public` 전체를 결과물에 복사한다. Git 기반 원격 빌드는 이 파일을 가져오지 않는다. 외부 공개 전에 게임 이미지의 사용 범위와 배포할 파일을 확인한다.

## 주문서작

[장비 가이드](official/10-03-장비.md)와 저장된 [주문의 흔적](now/장비_슬롯_강화-주문서_강화_%28주문의_흔적%29.md), [전용 주문서](now/장비_슬롯_강화-주문서_강화_%28전용_주문서%29.md)에서 성공률 조합 609개와 특수 옵션 후보 21개를 대조했다.

- 10칸의 성공률은 `min(1, baseP + slotBonus[slot-1] + membershipBonus + guildBonus[level])`로 계산한다. 멤버십이 없으면 0, 있으면 +2%p다. 5번째 +10%p, 10번째 +20%p, 길드 스킬은 +0~3%p다. 예를 들어 15% 주문서와 모든 보너스를 쓰면 일반 20%, 5번째 30%, 10번째 40%다.
- 초기화는 주문의 흔적 50개다. 저장·불러오기는 각각 `FreeDia` 500이다. 저장·불러오기는 사용자가 선택하는 작업이라 반복 비용에서 제외했다.
- `kind=trace` 13종, `drop` 6종, `raid` 6종, `event` 3종, `slot` 2종, `reset` 1종이다. BRUCE 3종은 코드 기반 임시명이며 현재 획득 가능 여부는 알 수 없다. 35레벨은 표의 `ViewLevel`만 있어 별도 `RequireLevel`을 추가하지 않았다.
- `onlySlots`가 비어 있으면 일반 1~10칸, 알쏭달쏭 10001은 첫 칸, 확신 10002는 마지막 칸에만 허용된다. 성공 후 옵션 수치의 주변확률만 확인했으므로 여러 옵션이 동시 최고치일 확률은 추정하지 않는다.
- `effects`의 `raw` 중 `AttackPower2`는 10으로 나누면 표시 데미지 증폭 %다. 계산 모듈의 결과는 이미 변환된 값이다. `Attack`은 고정 공격력, `MainStat`은 주 스탯, `MaxHp`는 고정 최대 HP이므로 기존 캐릭터에 적용할 때 해당 % 보정과 스탯창 중복 반영에 주의한다.

### 115레벨 주문서 비교

슬롯 보너스만 적용하여 한 종류로 10칸을 끝까지 채운 예다. 초기화 비용은 이 표에 포함하지 않았다.

| ID · 기본 성공률 | 성공 1회 공격력 / HP / 증폭 | 10장 흔적 / 메소 | 평균 성공 수 | 평균 공격력 / 증폭 | 5회 이상 성공 |
|---|---|---|---:|---|---:|
| 1052 · 70% | 800 / 8,000 / 0.3% | 10,000 / 700,000 | 7.3 | 5,840 / 2.19% | 97.29% |
| 1053 · 30% | 1,500 / 15,000 / 0.6% | 14,000 / 850,000 | 3.3 | 4,950 / 1.98% | 20.41% |
| 1054 · 15% | 2,500 / 25,000 / 1.2% | 18,000 / 1,000,000 | 1.8 | 4,500 / 2.16% | 1.97% |

기본 조건에서 평균 공격력과 재료 효율은 70%가 좋다. 보너스가 추가되면 낮은 기본 성공률의 상대적인 이득이 커진다. 서로 다른 주문서를 섞을 때는 성공 횟수 하나만으로 옵션 합이 결정되지 않는다.

| 계산 결과 | 의미 |
|---|---|
| `distribution[k]`, `goalP` | k회 성공 확률, 목표 이상 확률. 단위 0~1 |
| `expectedStats`, `targetStats` | 완주 평균 스탯, 목표 이상 성공한 판의 조건부 평균 스탯 |
| `fullCosts`, `attemptCosts` | 10칸 완주 비용, 조기 중단을 반영한 한 판의 평균 지출 |
| `expectedRuns`, `untilGoal` | 목표까지의 평균 판 수, 실패 판의 초기화까지 포함한 총 재료 기댓값 |

각 시도가 독립이고 실패 시에도 한 칸과 시도 비용을 사용한다고 가정한다. 앞쪽과 뒤쪽의 성공 횟수 분포를 따로 계산해 각 슬롯이 목표 조건에서 성공할 확률을 구한다. `stopWhenImpossible`을 켜면 남은 칸을 모두 성공해도 목표에 닿을 수 없는 시점에 중단한다. 목표를 달성한 판은 남은 칸까지 채운다. 재료가 무제한이고 같은 전략을 반복할 때의 비용이며, 정해진 예산 안에 성공을 보장하지 않는다.

**마법 부여**는 별도 시스템이다. `inscriptions.json`에 50% 81행, 100% 46행이 있다. `optionStep`은 원값이며 중간 수치별 추첨 확률과 반올림을 확인하지 못해 최소·최대만 제공한다. 5·10칸 보너스는 적용하지 않는다.

## 여정의 보물

[성장 가이드](official/10-02-성장.md)와 [NEXON NOW 저장본](now/육성-용사의_여정.md)을 기준으로 보상 수량 20개, 가속 3개, 발자취 651행을 확인했다.

- 여정 버튼의 개방 조건은 20-10이다. 20챕터 미만에서는 보물 경험치를 얻지 못한다. `reqExpByLevel[1]`은 3,456,000이고 2레벨은 4,248,000이다. 인덱스 0은 비워 두었다. 큰 수는 표시용 근삿값이다.
- 누적 한도는 200%이고 100%마다 네 장 중 한 장을 받는다. 1레벨 게이지 150%라면 첫 칸 3,456,000, 두 번째 칸 2,124,000이다. `treasureProgress`는 각 칸의 누적 경험치와 다음 보상까지 남은 경험치를 반환한다.
- 보물 단계별 주문의 흔적은 15,000 / 18,000 / 21,000 / 24,000 / 30,000개다. 카드별 단계는 게임에 표시된 값을 사용한다. 보물 레벨에서 카드 단계를 자동으로 계산하는 규칙은 확인되지 않았다.
- 월요일 0시에 광고 가속 1회가 초기화되며 프리미엄은 광고 사용 후 1회 더 쓸 수 있다. 20%·25%·30% 가속의 확률은 각각 60%·30%·10%다. 한 칸 기준 기대 증가량은 22.5%다. `treasureBoost`는 100%를 넘는 경험치를 다음 칸 기준으로 환산한다. 이미 100% 이상이면 채우고 있는 두 번째 칸을 가속 기준으로 가정한다.
- `JourneyTreasureExpRateTable`의 20~60챕터 원값은 모두 `1e-7`이다. 실제 킬·오프라인 경험치 환산 시점과 절사를 실측하지 않아 시간당 획득량으로 환산하지 않았다. 51~60행은 표의 범위만 나타낸다.

## 재검증과 생성

저장소 루트에서 실행한다. 기존 로컬 스냅샷과 같은 버전의 설치본이 필요하다. 새 패치의 표를 다시 해석하는 도구는 포함하지 않았다.

```powershell
python scripts/export_maple_icons.py
python scripts/build_progression.py
npm test -- src/engine/growth/scrollJourney.test.ts
```

첫 번째 스크립트는 UnityPy로 아틀라스와 `docs/viper/client/progression-source.json`을 연결한다. 두 번째는 표와 저장된 가이드를 대조한 후 공개 폴더용 JSON을 만든다. 원본 데이터가 없는 환경에서도 계산 테스트는 작은 예제로 실행된다. 로컬 HTML 미리보기의 계산 코드와 JSON은 생성 시점의 복사본이다.
