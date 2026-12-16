import { expect, test } from 'vitest'
import { relicClock, relicModel, swapRelicStats } from './relic'
import { extendBuff, isBuffState } from '../sim/jobData'
import { DEFAULT_STATS } from '../sim/damage'

test('유물 장착 효과 읽기', () => {
  const book = relicModel('고대의 책', 0, true)
  expect(book.win).toEqual([['critChance', 10]])
  expect(book.critDmgOfCrit).toBeCloseTo(0.3)
  expect(relicModel('뿔피리', 0, true).fx.horn).toEqual({ self: 20, comp: 10 })
  expect(relicModel('뿔피리', 0, false).fx.horn?.self).toBe(10)
  const spear = relicModel('레인디어의 창', 0, true)
  expect(spear.win).toContainEqual(['piercePower', 5])
  expect(spear.fight).toContainEqual(['piercePower', 15])
  expect(swapRelicStats({ ...DEFAULT_STATS, piercePower: 0 }, [], [spear]).piercePower).toBeCloseTo(15) // 한 번만 (B27)
  expect(relicModel('자쿰의 돌조각', 0, true).fight).toEqual([]) // 레이드 전용
  expect(relicModel('육각 수정 목걸이', 4, true).fx.hexa).toEqual({ period: 20000, dur: 30000, pct: 27, max: 3 })
})

test('낀 유물을 빼고 다시 끼면 그대로', () => {
  const ms = ['고대의 책', '헬레나의 오래된 장갑', '감정의 물병'].map(id => relicModel(id, 0, true))
  const s = { ...DEFAULT_STATS, critChance: 80, critDamage: 150, attackSpeed: 90, finalDamage: 30 }
  const back = swapRelicStats(s, ms, ms)
  for (const k of ['critChance', 'critDamage', 'attackSpeed', 'maxDamageRatio', 'finalDamage'] as const) expect(back[k]).toBeCloseTo(s[k], 6)
})

test('MP 유물: 돼지의 리본·얼음의 영혼석', () => {
  expect(relicModel('돼지의 리본', 5, true).fx.mp?.onAttack).toEqual({ chance: 0.2, cool: 5000, pct: 2 })
  const ice = relicModel('얼음의 영혼석', 7, true)
  expect(ice.fx.mp?.tick).toEqual({ every: 2000, pct: 1 })
  expect(ice.fx.mp?.crit).toEqual([[50, 48], [75, 48]])
})

test('길드 스킬: 일반 사냥(51) 빼고 챕터 보스 시련(71) 더함', async () => {
  const { GUILD_OFF, withoutGuild } = await import('../../calc/worth')
  const k = (n: number) => GUILD_OFF.find(g => g.key.endsWith(':' + n))!.key
  const s = { ...DEFAULT_STATS, damage: 100 }
  expect(withoutGuild({ ...s, guild: { [k(51)]: 3 } }).damage).toBeCloseTo(80)
  expect(withoutGuild({ ...s, guild: { [k(51)]: 3, [k(71)]: 2 } }).damage).toBeCloseTo(92)
  expect(withoutGuild(s).damage).toBe(100)
  // 성장 던전: 51 빼고(시련 71도 없음) 31 더함 · 월드보스: 101(최종뎀) + 마스터리 41(데미지)
  expect(withoutGuild({ ...s, guild: { [k(51)]: 3, [k(71)]: 2, 'GuildMemberSkillTable:31': 2 } }, undefined, 'growth').damage).toBeCloseTo(92)
  expect(withoutGuild({ ...s, guild: { 'GuildMasterySkillTable:41': 1 } }, undefined, 'world').damage).toBeCloseTo(106)
})

test('보스 버프 구간·보호막 시각 (B06·B08·B11)', async () => {
  const { bossBuffs, bossEvents } = await import('../../calc/worth')
  expect(bossBuffs('50-20', 70000)).toEqual([]) // CC 면역·공격력 증가는 버프 아님 → 용암 버프·명약 없음
  expect(bossBuffs('2-8', 25000)[0]).toEqual([7400, 25000]) // 공격력 증가(AttackUp): 초기 쿨 7초 + 첫 틱 400ms
  expect(bossEvents('44-20', 70000)[0].t).toBe(29300) // 보호막: 28초 + 첫 틱 1.3초
  expect(bossEvents('28-10', 70000)[0].t).toBe(12700) // 회복: 12초 + 큐 지연 0.7초
})

test('머쉬맘의 갓: 회피 넘는 명중 1마다 데미지 1% (최대 20%), 어둠의 계약서 크확은 파생 효과 뒤', () => {
  const s = { ...DEFAULT_STATS, accuracy: 600, damage: 100 }
  const m = relicModel('머쉬맘의 갓', 0, true)
  expect(swapRelicStats(s, [], [m], 593).damage).toBeCloseTo(112) // 명중 600 + 5 - 회피 593 = 12
  expect(swapRelicStats(s, [], [m], 500).damage).toBeCloseTo(120) // 상한 20%
  const book = relicModel('고대의 책', 0, true), dark = relicModel('어둠의 계약서', 0, true)
  const a = swapRelicStats({ ...DEFAULT_STATS, critChance: 50 }, [], [book]), b = swapRelicStats({ ...DEFAULT_STATS, critChance: 50 }, [], [book, dark])
  expect(b.critDamage).toBeCloseTo(a.critDamage) // 보스 타격 전용 크확은 고대의 책 크뎀 계산에 안 들어감
  expect(b.critChance - a.critChance).toBeCloseTo(8)
})

test('저주받은 인형: 안 빗나가면 최종뎀 +7%, 거의 늘 빗나가면 최종뎀 거의 없음 (B23)', () => {
  const doll = relicModel('저주받은 인형', 0, true)
  expect(doll.fx.doll).toEqual({ fd: 7, acc: 30, dur: 5000 })
  const base = { ...DEFAULT_STATS, accuracy: 100 }
  expect(swapRelicStats(base, [], [doll], 0).finalDamage).toBeCloseTo(7)
  const mid = swapRelicStats(base, [], [doll], 130)
  expect(mid.accuracy).toBe(115)
  expect(mid.finalDamage).toBeGreaterThan(7) // 빗나감 16%: 명중 +30 구간이 최종뎀 7%보다 이득
  expect(swapRelicStats(base, [], [doll], 400).finalDamage).toBeLessThan(1) // 회피 상한 70%: 명중 +30도 소용없고 최종뎀은 거의 꺼짐
})

test('순환의 고리: 주기와 크확 초과 기본 공격 데미지를 같이 읽음', () => {
  const c = relicModel('순환의 고리', 0, true).fx.cycle!
  expect(c.period).toBe(5000)
  expect(c.per).toBeGreaterThan(0)
  expect(c.max).toBeGreaterThan(0)
})

test('버프 지속시간 87: Buff 상태만, 정수 절삭 (B13, Codex 검증표)', () => {
  expect(extendBuff(15000, 60)).toBe(15900)
  expect(extendBuff(40000, 120)).toBe(44800)
  expect(extendBuff(1234, 60)).toBe(1308)
  expect(isBuffState('viper', 'WindBooster')).toBe(true)
  expect(isBuffState('viper', 'AssaultMode')).toBe(false)
  expect(relicModel('무녀의 구슬', 0, true).fx.buffDur).toBe(60)
  const talisman = relicModel('죽은자의 부적', 0, true).fx
  expect(relicClock(talisman, 0, 0).timedAt(15200)).toEqual([]) // 10초에 켜져 5초
  expect(relicClock(talisman, 0, 60).timedAt(15200).length).toBeGreaterThan(0) // 5.3초
})

test('고대의 책: 크뎀은 전투 중 최종 크확 × 0.3 (critFx, 전투 중 붙는 크확도 다시 계산)', () => {
  expect(relicModel('고대의 책', 0, true).fx.critFx).toBeCloseTo(0.3)
})

test('확률 중첩 평균: 포아송 E[min(N, max)]', async () => {
  const { avgStacks } = await import('./relic')
  expect(avgStacks(0, 5)).toBe(0)
  expect(avgStacks(0.01, 5)).toBeCloseTo(0.01, 3)
  expect(avgStacks(1.5, 5)).toBeLessThan(1.5)
  expect(avgStacks(50, 5)).toBeCloseTo(5, 6)
})

test('은 펜던트: 보스 회복량이 붙은 평균 중첩만큼 줄어듦', async () => {
  const { clearCheck } = await import('../sim/sim')
  const r = { hitLog: [[1000, 50, 0], [20000, 30, 0]], atkPerMs: 0.01 } as never // 초당 10번 공격 → 30초 안에 중첩 가득
  const ev = [{ t: 10000, kind: 'heal' as const, amt: 20 }]
  expect(clearCheck(r, 100, ev).done).toBeCloseTo(0.6) // 100 − 50 + 20 − 30 = 40 남음
  expect(clearCheck(r, 100, ev, 1, [{ chance: 0.15, dur: 30000, v: 120, max: 5 }]).done).toBeCloseTo(0.72) // 회복 20 × 0.4 = 8
})

test('천도나무용 명약: 처음 만난 버프 1개 제거 (31-15 버프 보호막은 지움, 44-20 버프 아닌 보호막은 그대로)', async () => {
  const { bossFight } = await import('../../calc/worth')
  const fx = { openWeak: { v: 360, dur: 5000 } }
  const a = bossFight('31-15', 70000, fx)
  expect(a.openAt).toBe(26000); expect(a.events.map(e => e.t)).toEqual([51000])
  const b = bossFight('44-20', 70000, fx)
  expect(b.events.filter(e => e.kind === 'shield').length).toBe(2); expect(b.buffs[0]).toEqual([16300, 16300, undefined])
  expect(bossFight('31-15', 70000, {}).events.length).toBe(2)
})
