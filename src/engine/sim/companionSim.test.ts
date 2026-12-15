import { expect, test } from 'vitest'
import { companionHits, inheritRatio, usesBossHp } from './companionSim'

test('동료 버프 대상: Friend = 플레이어, Myself = 동료, Parent = 부모 작업 대상', () => {
  const r = companionHits('viper:legendary', 2, 0, 30000, 1.5)
  const p = (stat: string) => r.player.filter(x => x.stat === stat)
  expect(p('CriticalChance')[0]).toMatchObject({ v: 15 }) // 811440: 플레이어 크확 (동료 아님)
  expect(p('FinalDamage')[0].e - p('FinalDamage')[0].s).toBe(12000) // 811420: 플레이어 최종뎀 15% 12초
  expect(p('CriticalPower').map(x => x.e - x.s)).toContain(15000) // 등장 크뎀은 지켜보는 공속 버프(15초)만큼
  expect(r.stats.CriticalChance).toBeUndefined()
})

test('여러 틱: 807440은 틱마다 피해 20회, 806410은 500[1]에서만 1회', () => {
  const n = (id: string, pct: number) => companionHits(id, 4, 0, 30000, 1).hits.filter(h => Math.abs(h.pct - pct) < 1e-6).length
  expect(n('bowmaster:legendary', 800) % 20).toBe(0) // 시전마다 800% × 20
  const b = companionHits('bishop:legendary', 1, 0, 30000, 1).hits.filter(h => h.pct === 1450) // 290% × 5타
  expect(b.length).toBeGreaterThan(0)
  expect(b.every((h, i) => i === 0 || h.t - b[i - 1].t >= 1000)).toBe(true) // 1초 시전당 1회 (8틱 전부 아님)
})

test('확률을 굴리면 평균이 기대값 근처 (바이퍼 동료 40% 발동·FireRatio 선택)', () => {
  const sum = (rng?: () => number) => companionHits('viper:legendary', 2, 0, 30000, 1.5, rng).hits.reduce((a, h) => a + h.pct, 0)
  let seed = 7
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const avg = Array.from({ length: 200 }, () => sum(rng)).reduce((a, b) => a + b, 0) / 200
  expect(avg / sum()).toBeGreaterThan(0.95)
  expect(avg / sum()).toBeLessThan(1.05)
})

test('불독: 적 수 식 최종뎀(보스 하나 = 3%)·투사체 피해, 섀도어: 보스 버프 조건 발동은 안 함', () => {
  const fp = companionHits('archmage-fp:legendary', 10, 0, 30000, 1)
  const fd = 1.25 ** 3 * 1.03 // 상시 최종뎀은 효과별 곱 (C01): 25% × 3 · 적 수 3%
  expect(fp.stats.FinalDamage).toBeCloseTo((fd - 1) * 100)
  expect(fp.hits.some(h => Math.abs(h.pct - 2000 * fd) < 1e-6)).toBe(true) // 805481 독 안개 폭발 (투사체 805422)
  expect(fp.hits.every(h => Number.isFinite(h.pct))).toBe(true)
  const sh = companionHits('shadower:legendary', 10, 0, 30000, 1)
  expect(sh.hits.some(h => Math.abs(h.pct - 15000 * 1.25 ** 3) < 1e-6)).toBe(false) // 810470 (5000% × 3)
})

test('상태 갱신·중첩 상한·조건 상태 (Codex 감사 C22·C05·C08)', () => {
  const at = (w: [number, number, number][], t: number) => w.filter(x => x[0] <= t && t < x[1]).reduce((a, x) => a + x[2], 0)
  const il = companionHits('archmage-il:legendary', 10, 0, 30000, 1.5, undefined, true)
  expect(Math.max(...il.weak.map(x => at(il.weak, x[0])))).toBeLessThanOrEqual(150) // 같은 Weakness 상태는 갱신만 (최대 15%)
  const dk = companionHits('dark-knight:legendary', 10, 0, 30000, 1.5, undefined, true)
  const revenge = dk.hits.filter(h => Math.abs(h.pct - 2000 * 1.25 ** 3) < 1e-6).length // 803481 1000% × 2: 꺼짐 5초
  expect(revenge).toBeGreaterThanOrEqual(5); expect(revenge).toBeLessThanOrEqual(7)
  const cap = companionHits('captain:legendary', 10, 0, 30000, 1.5, undefined, true)
  const t = cap.hits.filter(h => Math.abs(h.pct - 1200 * 1.25 ** 3) < 1e-6).map(h => h.t)
  expect(new Set(t).size).toBe(t.length) // 812431·812432 좌우 포격은 한 번에 하나만
})

test('동료 상시 능력치는 stats로만 (타격별 mods 중복 없음, B03)', () => {
  const r = companionHits('soul-master:legendary', 5, 0, 30000, 1.5, undefined, true)
  const permKeys = Object.keys(r.stats).filter(k => k !== 'FinalDamage')
  expect(permKeys.length).toBeGreaterThan(0)
  for (const h of r.hits) for (const [k, v] of h.mods) expect(permKeys.includes(k) && v === r.stats[k]).toBe(false)
})

test('동료 상시(패시브) 플레이어 버프는 소환 해제 때 끝남', () => {
  const r = companionHits('night-lord:epic', 30, 6000, 36000, 1)
  expect(r.player.length).toBeGreaterThan(0)
  for (const b of r.player) expect(b.e).toBeLessThanOrEqual(36000)
})

test('계승률: 소수 레벨은 반올림 (3.5가 없는 칸을 읽어 90%가 되던 것)', () => {
  expect(inheritRatio('night-lord:epic', 3.5, 112)).toBe(inheritRatio('night-lord:epic', 4, 112))
})

test('바이퍼 동료: 4초마다 플레이어 MP 1.5% (GetMpR)', () => {
  const g = companionHits('viper:legendary', 2, 0, 30000, 1, undefined, true).mpGain
  expect(g.length).toBeGreaterThan(5)
  expect(g[0][1]).toBeCloseTo(1.5)
})

test('보스 버프 해제: 섀도어 4차는 보스 버프가 있으면 해제 + 추가 피해, 버프 끝을 당김', () => {
  const bb: [number, number][] = [[5000, 25000]]
  const r = companionHits('shadower:legendary', 2, 0, 30000, 1, undefined, true, 0, { bossBuff: bb })
  expect(bb[0][1]).toBeLessThan(25000)
  expect(r.hits.some(h => h.pct === 15000)).toBe(true) // 5000% × 3
  const none = companionHits('shadower:legendary', 2, 0, 30000, 1, undefined, true, 0, { bossBuff: [] })
  expect(none.hits.some(h => h.pct === 15000)).toBe(false)
})

test('내 기절 정화 (나이트워커 4차: 기절에 걸리면 정화), 보스 HP 조건 쓰는 동료', () => {
  const cc: [number, number][] = [[20000, 23000]]
  companionHits('night-walker:legendary', 4, 0, 30000, 1, undefined, true, 0, { playerCc: cc })
  expect(cc[0][1]).toBeLessThan(23000)
  expect(usesBossHp('soul-master:legendary')).toBe(true)
  expect(usesBossHp('viper:legendary')).toBe(false)
})

test('동료 만료 뒤: 보스에 이미 건 도트·예약 피해는 전투 끝까지, 새 공격은 없음 (Codex 후속 검증)', () => {
  const late = (battleEnd?: number) => companionHits('night-lord:legendary', 5, 0, 30000, 1, undefined, true, 0, { battleEnd }).hits.filter(h => h.t > 30000)
  expect(late().length).toBe(0)
  const l = late(60000)
  expect(l.length).toBeGreaterThan(0)
  expect(l.every(h => h.t < 40000)).toBe(true) // 걸어 둔 도트 지속까지만
})
