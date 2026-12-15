import { useState } from 'react'
import companionsJson from '../data/companions.json'
import relicData from '../data/relics.json'
import type { CALC } from '../calc'
import { verdict } from '../combo'
import { activeId, findPreset, SUB_COMPANION_SLOTS, type CompanionPreset, type RelicPreset, type StoreData } from '../store'
import { Button, Card, ThumbRow, useIcons } from '../ui'
import { calc } from '../useCalc'
import type { bossWorth, CustomTarget } from '../worth'
import { big, pctOf } from './SimCharts'

type W = ReturnType<typeof bossWorth>
interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; stage: string; custom?: CustomTarget; relicId: string; summonAt?: number; auto?: boolean; bw: W }

const COMPS = new Map((companionsJson as unknown as { id: string; name: string; grade: string }[]).map(c => [c.id, c]))
const COMP = new Map([...COMPS].map(([id, c]) => [id, `${c.name}(${c.grade})`]))
const RELIC = new Map((relicData as { id: string; grade: string }[]).map(r => [r.id, r.grade]))
const compName = (id: string | null | undefined) => id ? COMP.get(id) ?? id : '없음'
type R = { total: number; kill: number | null; done: number | null }
const rText = (v: R) => v.done == null ? `총 피해 ${big(v.total)}` : v.kill != null ? `클리어 · 약 ${Math.ceil(v.kill)}초` : `실패 · HP ${pctOf(v.done)} 깎음`
const vText = (w: W) => { const v = verdict(w); return rText({ total: w.sim?.total ?? 0, kill: v?.kill ?? null, done: v ? v.done : null }) }
type Res = ReturnType<(typeof CALC)['combo']>

/** 보유한 유물·동료로 조합만 바꿔 시뮬 (보스 탭에서 고른 보스·소환 시점 그대로) */
export default function ComboCard({ store, update, stage, custom, relicId, summonAt, auto, bw }: Props) {
  const [combo, setCombo] = useState<({ key: string } & Res) | 'busy' | null>(null)
  // 계산 조건: 보스·소환 + 보유·레벨·스탯·스킬·장비. 적용 대상(유물 장착·동료 프리셋)은 빼서 적용 뒤에도 결과가 남음 (A15)
  const key = JSON.stringify([stage, custom, relicId, summonAt, store.profile, store.inventory, store.gear, store.settings,
    store.presets.stats, store.presets.skill, store.presets.gear])
  const cb = combo && combo !== 'busy' && combo.key === key ? combo : null
  const icons = useIcons()
  // 적용하면 지금 조합(bw)이 추천과 같아져서 버튼 숨김 (현상수배는 서브 순서 = 소환 순서라 순서까지 비교)
  const sameComp = !!cb && cb.comp.ov.main === bw.main && cb.comp.ov.subs!.join() === bw.team.filter(x => x !== bw.main).join()
  const relicRow = (ids: string[]) => ids.map(id => ({ src: icons?.relics[id], grade: RELIC.get(id), pixel: true, label: id, sub: `★${store.inventory.relics[id]?.awakening ?? 0}` }))
  const compRow = (ids: (string | null | undefined)[], mainFirst = false) => ids.filter((x): x is string => !!x).map((id, i) => ({ src: icons?.companions[id], grade: COMPS.get(id)?.grade, label: COMPS.get(id)?.name ?? id, sub: mainFirst && i === 0 ? '메인' : `Lv.${store.inventory.companions[id] ?? 0}` }))
  // 워커에서 (메인 스레드에서 돌면 동료 많을 때 화면이 0.5초 넘게 멈춤, I01)
  const run = () => {
    setCombo('busy')
    calc('combo', { store, stage, custom, relicId, summonAt, auto }, true).then(r => setCombo({ key, ...r }), err => { setCombo(null); alert(`조합 추천 실패: ${err.message ?? err}`) })
  }
  return (
    <Card title="유물·동료 조합 추천" sub="위에서 고른 보스·동료 소환 시점 그대로, 보유한 유물·동료로 조합만 바꿔 시뮬">
      <div className="stack">
        <Button disabled={combo === 'busy'} onClick={run}>{combo === 'busy' ? '계산 중…' : '조합 추천 계산'}</Button>
        {cb && <>
          <div className="stack">
            <b>유물 {cb.relic.ov.relics!.join() === bw.relics.join() ? '· 지금 세트가 가장 좋아요' : ''}</b>
            <ThumbRow items={relicRow(cb.relic.ov.relics!)} />
            <small className="hint">{rText(cb.relic)}{cb.relic.at != null && cb.relic.at !== summonAt ? ` · 소환 ${cb.relic.at / 1000}초 기준` : ''} (지금 {vText(bw)})</small>
            {cb.relic.ov.relics!.join() !== bw.relics.join() && <Button variant="ghost" onClick={() => update(d => { findPreset<RelicPreset>(d, 'relic', relicId).data.equipped = [...cb.relic.ov.relics!] }, '유물 장착을 바꿨어요')}>
              '{findPreset(store, 'relic', relicId).name}' 유물 프리셋에 적용</Button>}
          </div>
          <div className="stack">
            <b>동료 {sameComp ? '· 지금 조합이 가장 좋아요' : ''}</b>
            <ThumbRow items={compRow([cb.comp.ov.main, ...cb.comp.ov.subs!], !!cb.comp.ov.main)} />
            <small className="hint">{rText(cb.comp)}{cb.comp.at != null && cb.comp.at !== summonAt ? ` · 소환 ${cb.comp.at / 1000}초 기준` : ''} (지금 {vText(bw)}, 메인 {compName(bw.main)})</small>
            {!sameComp && <Button variant="ghost" onClick={() => update(d => {
              const p = findPreset<CompanionPreset>(d, 'companion', activeId(d, 'companion')).data
              p.main = cb.comp.ov.main ?? null
              p.subs = Array.from({ length: SUB_COMPANION_SLOTS }, (_, i) => cb.comp.ov.subs![i] ?? null)
            }, '동료 조합을 바꿨어요')}>연결된 동료 프리셋에 적용</Button>}
          </div>
        </>}
        <small className="hint">
          유물: 지금 세트에서 한 개씩 넣기·바꾸기로 오르는 동안 반복 (콘텐츠 전용 유물은 잠재만). 동료: 서브는 하나씩 붙여 가며 시뮬, 메인은 보유 동료마다 소환까지 시뮬, 마지막에 서브 한 칸씩 바꿔 보기. 소환 시점이 자동 추천이면 조합마다 소환 시점도 다시 찾음.
          서브 칸 수 = 동료 탭의 개방 서브 칸. 안 넣은 것: 성배·낡은 오르골, 확률 받는 피해 증가는 평균 중첩.
          적용해도 적어 둔 스탯은 그대로 두고, 스탯을 적을 때 낀 유물·동료 몫을 빼고 새 것을 더해 계산해요. 게임에서 바꾼 뒤 스탯창을 다시 적으면 더 정확해요.
        </small>
      </div>
    </Card>
  )
}
