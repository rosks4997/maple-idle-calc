// 기기 간 동기화: 동기화 서버(scripts/sync_server.py, 개인 배포에만)의 /api. 서버가 없으면(로컬 미리보기·공개판) 조용히 꺼짐.
// 판(rev)을 맞춰 올리므로 두 기기가 서로 덮어쓰지 않음. 둘 다 바뀌었으면 사용자가 고름.
import { useEffect, useRef, useState } from 'react'
import { hasSaved, parse, type StoreData } from './store'

const URL_ = 'api/store'
export type Rev = { rev: number; at: string; size: number }
/** NAS에 남은 최근 판 목록 (되돌리기) */
export const listRevs = (): Promise<Rev[]> => fetch('api/revs', { cache: 'no-store' }).then(r => r.ok ? r.json() : [])
const META = 'maple-idle-calc:sync'
type Meta = { rev: number; dirty: boolean }
type Remote = { rev: number; data: StoreData | null }
export type SyncState = { status: 'off' | 'ok' | 'saving' | 'conflict'; at?: number; remote?: Remote }

const readMeta = (): Meta => {
  try { const m = JSON.parse(localStorage.getItem(META) ?? ''); if (typeof m?.rev === 'number') return m } catch { /* 처음 */ }
  return { rev: 0, dirty: hasSaved() } // 이 기기에만 있던 데이터 = 아직 안 올린 것
}
const writeMeta = (m: Meta) => { try { localStorage.setItem(META, JSON.stringify(m)) } catch { /* 저장소 막힘 */ } }

/**
 * 받은 서버 판과 이 기기 상태로 할 일. 판이 어긋나면 서버를 그냥 덮지 않음:
 * 이 기기 판이 서버보다 높으면(서버를 되돌렸거나 예전 서버 기록이 남은 브라우저) 사용자가 고름
 */
export function decide(meta: Meta, r: Remote): 'take' | 'push' | 'conflict' | 'ok' {
  if (!r.data) return 'push' // 서버가 비어 있음
  if (r.rev === meta.rev) return meta.dirty ? 'push' : 'ok'
  if (r.rev > meta.rev && !meta.dirty) return 'take'
  return 'conflict'
}

export function useSync(store: StoreData, replace: (d: StoreData) => void) {
  const [meta] = useState(readMeta) // 같은 객체를 고쳐 씀 (렌더와 무관)
  const [state, setState] = useState<SyncState>({ status: 'off' })
  const latest = useRef(store)
  const seq = useRef(0) // 편집 번호: 올리는 사이 또 고쳤으면 다시 올림
  const skip = useRef(true) // 처음 불러온 값·서버에서 받은 값은 편집이 아님
  const timer = useRef(0)
  const off = useRef(false)
  const pulled = useRef(false) // 첫 받기 전 변경(개인 백업 자동 채움)은 편집으로 안 셈

  const setMeta = (m: Partial<Meta>) => { Object.assign(meta, m); writeMeta(meta) }
  const take = (r: Remote) => {
    if (!r.data) return
    skip.current = true
    setMeta({ rev: r.rev, dirty: false })
    replace(parse(JSON.stringify(r.data)))
    setState({ status: 'ok', at: Date.now() })
  }
  const push = async (force?: number) => {
    const mySeq = seq.current
    setState(s => ({ ...s, status: 'saving' }))
    try {
      const res = await fetch(URL_, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ base: force ?? meta.rev, data: latest.current }) })
      const body = await res.json()
      if (res.status === 409) return setState({ status: 'conflict', remote: body })
      if (!res.ok) throw new Error()
      setMeta({ rev: body.rev, dirty: seq.current !== mySeq })
      setState({ status: 'ok', at: Date.now() })
      if (meta.dirty) schedule()
    } catch { setState({ status: 'off' }) }
  }
  const schedule = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => push(), 1500) }
  const pull = async () => {
    try {
      const res = await fetch(URL_, { cache: 'no-store' }).finally(() => { pulled.current = true })
      const r: Remote = await res.json()
      if (!res.ok || typeof r.rev !== 'number') throw new Error()
      off.current = false
      const d = decide(meta, r)
      if (d === 'take') return take(r)
      if (d === 'conflict') return setState({ status: 'conflict', remote: r })
      if (d === 'push') return push(r.rev)
      setState({ status: 'ok', at: Date.now() })
    } catch { off.current = true; setState({ status: 'off' }) }
  }

  useEffect(() => {
    latest.current = store
    if (skip.current || !pulled.current) { skip.current = false; return }
    seq.current++
    setMeta({ dirty: true })
    if (!off.current) schedule()
  }, [store]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (import.meta.env.MODE === 'share') return // 공유판: 동기화 서버 없음
    pull() // eslint-disable-line react-hooks/set-state-in-effect -- 서버에서 받은 뒤에만 바뀜
    const onShow = () => { if (document.visibilityState === 'visible') pull() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    state,
    /** 사용자 편집 알림 (App의 update·불러오기·되돌리기): 첫 받기 전이면 바로 '안 올림'으로 기록 → 받을 때 충돌 검사.
     *  바로 기록해야 첫 요청이 실패한 채 앱을 닫아도 다음에 서버 판으로 덮이지 않음 (A19) */
    touch: () => { if (!pulled.current) setMeta({ dirty: true }) },
    /** 충돌: 다른 기기 것 받기 */
    takeRemote: () => state.remote && take(state.remote),
    /** 충돌: 이 기기 것으로 서버 덮기 */
    keepLocal: () => state.remote && push(state.remote.rev),
    /** 예전 판으로 되돌리기: 그 판을 받아 새 편집으로 올림 (지금 판도 기록에 남음) */
    restore: async (rev: number) => {
      const r: Remote = await (await fetch(`${URL_}?rev=${rev}`, { cache: 'no-store' })).json()
      if (r.data) replace(parse(JSON.stringify(r.data)))
    },
  }
}
