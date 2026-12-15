import { expect, test } from 'vitest'
import { readAi, readNum } from './AiImport'

test('readNum: 화면 표기', () => {
  expect(readNum('1,234')).toBe(1234)
  expect(readNum('44.5%')).toBe(44.5)
  expect(readNum('+12')).toBe(12)
  expect(readNum('1151조 2810억', true)).toBeCloseTo(11512810)
  expect(readNum('abc')).toBeNull()
  expect(readNum('1억 2500만')).toBe(125000000)
  expect(readNum('-1억')).toBe(-1e8)
  expect(readNum('약 1억~2억')).toBeNull() // 일부만 숫자면 안 읽음 (Codex B38)
})

test('readAi: 코드 블록·띄어쓰기 달라도 칸 이름으로', () => {
  const f = [{ key: 'attack', label: '공격력' }, { key: 'critChance', label: '크리티컬 확률 %' }, { key: 'power.shown', label: '게임 전투력 (억 단위)' }]
  const r = readAi('여기요\n```json\n{"공격력": "123,456", "크리티컬확률 %": 85.5, "게임 전투력 (억 단위)": "1조", "몰라": 1, "attack2": "x"}\n```', f, ['power.shown'])
  expect(r.vals).toEqual({ attack: 123456, critChance: 85.5, 'power.shown': 10000 })
  expect(r.unknown).toEqual(['몰라', 'attack2'])
})

test('readAi: 복사하며 섞인 \\ 줄바꿈·&#x20;·둥근 따옴표', () => {
  const f = [{ key: 'attack', label: '공격력' }, { key: 'mainStat', label: 'STR' }]
  const r = readAi('{\\\n&#x20; "공격력": 282450000,\\\n&#x20; “STR”: 113352\\\n}', f)
  expect(r.vals).toEqual({ attack: 282450000, mainStat: 113352 })
})
