import { expect, test } from 'vitest'
import { needMul } from './combo'
import { emptyStore, type StatsData } from '../state/store'
import { bossBuffs, statRelics } from './worth'

test('needMul: 경계를 실제로 찾음 (B22: 9000배가 Infinity, 0.0001배가 0.00098이던 것)', () => {
  const w = (bossHp: number) => ({ sim: { hitLog: [[1000, 1]] }, bossHp, bossEvents: [], shieldMul: 1 }) as unknown as Parameters<typeof needMul>[0]
  expect(needMul(w(9000))).toBeCloseTo(9000, 3)
  expect(needMul(w(1e-4))! / 1e-4).toBeCloseTo(1, 3)
  expect(needMul(w(2e4))).toBe(Infinity)
})

test('스탯창에 든 유물 = 스탯을 적을 때 낀 것 (연결 유물 프리셋을 바꿔 봐도 그대로)', () => {
  const s = emptyStore()
  s.inventory.relics = { '별의 돌': { awakening: 0 }, '헬레나의 오래된 장갑': { awakening: 0 } } as never
  const rp = s.presets.relic[0]; (rp.data as { equipped: string[] }).equipped = ['헬레나의 오래된 장갑']
  const sd = s.presets.stats[0].data as StatsData
  expect(statRelics(s, sd, rp.id)).toEqual(['헬레나의 오래된 장갑']) // 기록 없으면 지금 연결 프리셋
  sd.relicsAt = ['별의 돌']
  expect(statRelics(s, sd, rp.id)).toEqual(['별의 돌'])
})

test('보스 강인함: 수치가 적힌 것만 (37-15 ModStat 150), State()만 거는 건 수치 없음', () => {
  expect(bossBuffs('37-15', 60000).some(b => b[2] === 150)).toBe(true)
  expect(bossBuffs('6-10', 60000).every(b => b[2] == null)).toBe(true)
})

test('허수아비: 천도나무용 명약은 배경 스테이지 보스 버프로 켜지지 않음 (Codex 점검 ④)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore()
  ;(s.presets.stats[0].data as StatsData).attack = 1e5
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [{ id: 114010, auto: true }]
  s.inventory.relics = { '천도나무용 명약': { awakening: 0 } } as never
  ;(s.presets.relic[0].data as { equipped: string[] }).equipped = ['천도나무용 명약']
  const dummy = { defense: 0, timeMs: 60000, ccImmune: true, summonAt: 6000 }
  const a = bossWorth(s, '31-15', dummy).sim!.total, b = bossWorth(s, '5-10', dummy).sim!.total
  expect(a).toBeGreaterThan(0)
  expect(a).toBe(b)
})

test('옵션 가치: 쿨감·차수 스킬 레벨은 다시 시뮬 (묶음 재계산이면 0%, Codex 점검 ①)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore()
  s.profile.level = 140
  ;(s.presets.stats[0].data as StatsData).attack = 1e5
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [114010, 114020, 114030, 114040, 114050, 114060].map(id => ({ id, auto: true }))
  const w = bossWorth(s, undefined, { defense: 0, timeMs: 60000, ccImmune: true, summonAt: 6000 })
  expect(w.gainCode('CoolTimeReduce', 1)).toBeGreaterThan(1)
  expect(w.gainCode('JobStep4SkillLevel', 1)).toBeGreaterThan(0)
  expect(w.gainCodeWithout([['AttackPower', 1]])('CoolTimeReduceRatio', 5)).toBeGreaterThan(1)
})

test('동료 지속: 스탯창 동료 소환 지속시간 %·현상수배 마스터리 1007 반영 (유물만 보던 것, Codex 점검 ③)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore()
  s.profile.level = 140
  const sd = s.presets.stats[0].data as StatsData
  sd.attack = 1e5
  s.inventory.companions = { 'hero:legendary': 1 }
  ;(s.presets.companion[0].data as { main: string }).main = 'hero:legendary'
  const last = () => Math.max(...bossWorth(s, undefined, { defense: 0, timeMs: 60000, ccImmune: true, summonAt: 6000 }).sim!.hitLog.filter(h => h[2]).map(h => h[0]))
  const a = last()
  sd.power = { summonDuration: 50 }
  expect(last()).toBeGreaterThan(a + 10000) // 30초 → 45초
})

test('쿨감 %: 스탯창 20% + 토벌전 길드 10%는 체감 누적 28% (Codex 2차 ①)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore()
  const sd = s.presets.stats[0].data as StatsData
  sd.attack = 1e5; sd.power = { coolPct: 20 }; sd.guild = { 'mastery:81': 3 }
  expect(bossWorth(s, undefined, { defense: 0, timeMs: 50000, ccImmune: true, summonAt: 12000, guild: 'boss' }).stats.coolPct).toBeCloseTo(28)
})

test('버프 지속: 스탯창 칸이 비어 있으면 낀 유물(무녀의 구슬)을 빼도 처음부터 안 낀 것과 같음 (Codex 2차 ④)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore(); s.profile.level = 140
  const sd = s.presets.stats[0].data as StatsData
  sd.attack = 1e5
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [114010, 114020, 114030, 114040, 114050, 114060].map(id => ({ id, auto: true }))
  const dummy = { defense: 0, timeMs: 60000, ccImmune: true, summonAt: 6000 }
  const none = bossWorth(s, undefined, dummy).sim!.total
  s.inventory.relics = { '무녀의 구슬': { awakening: 0 } } as never
  sd.relicsAt = ['무녀의 구슬']
  expect(bossWorth(s, undefined, dummy, undefined, undefined, { relics: [] }).sim!.total).toBeCloseTo(none, 0)
})

test('모든 스킬 레벨 한 줄 가치 = 장비 비교 계산, 큐브 기준(그 줄을 뺀 상태)에서도 (Codex 2차 ⑥)', async () => {
  const { bossWorth } = await import('./worth')
  const s = emptyStore(); s.profile.level = 140
  ;(s.presets.stats[0].data as StatsData).attack = 1e5
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [114010, 114020, 114030, 114040, 114050, 114060].map(id => ({ id, auto: true }))
  const w = bossWorth(s, undefined, { defense: 0, timeMs: 60000, ccImmune: true, summonAt: 6000 })
  expect(w.gainCode('AllSkillLevel', 5)).toBeCloseTo(w.gainLines([['AllSkillLevel', 5]]).gain, 9)
  const down = w.gainLines([['AllSkillLevel', -5]]).gain
  expect(w.gainCodeWithout([['AllSkillLevel', 5]])('AllSkillLevel', 5)).toBeCloseTo((1 / (1 + down / 100) - 1) * 100, 9)
})

test('현상수배 동료 추천: 참전 2명을 장착 서브 전체에서 고름 (서브 1·2만 바꾸면 놓침, Codex 2차 ②)', async () => {
  const { bossWorth } = await import('./worth')
  const { recommendCompanions, score } = await import('./combo')
  const s = emptyStore(); s.profile.level = 140
  const sd = s.presets.stats[0].data as StatsData
  sd.attack = 1e6; sd.accuracy = 500
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [114010, 114020, 114030, 114040, 114050, 114060].map(id => ({ id, auto: true }))
  const ids = ['hero', 'viper', 'bishop', 'night-lord', 'bowmaster', 'marksman', 'captain'].map(j => `${j}:legendary`)
  s.inventory.companions = Object.fromEntries(ids.map(i => [i, 5]))
  const cp = s.presets.companion[0].data as { main: string; subs: string[] }
  cp.main = ids[0]; cp.subs = ids.slice(1)
  const custom = { defense: 0, timeMs: 120000, ccImmune: true, summonAt: 6000, guild: 'wolf' as const, level: 5, subDelays: [4000, 0] }
  const viaSub6 = score(bossWorth(s, undefined, custom, undefined, 6000, { main: ids[0], subs: [ids[1], ids[6], ids[2], ids[3], ids[4], ids[5]] })) // 캡틴(서브 6)을 둘째로 참전
  expect(recommendCompanions(s, undefined as never, custom, s.presets.relic[0].id, 6000).s).toBeGreaterThanOrEqual(viaSub6 - 1e-12)
}, 60000)

test('오차 범위: 시작 위상별 결과의 최소~최대가 평균 판정을 감쌈', async () => {
  const { bossWorth } = await import('./worth')
  const { spread, score } = await import('./combo')
  const s = emptyStore()
  ;(s.presets.stats[0].data as StatsData).attack = 1e9
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [{ id: 114010, auto: true }]
  const w = bossWorth(s, '32-15')
  const p = spread(s, '32-15', undefined, s.presets.relic[0].id, undefined, w, 4)!.phase!
  expect(p[0]).toBeLessThan(p[1])
  expect(score(w)).toBeGreaterThanOrEqual(p[0])
  expect(score(w)).toBeLessThanOrEqual(p[1])
}, 60000)

test('동료 소환 추천: 2초 격자에서 100ms 늦춘 시점 (같은 틱 육각 중첩 놓침 방지)', async () => {
  const { bestSummon, SUMMON_LAG } = await import('./combo')
  const s = emptyStore()
  ;(s.presets.stats[0].data as StatsData).attack = 1e9
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [{ id: 114010, auto: true }]
  ;(s.presets.companion[0].data as { main: string }).main = 'viper:legendary'
  s.inventory.companions = { 'viper:legendary': 1 } as never
  const at = bestSummon(s, '32-15', undefined, s.presets.relic[0].id).at
  expect(at).not.toBeNull()
  expect(at! % 1000).toBe(SUMMON_LAG)
}, 120000)

test('추천 점수는 시작 위상 평균 (고점 기준은 평균이 크게 나쁜 경계 의존 세팅을 골라서 되돌림, 2026-12-16 평균 6.6→10.9%)', async () => {
  const { bossWorth } = await import('./worth')
  const { spread, score } = await import('./combo')
  const s = emptyStore()
  ;(s.presets.stats[0].data as StatsData).attack = 1e9
  ;(s.presets.skill[0].data as { slots: unknown[] }).slots = [{ id: 114010, auto: true }]
  const w = bossWorth(s, '32-15')
  const p = spread(s, '32-15', undefined, s.presets.relic[0].id, undefined, w, 4)!.phase!
  expect(score(w)).toBeLessThan(p[1])
  expect(score(w)).toBeGreaterThan(p[0])
}, 60000)
