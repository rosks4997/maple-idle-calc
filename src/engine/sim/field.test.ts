import { expect, test } from 'vitest'
import { fieldRun, type Area, type FieldStage } from './field'

// 1초마다 10 피해. 3마리(HP 10)가 한곳에 나오는 도전: 대상 수가 클리어 시간을 가름
const log: [number, number, number, number][] = Array.from({ length: 60 }, (_, i) => [i * 1000, 10, 0, 1])
const rush: FieldStage = { start: [0, 0], camps: [{ x: 1000, y: 0, init: 0, cool: 0, abs: false, mobs: [{ hp: 10, mul: 1, n: 3 }] }], maxAcc: 0, endMs: 60000 }
const area = (n: number): Area => [n, 2000, 0, 500, 500]
test('일반 도전: 범위 대상 수만큼 함께 맞고, 다 잡으면 클리어', () => {
  expect(fieldRun(rush, log, 60000, () => area(3), area(3)).clearMs).toBe(100)
  expect(fieldRun(rush, log, 60000, () => area(1), area(1)).clearMs).toBe(2100)
})
test('사냥: 절대 주기 캠프는 비었을 때만 주기마다 다시 나오고, 멀면 걸어가는 동안 못 때림', () => {
  const hunt: FieldStage = { start: [0, 0], camps: [{ x: 0, y: 0, init: 0, cool: 5000, abs: true, mobs: [{ hp: 10, mul: 1, n: 1 }] }], maxAcc: 0, endMs: 60000 }
  expect(fieldRun(hunt, log, 60000, () => area(1), area(1)).kills).toBe(12) // 0·5·…·55초 (60초에 나온 건 흐름의 다음 타격 전에 끝남: 쉬는 동안 흐름도 멈춤)
  const far = { ...hunt, camps: [{ ...hunt.camps[0], x: 10000 }] }
  const r = fieldRun(far, log, 60000, () => area(1), area(1))
  expect(r.walkMs).toBe(4000) // 2000mm/s로 앞 범위(2000mm) 끝에 닿을 때까지 8000mm
})
