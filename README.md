# maple-idle-calc

메이플키우기 비공식 스펙 계산기. 챕터 보스·길드 토벌전·현상수배를 스킬 프리셋 그대로 시뮬해서, 클리어 여부와 "무엇을 올리면 얼마나 좋아지는지"를 계산합니다.

- 사이트: https://maple-idle-calc.pages.dev
- 넥슨·메이플키우기와 관계없는 개인 제작물입니다. 수치는 클라이언트 자료를 해석한 것이라 게임과 다를 수 있습니다.
- 인게임 대조로 맞춘 직업은 **바이퍼**뿐이고, 나머지 15직업은 자료 해석 결과(화면에 '검증 전' 표시)입니다. 다른 직업 검증·보정 기여를 환영합니다 → [CONTRIBUTING.md](CONTRIBUTING.md)

## 할 수 있는 것

- **보스**: 챕터 보스 50곳·토벌전·현상수배·허수아비 딜 시뮬 (보호막·회복·보스 버프, 동료 소환, 유물, MP), 남는 HP / 클리어 시간(오차 범위·70초 경계 스킬), 초별 딜·스킬 시퀀스 타임라인, 스킬 배치·동료·유물·소환 시점 추천
- **성장 효율**: 장비 잠재·마법 부여·옵션 변환·주문서·스타포스, 어빌리티, 용사의 힘, 스킬 레벨 — 한 줄·한 번 올렸을 때 보스 딜 증가율로 순위
- **캐릭터**: 스탯 프리셋(콘텐츠별), 스탯 창 값 입력, 인게임 전투력 계산, 레벨업 계산기

저장은 브라우저(localStorage)에만 합니다. 백업 칸에서 내보내기·불러오기로 기기를 옮깁니다.

## 로컬 실행

Node 22 이상.

```sh
npm ci
npm run dev          # 개발 서버
npm test             # vitest
npm run lint         # oxlint
npm run build:share  # 공유판 빌드 (사이트와 같은 것, dist-share/)
```

게임 이미지(`public/maple/`)와 주문서 자료(`maple/scrolls.json`)는 저장소에 없습니다. 로컬에서는 아이콘 없이 보이고 주문서 화면은 비어 있지만 계산에는 영향이 없습니다.

## 구조

| 위치 | 내용 |
|---|---|
| `src/app/` | 화면 틀: 메뉴·도움말·단계별 입력·내 세팅, 공용 UI (`ui.tsx`) |
| `src/state/` | 저장 자료 (`store.ts` 프리셋), NAS 동기화 |
| `src/calc/` | 화면 입력 → 시뮬 입력·옵션 가치 (`worth.ts`), 무거운 계산 워커 (`calc.ts`·`useCalc.ts`) |
| `src/engine/sim/` | 보스전 시뮬 (UI 없음). `sim.ts` 공통 엔진, `jobSim.ts` 직업 자료 해석, `damage.ts` 1타 피해 공식, `companionSim.ts` 동료 |
| `src/engine/sim/jobs/` | 직업별 동작 (파일 이름 = 직업 id). `viper.ts`는 손으로 맞춘 것, 나머지는 자료 해석 그대로에서 시작 |
| `src/engine/growth/` | 성장 계산: 장비·잠재·주문서·어빌리티·레벨업·유물·길드·전투력 |
| `src/tabs/` | 화면 (boss·setup·gear·growth 묶음) |
| `src/data/` | 클라이언트 추출 자료 (1.19.0, 테이블 133) |
| `docs/` | 자료 근거·규칙 문서 → [docs/README.md](docs/README.md) |

AI 에이전트(Claude Code, Codex 등)로 작업한다면 [AGENTS.md](AGENTS.md)를 먼저 읽게 하세요.

## 라이선스

코드는 [MIT](LICENSE). 게임 이름·스킬 이름·수치 등 게임 자료의 권리는 넥슨에 있습니다.
