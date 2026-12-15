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
