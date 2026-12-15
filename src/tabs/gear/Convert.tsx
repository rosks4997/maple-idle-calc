// 부 옵션 변환: 어느 장비의 어느 줄을 돌릴지. 규칙: docs/gear-data.md '부 옵션 변환과 마법 부여'
// 처음 변환한 줄만 계속 변환 가능, 고정 줄 불가, 다른 줄 능력치는 후보 제외, 변환하면 그 줄 마법 부여 사라짐
// ponytail: 후보 옵션·단계는 같은 확률로 봄 (개별 가중치 미확인). 값은 단위 가치 × 값의 선형 근사
import { useMemo, useState } from 'react'
import { optionValues } from '../../engine/growth/gear'
import { PARTS, gearOf, gearSlot, type GearLine, type StoreData } from '../../state/store'
import { Button, Card, Field, Fold, NumberInput, Select, Sheet, Thumb, useIcons } from '../../app/ui'
import type { bossWorth } from '../../calc/worth'
import { G, withHunt, gainText, itemById, label, optStat, show, type Item } from './gearData'

/** 줄 i를 변환했을 때 나올 수 있는 (능력치, 값) 목록. 후보 옵션마다 단계별 값 */
export function outcomes(it: Item, sub: (GearLine | null)[], i: number, level: number, star: number) {
  const others = new Set(sub.flatMap((l, k) => l && k !== i ? [l.stat] : []))
  return it.randomSub.filter(o => !others.has(optStat(o))).map(o => optionValues(o, level, star, 'sub'))
}

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; bw: ReturnType<typeof bossWorth>; hunt: number }

export default function Convert({ store, update, presetId, bw, hunt }: Props) {
  const items = gearOf(store, presetId)
  const rows = PARTS.flatMap(([part, name]) => {
    const e = items[part], it = e?.item ? itemById.get(e.item) : undefined
    if (!it || it.disableChange || !e.level || !G.changeCosts[it.grade]) return []
    const sub = e.sub ?? [], star = store.gear?.[part]?.star ?? 0
    return sub.flatMap((l, i) => {
      if (!l || i < it.fixedSub.length || (e.conv && e.conv.line !== i)) return []
      const n = e.conv?.n ?? 0
      return [{ part, name, i, l, it, n, outs: outcomes(it, sub, i, e.level!, star), cost: G.changeCosts[it.grade][it.tier]?.[Math.min(n + 1, 9) - 1] }]
    })
  })
  // 능력치 1단위당 딜 증가 (후보 최댓값만큼 더해 본 값 ÷ 그 양. 스킬 레벨은 정수라 평균 대신 최댓값)
  const key = [...new Set(['AttackPowerToBoss', ...rows.flatMap(r => [r.l.stat, ...r.outs.map(o => o.stat)])])].sort().join()
  const pu = useMemo(() => {
    const vals = new Map<string, number[]>()
    for (const r of rows) for (const o of r.outs) vals.set(o.stat, [...(vals.get(o.stat) ?? []), ...o.values])
    const m = new Map<string, number>()
    for (const st of key.split(',').filter(Boolean)) {
      const u = Math.max(1, ...(vals.get(st) ?? [10]))
      m.set(st, u ? bw.gainLines([[st, u]]).gain / u : 0)
    }
    return withHunt(m, hunt)
  }, [bw, key, hunt]) // eslint-disable-line react-hooks/exhaustive-deps
  const worth = (stat: string, v: number) => (pu.get(stat) ?? 0) * v
  // 지금 줄의 가치 = 그 줄을 뺐을 때 잃는 딜 (부여 포함 값, 변환하면 부여도 같이 사라짐).
  // 위에 더 얹어 본 단위 가치로 재면 스킬 레벨·MP처럼 비선형인 줄이 틀어짐 (MP가 모자라면 4차 레벨을 더 얹으면 소모만 늘어 음수 → 지금 줄도 음수로 봐 변환을 권하던 것)
  // 보스/일반 몬스터 데미지는 사냥 비중을 섞어야 해서 단위 가치 그대로
  const rowKey = rows.map(r => `${r.l.stat}:${r.l.value}`).join()
  const nowOf = useMemo(() => new Map(rows.map(r => {
    const k = `${r.l.stat}:${r.l.value}`
    return [k, /^AttackPower(ToBoss|ExcludeBoss)$/.test(r.l.stat) ? worth(r.l.stat, r.l.value) : -bw.gainLines([[r.l.stat, -r.l.value]]).gain]
  })), [bw, rowKey, pu]) // eslint-disable-line react-hooks/exhaustive-deps
  const judged = rows.map(r => {
    const now = nowOf.get(`${r.l.stat}:${r.l.value}`) ?? 0
    const all = r.outs.flatMap(o => o.values.map(v => worth(o.stat, v) / r.outs.length / o.values.length))
    const e = all.reduce((a, b) => a + b, 0) - now
    const better = r.outs.reduce((a, o) => a + o.values.filter(v => worth(o.stat, v) > now + 1e-9).length / o.values.length, 0) / r.outs.length
    return { ...r, e, better }
  }).sort((a, b) => b.e - a.e)

  const icons = useIcons()
  // 줄을 누르면 상세 창 (비용·후보·변환 횟수·결과 넣기). 목록엔 판단에 필요한 것만
  const [open, setOpen] = useState('')
  const [pick, setPick] = useState({ stat: '', v: 0 })
  const setConv = (part: string, i: number, n: number) => update(d => {
    const g = gearSlot(d, presetId, part)
    if (g) { if (n > 0) g.conv = { line: i, n }; else delete g.conv }
  })
  /** 변환 결과 넣기: 그 줄을 새 옵션으로 (부여 없음), 횟수 +1 */
  const putResult = (r: (typeof judged)[number]) => update(d => {
    const g = gearSlot(d, presetId, r.part)
    if (!g.sub) return
    g.sub[r.i] = { stat: pick.stat, value: pick.v, ench: 0 }
    g.conv = { line: r.i, n: r.n + 1 }
  })

  if (!judged.length) return <Card title="옵션 변환"><p className="hint">장비 편집 창에 부 옵션을 넣으면 줄별로 계산해요 (변환 불가·고정 줄 제외)</p></Card>
  const idOf = (r: (typeof judged)[number]) => `${r.part}${r.i}`
  const good = judged.filter(r => r.e > 0), keep = judged.filter(r => r.e <= 0)
  const cur = judged.find(r => idOf(r) === open), opts = cur?.outs.find(o => o.stat === pick.stat)
  const row = (r: (typeof judged)[number]) => (
    <button key={idOf(r)} type="button" className="conv-row" data-best={r === good[0] || undefined} onClick={() => { setOpen(idOf(r)); setPick({ stat: '', v: 0 }) }}>
      <Thumb src={icons?.gear[r.it.id] || icons?.parts[r.part]} pixel size={36} />
      <span className="conv-main">
        <b>{r.name} · {label(r.l.stat)} {show(r.l.stat, r.l.value)}</b>
        <small>좋아질 확률 {Math.round(r.better * 100)}% · {r.n + 1}회차{r.l.ench ? ' · 부여 사라짐' : ''}</small>
      </span>
      <b className="conv-gain" data-pos={r.e > 0 || undefined}>{r.e > 0 ? gainText(r.e) : `${r.e.toFixed(2)}%`}</b>
    </button>
  )
  return (
    <Card title="옵션 변환" sub="부 옵션 한 줄 다시 뽑기 · 오른쪽 = 평균 기대 딜 변화, 눌러서 비용·결과 넣기">
      <div className="stack" style={{ gap: 'var(--sp-2)' }}>
        {good.length ? good.map(row) : <p className="hint">지금은 변환해서 평균적으로 이득인 줄이 없어요.</p>}
        {keep.length > 0 && <Fold title={`두는 게 나은 줄 ${keep.length}개 (후보 평균보다 지금이 좋음)`}><div className="stack" style={{ gap: 'var(--sp-2)' }}>{keep.map(row)}</div></Fold>}
        <small className="hint">처음 변환한 줄만 계속 변환할 수 있고, 변환하면 그 줄 마법 부여가 사라져요. 후보 옵션·단계는 같은 확률로 봐요 (미확인 가정).</small>
      </div>
      <Sheet open={!!cur} onClose={() => setOpen('')} title={cur && `${cur.name} · ${label(cur.l.stat)} ${show(cur.l.stat, cur.l.value)}`}>
        {cur && <div className="stack">
          <div className="stack" style={{ gap: 4 }}>
            <div className="kv"><span>평균 기대 딜 변화</span><b>{cur.e > 0 ? gainText(cur.e) : `${cur.e.toFixed(2)}%`}</b></div>
            <div className="kv"><span>지금보다 좋아질 확률</span><b>{Math.round(cur.better * 100)}%</b></div>
            <div className="kv"><span>비용 ({cur.n + 1}회차)</span>{cur.cost ? <span className="row" style={{ gap: 4 }}><Thumb src="/maple/items/GEAR_STONE.png" pixel size={16} />{cur.cost.stones} · 메소 {cur.cost.meso.toLocaleString()}</span> : <span className="hint">자료 없음</span>}</div>
            {cur.l.ench ? <div className="kv"><span>사라지는 마법 부여</span><span>+{show(cur.l.stat, cur.l.ench)}</span></div> : null}
            <div className="kv"><span>후보</span><span>{cur.outs.length}종</span></div>
          </div>
          <Field label="변환 횟수 (처음 변환하면 이 줄로 정해져요)">
            <NumberInput value={cur.n} min={0} onValue={v => setConv(cur.part, cur.i, Math.max(0, Math.round(v)))} />
          </Field>
          <b style={{ fontSize: '.9rem' }}>변환 결과 넣기</b>
          <div className="grid">
            <Select value={pick.stat} aria-label="나온 능력치" onChange={e => setPick({ stat: e.target.value, v: 0 })}>
              <option value="">나온 능력치</option>
              {[...new Set(cur.outs.map(o => o.stat))].map(st => <option key={st} value={st}>{label(st)}</option>)}
            </Select>
            <Select value={pick.v || ''} aria-label="나온 값" disabled={!opts} onChange={e => setPick(p => ({ ...p, v: +e.target.value }))}>
              <option value="">값</option>
              {opts?.values.map(v => <option key={v} value={v}>{show(opts.stat, v)}</option>)}
            </Select>
          </div>
          <Button variant="primary" disabled={!pick.v} onClick={() => { putResult(cur); setOpen('') }}>넣기 (변환 횟수 +1)</Button>
        </div>}
      </Sheet>
    </Card>
  )
}
