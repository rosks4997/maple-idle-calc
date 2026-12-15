import { expect, test } from 'vitest'
import { fits, itemAt, itemById, lineGrade } from './gearData'

test('등급만 고르면 그 등급에 있는 가장 가까운 티어 (포켓 레전드리는 3티어뿐)', () => {
  expect(itemAt('Pocket', 'Grade5', 1)?.tier).toBe(3)
  expect(itemAt('EarAccessory', 'Grade5', 1)?.tier).toBe(2)
  expect(itemAt('Pocket', 'Grade5_1', 2)?.tier).toBe(2)
  expect(itemAt('Pocket', 'Grade1', 1)).toBeUndefined()
})

test('출처 이름: 영문 장비 코드 대신 콘텐츠 이름 + 랜덤 부 옵션 줄 수', async () => {
  const { itemById, sourceName } = await import('./gearData')
  expect(sourceName(itemById.get(90101001)!)).toBe('자쿰 레이드 · 부 옵션 0~2줄 + 고정')
  expect(sourceName(itemById.get(91101001)!)).toBe('자쿰 레이드 (솔로) · 부 옵션 1~2줄 + 고정')
  expect(sourceName(itemById.get(110004)!)).toMatch(/^파티 던전 · /)
})

test('잠재 줄 등급: 큰 값 = 잠재 등급, 작은 값 = 한 등급 아래', () => {
  expect(lineGrade('Grade5', [18, 25], 25)).toBe('Grade5')
  expect(lineGrade('Grade5', [18, 25], 18)).toBe('Grade4')
  expect(lineGrade('Grade5', [25], 25)).toBe('Grade5')
})

test('반지 칸: 장비 자기 부위 칸만 (클라이언트 장착 요청, docs/gear-ring-slot.md)', () => {
  const at = (id: number) => itemById.get(id)
  expect(fits(at(100000001), 'Ring')).toBe(true) // 이벤트 반지 = Ring
  expect(fits(at(100000001), 'Ring2')).toBe(false)
  expect(fits(at(110003), 'Ring2')).toBe(false) // 파티 던전 반지1
  expect(fits(at(111001), 'Ring')).toBe(false) // 파티 던전 반지2
})
