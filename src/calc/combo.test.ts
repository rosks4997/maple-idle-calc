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
