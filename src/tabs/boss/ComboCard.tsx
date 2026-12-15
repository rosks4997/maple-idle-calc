import { useState } from 'react'
import companionsJson from '../../data/companions.json'
import relicData from '../../data/relics.json'
import type { CALC } from '../../calc/calc'
import { score, verdict } from '../../calc/combo'
import { activeId, findPreset, SUB_COMPANION_SLOTS, type CompanionPreset, type RelicPreset, type StoreData } from '../../state/store'
import { Button, Card, ThumbRow, useIcons } from '../../app/ui'
import { calc } from '../../calc/useCalc'
import type { bossWorth, CustomTarget } from '../../calc/worth'

type W = ReturnType<typeof bossWorth>
type Kind = 'relic' | 'comp'
interface Props { kind: Kind; store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; stage: string; custom?: CustomTarget; relicId: string; summonAt?: number; auto?: boolean; bw: W }

const COMPS = new Map((companionsJson as unknown as { id: string; name: string; grade: string }[]).map(c => [c.id, c]))
const RELIC = new Map((relicData as { id: string; grade: string }[]).map(r => [r.id, r.grade]))
type R = { total: number; score: number; kill: number | null; done: number | null }
/** 지금 결과는 보스 탭 위 판정에 있으니, 카드엔 바꾸면 달라지는 것만: 딜 증가 + 클리어 여부·시간 변화 */
// 길드 콘텐츠는 딜 총합이 아니라 그 콘텐츠 판정으로 (토벌전 점수, 현상수배 구슬·약점·단계 보정 뒤 깎은 HP) — 총합으로 보이면 반대 방향이 나옴 (Codex 2차 ③)
export const gainText = (r: R, w: W) => {
  const v = verdict(w), base = w.sim?.total ?? 0
  const pct = (a: number, b: number) => `${b >= a ? '+' : ''}${(b / a * 100 - 100).toFixed(2)}%`
  if (w.guild === 'boss') { const a = score(w); return a ? `점수 ${Math.floor(a).toLocaleString()} → ${Math.floor(r.score).toLocaleString()} (${pct(a, r.score)})` : '' }
  const dmg = w.guild !== 'wolf' ? (base ? `딜 ${pct(base, r.total)}` : '') : v && r.done != null && r.kill == null ? `HP ${(v.done * 100).toFixed(2)}% → ${(r.done * 100).toFixed(2)}% 깎음` : ''
  if (r.kill == null) return dmg
  return [dmg, v?.kill != null ? `클리어 ${Math.ceil(v.kill)}초 → ${Math.ceil(r.kill)}초` : `클리어 가능 · 약 ${Math.ceil(r.kill)}초`].filter(Boolean).join(' · ')
}
type Res = ReturnType<(typeof CALC)['combo']>

// 계산 방법·가정은 보스 탭 추천 세팅 맨 아래 '계산 방법 · 가정'에 모음 (카드마다 길게 쓰던 것)
const TEXT = {
  relic: { title: '유물 조합 추천', sub: '보유 유물 중 이 보스에 가장 좋은 세트' },
  comp: { title: '동료 조합 추천', sub: '보유 동료 중 이 보스에 가장 좋은 메인·서브' },
}

/** 보유 유물 또는 동료로 조합만 바꿔 시뮬. 지금 ↔ 추천을 위아래로, 새로 들어가는 것은 테두리 */
export default function ComboCard({ kind, store, update, stage, custom, relicId, summonAt, auto, bw }: Props) {
  const [res, setRes] = useState<({ key: string } & Res) | 'busy' | null>(null)
  // 계산 조건: 보스·소환 + 보유·레벨·스탯·스킬·장비. 적용 대상(유물 장착·동료 프리셋)은 빼서 적용 뒤에도 결과가 남음 (A15)
  const key = JSON.stringify([stage, custom, relicId, summonAt, store.profile, store.inventory, store.gear, store.settings,
    store.presets.stats, store.presets.skill, store.presets.gear])
  const r = res && res !== 'busy' && res.key === key ? res : null
  const icons = useIcons()
  const isRelic = kind === 'relic'
  const nowSubs = bw.team.filter(x => x !== bw.main)
  const now = isRelic ? bw.relics : [bw.main, ...nowSubs].filter((x): x is string => !!x)
  const rec = !r ? null : isRelic ? r.ov.relics! : [r.ov.main, ...r.ov.subs!].filter((x): x is string => !!x)
  // 유물은 세트만, 동료는 메인·순서까지 같아야 같은 조합 (현상수배는 서브 순서 = 소환 순서)
  const same = !!r && (isRelic ? [...rec!].sort().join() === [...now].sort().join() : r.ov.main === bw.main && r.ov.subs!.join() === nowSubs.join())
  const row = (ids: string[], main: boolean, before?: string[]) => ids.map((id, i) => isRelic
    ? { src: icons?.relics[id], grade: RELIC.get(id), pixel: true, label: id, sub: `★${store.inventory.relics[id]?.awakening ?? 0}`, mark: before && !before.includes(id) }
    : { src: icons?.companions[id], grade: COMPS.get(id)?.grade, label: COMPS.get(id)?.name ?? id, sub: main && i === 0 ? '메인' : `Lv.${store.inventory.companions[id] ?? 0}`, mark: before && !before.includes(id) })
  const nameOf = (id: string) => isRelic ? id : COMPS.get(id)?.name ?? id
  const target = isRelic ? findPreset(store, 'relic', relicId).name : findPreset(store, 'companion', activeId(store, 'companion')).name
  // 워커에서 (메인 스레드에서 돌면 동료 많을 때 화면이 0.5초 넘게 멈춤, I01)
  const run = () => {
    setRes('busy')
    calc('combo', { kind, store, stage, custom, relicId, summonAt, auto }, true).then(x => setRes({ key, ...x }), err => { setRes(null); alert(`조합 추천 실패: ${err.message ?? err}`) })
  }
  const apply = () => update(d => {
    if (isRelic) { findPreset<RelicPreset>(d, 'relic', relicId).data.equipped = [...r!.ov.relics!]; return }
    const p = findPreset<CompanionPreset>(d, 'companion', activeId(d, 'companion')).data
    p.main = r!.ov.main ?? null
    p.subs = Array.from({ length: SUB_COMPANION_SLOTS }, (_, i) => r!.ov.subs![i] ?? null)
  }, isRelic ? '유물 장착을 바꿨어요' : '동료 조합을 바꿨어요')
  const t = TEXT[kind]
  return (
    <Card title={t.title} sub={t.sub}>
      <div className="stack">
        <div className="compare-label"><span>지금 · {target}</span></div>
        <ThumbRow items={row(now, !isRelic && !!bw.main)} />
        {r && (same ? <small className="hint">지금 조합이 가장 좋아요.</small> : <>
          <div className="compare-label"><span>추천{r.at != null && r.at !== summonAt ? ` · 소환 ${r.at / 1000}초 기준` : ''}</span><b>{gainText(r, bw)}</b></div>
          <ThumbRow items={row(rec!, !isRelic && !!r.ov.main, now)} />
          {(() => {
            const add = rec!.filter(x => !now.includes(x)), del = now.filter(x => !rec!.includes(x))
            return <div className="stack" style={{ gap: 4 }}>
              {add.length > 0 && <div className="kv"><span>넣기</span><span>{add.map(nameOf).join(', ')}</span></div>}
              {del.length > 0 && <div className="kv"><span>빼기</span><span>{del.map(nameOf).join(', ')}</span></div>}
              {!add.length && !del.length && <div className="kv"><span>메인·순서</span><span>바뀜 (위 배치대로)</span></div>}
            </div>
          })()}
          <Button variant="primary" onClick={apply}>'{target}' {isRelic ? '유물' : '동료'} 프리셋에 적용</Button>
        </>)}
        {/* 결과는 조건(key)이 바뀌면 사라지니, 결과가 있을 땐 다시 계산할 일이 없음 */}
        {!r && <Button disabled={res === 'busy'} onClick={run}>{res === 'busy' ? '계산 중…' : '추천 계산'}</Button>}
      </div>
    </Card>
  )
}
