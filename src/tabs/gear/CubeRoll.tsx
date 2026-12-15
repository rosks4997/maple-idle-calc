import { type GearPot, type GearSlot } from '../../state/store'
import { Button, Field, Fold, Select, ko } from '../../app/ui'
import { G, PotEditor, TOPS, disp, gainText, label, look, pct, potName, potSum, show, type LineWorth } from './gearData'

export interface Roll { part: string; kind: 'pot' | 'add'; name: string; draft?: GearPot; used: number; undo?: GearPot } // undo = 직전 적용 전 옵션
interface Props {
  r: Roll; setRoll: (fn: Roll | ((x: Roll | null) => Roll | null)) => void; cur?: GearPot; lw: LineWorth
  top: number; setTop: (t: number) => void; set: (part: string, fn: (g: GearSlot) => void) => void
}

/** 큐브 돌리는 중: 새로 나온 결과를 바로 넣고 멈출지 판단 */
export default function CubeRoll({ r, setRoll, cur, lw, top, setTop, set }: Props) {
  if (!cur) return null
  const curW = potSum(lw, cur), o = look(lw, r.part, cur, top, curW) // 목표 기준은 지금 등급 분포
  const d = r.draft
  const filled = !!d && d.lines.every(Boolean)
  const newW = potSum(lw, d)
  const no = d ? look(lw, r.part, d, top, newW) : undefined
  const same = !!d && JSON.stringify(d) === JSON.stringify(cur)
  const next = (apply: boolean) => {
    if (apply && d) set(r.part, g => { g[r.kind] = d })
    setRoll({ ...r, used: r.used + 1, undo: apply ? cur : undefined })
  }
  return (
    <div className="stack">
      <div className="item-title">{r.name} {r.kind === 'pot' ? '잠재' : '에디셔널'} 돌리기 {r.used > 0 && <small className="hint">· 이번에 {r.used}개</small>}</div>
      <Field label="목표">
        <Select value={top} onChange={e => setTop(+e.target.value)}>
          {TOPS.map(t => <option key={t} value={t}>상위 {pct(t)} = {gainText(look(lw, r.part, cur, t, curW).t)} 이상</option>)}
        </Select>
      </Field>
      <div className="compare stack" style={{ gap: 4 }}>
        <div className="kv"><span>지금 {potName(cur.grade)} · 상위 {pct(o.atLeast)}</span><b>{gainText(curW)}</b></div>
        <small className="hint">{cur.lines.filter(Boolean).map(l => `${label(l!.stat)} ${show(l!.stat, l!.value)}`).join(' · ')}</small>
        {/* 추천 목록 줄에서 옮겨 옴 */}
        {(() => { const u = G.potential.upgrade[r.kind === 'pot' ? 'normal' : 'additional'][r.part]?.[cur.grade]; return (
          <small className="hint">기억하기 1회 기대 {gainText(o.keepGain)} · 더 좋을 확률 {pct(o.pBetter)}{u?.next ? ` · 등급 업 ${pct(u.p)} (${u.count}회 보장)` : ''}</small>
        ) })()}
      </div>
      <Fold title={`좋은 옵션 보기 (${potName(cur.grade)} ${r.name}, 내 스탯 기준)`}>
        <div className="bars">
          {[...new Set((G.potential.byPart[r.part]?.[cur.grade]?.[0] ?? []).map(o => o.stat))].map(stat => {
            const os = (G.potential.byPart[r.part]?.[cur.grade] ?? []).map(l => l.filter(o => o.stat === stat))
            const v = Math.max(...os.flat().map(o => disp(stat, o.raw)))
            return { stat, v, w: lw(stat, v), p: os[0].reduce((t, o) => t + o.p, 0) }
          }).filter(x => x.w > 0).sort((x, y) => y.w - x.w).map(x => (
            <div key={x.stat} className="bar"><span>{label(x.stat)} {show(x.stat, x.v)}</span><b>{gainText(x.w)} · 첫 줄 {pct(x.p)}</b></div>
          ))}
        </div>
      </Fold>
      <PotEditor title="새로 나온 옵션" part={r.part} pot={d} locked="" onChange={p => setRoll({ ...r, draft: p })} />
      {d && !same && filled && no && (
        <div className="roll-verdict" data-good={newW >= o.t - 1e-9 || undefined}>
          <b>{newW >= o.t - 1e-9 ? '목표 달성 — 멈추세요' : `계속 (목표까지 평균 ${o.tries < 1e4 ? ko(Math.round(o.tries)) : '많은'}개)`}</b>
          <div className="grid g3" style={{ gap: 4 }}>
            <span><small>지금</small><br /><b>{gainText(curW)}</b></span>
            <span><small>새 결과 · 상위 {pct(no.atLeast)}</small><br /><b>{gainText(newW)}</b></span>
            <span><small>차이</small><br /><b>{newW >= curW ? '+' : ''}{(newW - curW).toFixed(3)}%p</b></span>
          </div>
          <small>기억하기를 켰다면: {newW > curW + 1e-9 ? '새 옵션 선택' : '이전 옵션 유지'}</small>
        </div>
      )}
      {/* 판정이 없을 때도 버튼 위치가 같도록 두 버튼 같은 폭 */}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Button disabled={!d || same} onClick={() => { next(false); setRoll(x => x && { ...x, draft: cur }) }}>이전 유지</Button>
        <Button variant="primary" disabled={!d || same} onClick={() => next(true)}>새 옵션 적용</Button>
      </div>
      {r.undo && <div><Button size="sm" variant="ghost" onClick={() => { const u = r.undo!; set(r.part, g => { g[r.kind] = u }); setRoll({ ...r, undo: undefined, draft: cur, used: Math.max(0, r.used - 1) }) }}>직전 적용 되돌리기</Button></div>}
      <small className="hint">새 결과를 넣으면 바로 판정. 적용하면 장비 기록이 바뀌고, 다음 결과를 이어서 넣으면 돼요.</small>
    </div>
  )
}
