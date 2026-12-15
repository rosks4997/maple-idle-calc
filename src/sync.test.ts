import { expect, test } from 'vitest'
import { decide } from './sync'
import { emptyStore } from './store'

test('동기화: 판이 어긋나면 서버를 그냥 덮지 않음', () => {
  const data = emptyStore()
  expect(decide({ rev: 80, dirty: false }, { rev: 70, data })).toBe('conflict') // 예전 서버 기록이 남은 브라우저
  expect(decide({ rev: 0, dirty: true }, { rev: 70, data })).toBe('conflict') // 처음 연결한 기기에 데이터가 있음
  expect(decide({ rev: 60, dirty: false }, { rev: 70, data })).toBe('take')
  expect(decide({ rev: 70, dirty: true }, { rev: 70, data })).toBe('push')
  expect(decide({ rev: 70, dirty: false }, { rev: 70, data })).toBe('ok')
  expect(decide({ rev: 0, dirty: false }, { rev: 0, data: null })).toBe('push')
})
