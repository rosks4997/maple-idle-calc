import { expect, test, vi } from 'vitest'
import { brokenData, dropBroken, load, parse, save, emptyStore, stash, boxPart } from './store'

// node엔 localStorage가 없어서 간단한 가짜
const mem = new Map<string, string>()
let full = false
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceeded'); mem.set(k, v) },
  removeItem: (k: string) => mem.delete(k),
  get length() { return mem.size },
  key: (i: number) => [...mem.keys()][i] ?? null,
})

test('못 읽는 저장 데이터: 원본을 따로 보관하고 빈 데이터로 시작', () => {
  mem.set('maple-idle-calc', '{"version":1,"presets":')
  expect(load().presets.stats).toHaveLength(1)
  expect(brokenData()).toBe('{"version":1,"presets":')
})

test('또 못 읽으면 먼저 보관한 원본은 그대로, 보관 자체가 실패하면 자동 저장 멈춤 (Codex B21·B22)', () => {
  mem.set('maple-idle-calc', 'second')
  load()
  expect(brokenData()).toBe('{"version":1,"presets":') // 오래된 것부터
  expect(dropBroken()).toBe('second')
  expect(dropBroken()).toBeNull()
  mem.set('maple-idle-calc', 'third'); full = true
  load(); full = false
  expect(save(emptyStore())).toBe(false) // 원본이 저장소 자리에 남아 있게
  expect(mem.get('maple-idle-calc')).toBe('third')
  expect(dropBroken()).toBeNull() // 내려받고 지우면
  expect(save(emptyStore())).toBe(true)
})

test('저장소가 꽉 차면 save는 false (예외 안 남)', () => {
  full = true
  expect(save(emptyStore())).toBe(false)
  full = false
  expect(save(emptyStore())).toBe(true)
})

test('불러오기: 프리셋 모양이 틀려도 기본값으로 채움', () => {
  const d = emptyStore() as unknown as Record<string, unknown> & { presets: Record<string, { data: unknown }[]> }
  d.presets.companion[0].data = { main: null } // subs 없음
  d.presets.skill[0].data = { slots: 'x' }
  d.presets.ability = 'oops' as never
  d.inventory = null as never
  const p = parse(JSON.stringify(d))
  expect((p.presets.companion[0].data as { subs: unknown[] }).subs).toHaveLength(6)
  expect(Array.isArray((p.presets.skill[0].data as { slots: unknown }).slots)).toBe(true)
  expect(p.presets.ability).toHaveLength(1)
  expect(p.inventory.relics).toEqual({})
  expect(() => parse('{"version":2}')).toThrow()
})

test('보관함: 반지1·2는 같은 보관함 (같은 반지면 한 번만)', () => {
  const d = emptyStore(), g = { item: 110003, level: 100 }
  stash(d, 'Ring', g); stash(d, 'Ring2', g)
  expect(d.inventory.gearBox!.length).toBe(1)
  expect(boxPart('Ring2')).toBe(boxPart('Ring'))
})
