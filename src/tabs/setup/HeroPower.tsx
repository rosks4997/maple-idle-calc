import { useMemo } from 'react'
import heroPower from '../../data/hero-power.json'
import { type StoreData } from '../../state/store'
import { Card, NumberInput, ko } from '../../app/ui'
import { bossWorth } from '../../calc/worth'

// 용사의 힘 단계별 능력치 강화 (docs/hero-power.md, Codex 정리)
export interface HeroSlot { slot: number; stat: string; baseRaw: number; gainPerLevelRaw: number; maxLevel: number; costByTargetLevel: number[]; cumulativeCostByLevel: number[] }
export const HP = heroPower as unknown as {
  stats: Record<string, { name: string; divisor: number; suffix: string }>
  stages: { stage: number; slots: HeroSlot[]; stageBonus: { stat: string; valueRaw: number }[] }[]
}
/** 단계 = 열린 어빌리티 줄 + 1 */
export const stageOf = (store: StoreData) => HP.stages[Math.min((store.ability?.slots ?? 8) + 1, HP.stages.length) - 1]
export const disp = (stat: string, raw: number) => raw / (HP.stats[stat]?.divisor ?? 1)
const show = (stat: string, raw: number) => `${(+disp(stat, raw).toFixed(3)).toLocaleString()}${HP.stats[stat]?.suffix ?? ''}`
const gainText = (v: number) => v > 0.0005 ? `+${v.toFixed(v < 0.1 ? 3 : 2)}%` : '—'

export default function HeroPower({ store, update }: { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }) {
  const st = stageOf(store)
  const lv = store.ability?.hero ?? {}
  // 모달 열고 닫기(로컬 상태)마다 보스 시뮬을 다시 돌려 폰에서 1~2초 걸리던 것 → 저장 데이터가 바뀔 때만
  const { gainCode, hasStats } = useMemo(() => bossWorth(store, undefined, undefined, undefined, undefined, { noMp: true }), [store])
  const worth = (stat: string, raw: number) => gainCode(stat, disp(stat, raw))
  const rows = st.slots.map(s => {
    const l = Math.min(lv[s.stat] ?? 0, s.maxLevel)
    const next = l < s.maxLevel ? { w: worth(s.stat, s.gainPerLevelRaw), cost: s.costByTargetLevel[l + 1] } : null
    return { s, l, next, eff: next && next.cost ? next.w / next.cost * 1e4 : -1, toMax: s.cumulativeCostByLevel[s.maxLevel] - s.cumulativeCostByLevel[l] }
  })
  const best = [...rows].sort((a, b) => b.eff - a.eff)[0]
  const left = rows.reduce((t, r) => t + r.toMax, 0)
  return (
    <Card title={`용사의 힘 ${st.stage}단계 강화`} sub={`지금 단계 레벨을 넣으면 다음 1레벨의 보스전 딜 증가 ÷ 증표로 줄 세워요. 남은 증표 ${ko(left)}개로 단계 완성`}>
      <div className="stack">
        {hasStats && best?.eff > 0 && <div className="notice">다음 강화: <b>{HP.stats[best.s.stat].name}</b> (1만 증표당 {gainText(best.eff)})</div>}
        {rows.map(r => (
          <div key={r.s.slot} className="hero-row" data-good={r === best && r.eff > 0 || undefined}>
            <span><b>{HP.stats[r.s.stat]?.name}</b> <small className="hint">{show(r.s.stat, r.s.baseRaw + r.s.gainPerLevelRaw * r.l)} · 레벨당 +{show(r.s.stat, r.s.gainPerLevelRaw)}</small></span>
            <NumberInput min={0} max={r.s.maxLevel} value={r.l} aria-label={`${HP.stats[r.s.stat]?.name} 레벨`}
              onValue={v => update(d => { d.ability = { level: 1, slots: 8, ...d.ability, hero: { ...d.ability?.hero, [r.s.stat]: Math.max(0, Math.min(v, r.s.maxLevel)) } } })} />
            <small className="hint">/{r.s.maxLevel} · {r.next ? `다음 ${ko(r.next.cost)}개 → ${gainText(r.next.w)}${r.eff > 0 ? ` (1만당 ${gainText(r.eff)})` : ' (딜 무관)'}` : '최대'}</small>
          </div>
        ))}
        {st.stageBonus.length > 0 && <p className="hint">단계 보너스: {st.stageBonus.map(b => `${HP.stats[b.stat]?.name} +${show(b.stat, b.valueRaw)}`).join(', ')}</p>}
        <p className="hint">단계가 오르면 레벨은 0부터 (이전 값은 기본값에 포함)</p>
      </div>
    </Card>
  )
}
