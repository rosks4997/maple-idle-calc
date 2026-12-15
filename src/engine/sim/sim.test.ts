import { expect, test } from 'vitest'
import { DEFAULT_STATS } from './damage'
import { potionAmount, simTotal, simulate, simulateAvg } from './sim'
import { MASTERIES, mpCost } from './jobs/viper'

const base = {
  stats: { ...DEFAULT_STATS, attack: 1e6, attackSpeed: 50 }, target: { defense: 0, evasion: 0, isBoss: true }, charLevel: 130,
  baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(MASTERIES.map(m => m.id)),
  slots: [114010, 114020, 114030, 114040, 114050, 114060, 113030, 113020, 9000],
}

test('1분 시뮬: 쿨마다 사용, 공속·스탯 반영', () => {
  const r = simulate(base)
  expect(r.total).toBeGreaterThan(0)
  expect(r.casts[114020]).toBeGreaterThanOrEqual(6) // 16초 × 0.7 쿨, 타임 리프로 더 자주
  expect(r.casts[113030]).toBeGreaterThanOrEqual(2) // 어썰트: 시작 스톤 5개 + 버스트로 다시 모음
  expect(simulate({ ...base, stats: { ...base.stats, attackSpeed: 100 } }).total).toBeGreaterThan(r.total)
  // 묶음 재계산 = 원래 합, 데미지 +10%면 1.1배
  expect(simTotal(r.groups, base.stats, base.target)).toBeCloseTo(r.total)
  expect(simTotal(r.groups, { ...base.stats, damage: 10 }, base.target) / r.total).toBeCloseTo(1.1)
})

test('MP: 소모·물약 표, 모자라면 딜 감소', () => {
  expect(mpCost(114010, 163)).toBe(438) // 훅 봄버 (docs/viper-mp.md)
  expect(mpCost(114010, 120)).toBe(330)
  expect(mpCost(9000, 163)).toBe(80) // 레벨 보정 없음
  expect(potionAmount(16, 0)).toBe(10922)
  const free = simulate(base)
  const rich = simulate({ ...base, mp: { max: 1e9, regen: 0, potion: 0, auto: 0 } })
  expect(rich.total).toBeCloseTo(free.total)
  expect(rich.mp!.short).toBeNull()
  const poor = simulate({ ...base, mp: { max: 3000, regen: 5, potion: 0, auto: 0 } })
  expect(poor.mp!.short).not.toBeNull()
  expect(poor.mp!.waitMs).toBeGreaterThan(0)
  expect(poor.total).toBeLessThan(free.total)
  const pot = simulate({ ...base, mp: { max: 3000, regen: 5, potion: 3000, auto: 80 } })
  expect(pot.mp!.potions).toBeGreaterThan(0)
  expect(pot.total).toBeGreaterThan(poor.total)
})

test('simulateAvg: 시작 위상별 결과의 평균, 묶음 재계산도 같은 값', () => {
  const ts = [0, 500].map(p => simulate({ ...base, phaseMs: p }).total)
  const a = simulateAvg(base, [0, 500])
  expect(a.total).toBeCloseTo((ts[0] + ts[1]) / 2, -2)
  expect(simTotal(a.groups, base.stats, base.target) / a.total).toBeCloseTo(1, 6)
})

test('simulateAvg + rng: 판마다 시작 위상을 굴림 (0ms만 돌던 것)', () => {
  const rng = () => 0.99 // 위상 [0, 500] 중 500
  const t = (p: number) => simulate({ ...base, rng, phaseMs: p }).total
  expect(t(0)).not.toBeCloseTo(t(500), -2)
  expect(simulateAvg({ ...base, rng }, [0, 500]).total).toBe(t(500))
})

test('현상수배 뿔피리: 동료가 겹친 동안 재발동 없이 한 번만 (지속 +20% → 41~42초 겹침)', () => {
  const wolf = { ...base, durationMs: 120000, companion: { id: 'viper:legendary', level: 5, at: 6000, next: [{ id: 'bishop:legendary', level: 5 }], gapMs: 35000 } }
  const run = (horn: boolean) => simulate({ ...wolf, relic: { summonMul: 1.2, ...(horn ? { horn: { self: 10, comp: 10 } } : {}) } }).hitLog.filter(h => h[2] === 0 && h[0] > 41500 && h[0] < 42000)
  const [a, b] = [run(true), run(false)]
  expect(a.length).toBeGreaterThan(0)
  a.forEach((h, i) => expect(h[1] / b[i][1]).toBeCloseTo(1.1)) // 겹쳐 두 번 곱하면 1.21
})

test('경계 스킬: 제한시간 넘어 도착하는 노틸러스는 버려지고 edge에 late로 남음', () => {
  const r = simulate({ ...base, slots: [114030, 114010], durationMs: 34500 }) // 0초·33초 시전 → 2회차 피해는 35초대
  const e = r.edge?.find(x => x.sid === 114030)
  expect(e?.late).toBe(true)
  expect(e!.at).toBeGreaterThanOrEqual(34500)
})

test('동료 지속이 전투 끝을 넘으면 그 뒤 타격은 안 들어감 (타임라인 71초가 되던 것)', () => {
  const r = simulate({ ...base, durationMs: 30000, companion: { id: 'viper:legendary', level: 2, at: 20000 } })
  expect(Math.max(...r.hitLog.map(h => h[0]))).toBeLessThan(30000)
  expect(r.timeline.length).toBe(30)
})
