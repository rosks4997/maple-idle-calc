# 문서 목록

대부분 Windows 클라이언트 **1.19.0 · 테이블 133**에서 확인한 자료와 규칙입니다. 문서마다 "확정(자료·코드 근거)"과 "추정·미확인"을 구분해 둡니다. 숫자는 같은 이름의 `src/data/*.json`에 있습니다.

공개 저장소에는 원문을 옮겨 온 자료(`docs/now`, `docs/official`)와 일부 원자료(`docs/viper/client`)가 빠져 있어서, 그쪽을 가리키는 링크는 열리지 않습니다.

## 전투 공식·스탯

- [calc-notes.md](calc-notes.md) — 계산기용 핵심 공식 정리 (피해 공식, 명중·회피, 스탯 누적 방식)
- [stat-catalog.md](stat-catalog.md) — 스탯 코드 목록
- [combat-power-verification.md](combat-power-verification.md) — 인게임 전투력 계산 검증
- [preset-power.md](preset-power.md), [stat-window-vs-power.md](stat-window-vs-power.md) — 프리셋 전투력, 스탯 창 표시값과 전투력 입력의 관계

## 보스·콘텐츠

- [chapter-bosses.md](chapter-bosses.md) — 챕터 보스 50곳 제한시간·스킬·보호막·회복
- [guild-content.md](guild-content.md) — 길드 토벌전·현상수배
- [monster-sim-119.md](monster-sim-119.md), [multi-target-119.json](multi-target-119.json), [content-sim-119.md](content-sim-119.md) — 챕터 사냥·일반 도전·성장 던전·월드보스 스폰·몬스터 스탯, 16직업 스킬 범위·대상 수 (`src/engine/sim/field.ts`, 계산 방식은 calc-notes.md)
- [companion-combat.md](companion-combat.md) — 메인 동료 소환·버프·디버프
- [relic-combat.md](relic-combat.md) — 유물 장착 효과와 스탯 창
- [combat-timing-handoff.md](combat-timing-handoff.md), [job-timing.json](job-timing.json) — 행동 시간·예약 지연·거리·투사체·동료 만료 타이밍 (16직업 공통 엔진)
- [inferno-supporter-timing.json](inferno-supporter-timing.json) — 현상수배 동료 소환·예약·만료 뒤 참조 수명

## 직업 시뮬

- [viper-combat.md](viper-combat.md), [viper-mp.md](viper-mp.md) — 바이퍼 (인게임 대조 완료, `src/engine/sim/jobs/viper.ts`)
- [job-sim-rules.md](job-sim-rules.md) — 바이퍼 외 직업 자료 해석 규칙 (`src/engine/sim/jobSim.ts`)
- [combat-share-and-lifetime.md](combat-share-and-lifetime.md), [job-damage-share-check.json](job-damage-share-check.json) — 기공·스공 커뮤니티 비율 대조, 기본 공격 대체 분류, 반사 투사체 단일 보스 판정
- 직업별 자료: [아크메이지(불,독)](archmage-fp-combat.md) · [아크메이지(썬,콜)](archmage-il-combat.md) · [비숍](bishop-combat.md) · [보우마스터](bowmaster-combat.md) · [신궁](marksman-combat.md) · [나이트로드](night-lord-combat.md) · [섀도어](shadower-combat.md) · [캡틴](captain-combat.md) · [히어로](hero-combat.md) · [팔라딘](paladin-combat.md) · [다크나이트](dark-knight-combat.md) · [소울마스터](soul-master-combat.md) · [플레임위자드](flame-wizard-combat.md) · [윈드브레이커](wind-breaker-combat.md) · [나이트워커](night-walker-combat.md)

## 성장

- [gear-data.md](gear-data.md) — 장비 옵션·잠재·마법 부여·옵션 변환·스타포스
- [gear-ring-slot.md](gear-ring-slot.md) — 반지1·반지2 장착 칸 판정
- [nautilus-timing.md](nautilus-timing.md) — 전함 노틸러스 행동 틱·큐 지연·쿨 시작·70초 경계
- [companion-exit-buffs.md](companion-exit-buffs.md) — 동료 퇴장 시 나에게 건 버프 제거(OnStart만)
- [jump-timing.md](jump-timing.md) — 점프 체공 시간, 공중 공격 가능 여부, 보스 기절기 점프 공백(기본 400ms 근거)
- [hero-ability.md](hero-ability.md), [hero-power.md](hero-power.md) — 어빌리티, 용사의 힘
- [leveling.md](leveling.md) — 레벨업 계산기
- [maple-web-data.md](maple-web-data.md) — 주문서 계산 연동

## 기타

- [unreleased.md](unreleased.md) — 공유판에서 빼는 미출시 콘텐츠 점검
