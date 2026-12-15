// 무거운 계산은 워커에서 (화면이 안 멈춤). 계산 내용은 src/calc/calc.ts
import { useEffect, useState } from 'react'
import type { CALC, CalcKind } from './calc'

type Out<K extends CalcKind> = ReturnType<(typeof CALC)[K]>
type In<K extends CalcKind> = Parameters<(typeof CALC)[K]>[0]
const make = () => new Worker(new URL('./calc.worker.ts', import.meta.url), { type: 'module' })
let shared: Worker | null = null, seq = 0
const waiting = new Map<number, (r: { ok?: unknown; err?: string }) => void>()

/** 한 번 계산. dedicated = 오래 걸리는 것(추천 세팅)은 따로 띄워 다른 계산을 막지 않게 */
export function calc<K extends CalcKind>(kind: K, args: In<K>, dedicated = false): Promise<Out<K>> {
  return new Promise((resolve, reject) => {
    const id = ++seq, done = (r: { ok?: unknown; err?: string }) => r.err != null ? reject(new Error(r.err)) : resolve(r.ok as Out<K>)
    if (dedicated) {
      const w = make()
      w.onmessage = e => { w.terminate(); done(e.data) }
      w.onerror = e => { w.terminate(); reject(e) }
      w.postMessage({ id, kind, args })
      return
    }
    if (!shared) {
      shared = make()
      shared.onmessage = e => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id) }
      // 워커가 죽으면(배포 뒤 옛 파일 등) 기다리던 것 모두 실패로, 다음 계산 때 새로 띄움
      shared.onerror = e => { e.preventDefault(); shared?.terminate(); shared = null; for (const f of waiting.values()) f({ err: e.message || '계산 워커 오류' }); waiting.clear() }
    }
    waiting.set(id, done)
    shared.postMessage({ id, kind, args })
  })
}

/**
 * deps가 바뀌면 (잠깐 쉬었다가) 워커에서 다시 계산. 끝날 때까지는 이전 결과 (처음엔 undefined). 쉬는 동안 또 바뀌면 앞의 것은 안 보냄.
 * stale = 보이는 결과가 지금 입력 것이 아님 (다시 계산 중·실패), err = 마지막 계산 실패 이유
 */
export function useCalc<K extends CalcKind>(kind: K, args: In<K>, deps: unknown[]): { res: Out<K> | undefined; stale: boolean; err?: string } {
  const [st, setSt] = useState<{ res?: Out<K>; deps?: unknown[]; err?: string }>({})
  useEffect(() => {
    let live = true
    const t = setTimeout(() => calc(kind, args).then(
      v => { if (live) setSt({ res: v, deps }) },
      e => { if (live) setSt(s => ({ ...s, err: String(e?.message ?? e) })) }), 150)
    return () => { live = false; clearTimeout(t) }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  const stale = !st.deps || st.deps.length !== deps.length || st.deps.some((x, i) => x !== deps[i])
  return { res: st.res, stale, err: stale ? st.err : undefined }
}
