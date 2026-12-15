import type { StoreData } from '../state/store'
import { pctOf } from '../tabs/boss/SimCharts'
import { useCalc } from '../calc/useCalc'

/** 모든 탭 위: 지금 세팅의 핵심 결과 (깰 수 있는 최고 챕터 보스, 그 다음 보스 진행도). 누르면 보스 탭 (스탯이 없으면 캐릭터 탭) */
export default function Summary({ store, onOpen, onEmpty, noNext }: { store: StoreData; onOpen: () => void; onEmpty: () => void; noNext?: boolean }) {
  const { res: r, stale, err } = useCalc('summary', store, [store]) // 워커에서 (src/calc/calc.ts summaryOf)
  if (err) return <button className="summary" onClick={onOpen}><span>계산 실패: {err} (새로고침해 보세요)</span></button>
  // 계산 중에도 결과와 같은 높이: 결과가 와도 아래가 안 밀림
  if (!r) return <button className="summary stale" onClick={onOpen} aria-busy><span>최고 클리어 예상 · 계산 중</span><b>…</b></button>
  if (!r.ok) return <button className="summary" onClick={onEmpty}><span>스탯 입력하러 가기 → 넣으면 깰 수 있는 챕터 보스를 계산해요</span></button>
  return (
    <button className={stale ? 'summary stale' : 'summary'} onClick={onOpen} aria-busy={stale}>
      <span>최고 클리어 예상{stale && ' · 다시 계산 중'}</span>
      <b>{r.best ?? '없음'}</b>
      {r.next && !noNext && <>
        <span className="summary-next">다음 {r.next} · HP {pctOf(1 - r.done)} 남음</span>
        <i className="summary-bar"><i style={{ width: `${Math.min(100, r.done * 100)}%` }} /></i>
      </>}
    </button>
  )
}
