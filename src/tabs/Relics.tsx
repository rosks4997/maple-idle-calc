import { useState } from 'react'
import relicData from '../data/relics.json'
import potential from '../data/relic-potential.json'
import PresetBar from '../PresetBar'
import { MAX_RELIC_SLOTS, activeId, findPreset, type OwnedRelic, type PotentialLine, type RelicPreset, type StoreData } from '../store'
import { Badge, Button, Card, Check, Field, Icon, NumberInput, Select, Sheet, Stars, Thumb, byGrade, gradeStyle, useIcons } from '../ui'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }

const relics = byGrade([...relicData].reverse()) // 같은 등급 안에선 데이터 역순
// 잠재 수치 6단계 = 레어·에픽·유니크·레전드리·미스틱(2단계). 클라이언트 ArtifactHiddenForceOptionTable Grade2~6 기준
const POT_GRADES = ['레어', '에픽', '유니크', '레전드리', '미스틱', '미스틱']
const POT_GRADE_LIST = [...new Set(POT_GRADES)]
/** 슬롯별 옵션 → { unit, 오름차순 수치 } */
const potSlots = potential.slots.map(opts => {
  const m = new Map<string, { unit: string; values: number[] }>()
  for (const o of opts) {
    const e = m.get(o.stat) ?? m.set(o.stat, { unit: o.unit, values: [] }).get(o.stat)!
    e.values.push(o.value)
  }
  for (const e of m.values()) e.values.sort((a, b) => a - b)
  return m
})
const potGrade = (slot: number, l: PotentialLine) => POT_GRADES[potSlots[slot].get(l.stat)?.values.indexOf(l.value) ?? -1]
const potValues = (slot: number, stat: string, grade: string) =>
  potSlots[slot].get(stat)?.values.filter((_, i) => POT_GRADES[i] === grade) ?? []
const potLine = (slot: number, stat: string, grade: string): PotentialLine | null => {
  const e = potSlots[slot].get(stat)
  const v = potValues(slot, stat, grade)[0]
  return e && v != null ? { stat, value: v, unit: e.unit } : null
}
const byId = Object.fromEntries(relics.map(r => [r.id, r]))

export default function Relics({ store, update }: Props) {
  const [presetId, setPresetId] = useState(() => activeId(store, 'relic'))
  const [open, setOpen] = useState<string | null>(null)
  const [ownedOnly, setOwnedOnly] = useState(true)
  const [quick, setQuick] = useState(false)
  const icons = useIcons()
  const img = (id: string) => icons?.relics[id]
  const preset = findPreset<RelicPreset>(store, 'relic', presetId)
  const inv = store.inventory
  const ownedList = relics.filter(r => inv.relics[r.id])
  const equipped = preset.data.equipped

  const setOwned = (id: string, fn: (r: OwnedRelic) => void) => update(d => { fn(d.inventory.relics[id]) })
  const setEquipped = (fn: (list: string[]) => string[]) =>
    update(d => { const p = findPreset<RelicPreset>(d, 'relic', preset.id); p.data.equipped = fn(p.data.equipped) })

  const sel = open ? byId[open] : undefined
  // 장착 칸을 누르면 보유 유물을 골라 바로 넣기·바꾸기 (이미 다른 칸에 있으면 자리 바꿈)
  const [slotPick, setSlotPick] = useState<number | null>(null)
  const slotId = slotPick == null ? undefined : equipped[slotPick]
  const pickRelic = (id: string | null) => {
    const i = slotPick!
    setEquipped(list => {
      const l = [...list]
      if (id == null) { l.splice(i, 1); return l }
      const j = l.indexOf(id)
      if (j >= 0) { if (i < l.length) [l[i], l[j]] = [l[j], l[i]] } else if (i < l.length) l[i] = id; else l.push(id)
      return l
    })
    setSlotPick(null)
  }
  const relicDetail = (r: (typeof relics)[number]) => {
    const own = inv.relics[r.id]
    const aw = r.awakenings[Math.min(own?.awakening ?? 0, r.awakenings.length - 1)]
    const isEquipped = equipped.includes(r.id)
    return (
      <div className="item-detail">
        <div className="row">
          <Thumb src={img(r.id)} grade={r.grade} pixel size={48} />
          <div className="grow"><div className="item-title">{r.name} <Badge grade={r.grade} /></div></div>
        </div>
        {!own ? (
          <Button variant="primary" onClick={() => update(d => { d.inventory.relics[r.id] = { awakening: 0, potentials: [null, null, null] } })}>보유 추가</Button>
        ) : (
          <div className="stack" style={{ gap: 'var(--sp-2)' }}>
            <Stars value={own.awakening} max={r.awakenings.length - 1} onChange={v => setOwned(r.id, o => { o.awakening = v })} />
            <Button variant={isEquipped ? 'primary' : undefined}
              disabled={!isEquipped && equipped.length >= inv.relicSlots}
              onClick={() => setEquipped(list => isEquipped ? list.filter(x => x !== r.id) : [...list, r.id])}>
              {isEquipped ? '장착 중 · 해제' : '장착'}
            </Button>
          </div>
        )}
        <p className="hint">보유: {aw.owned}</p>
        <p className="hint">장착: {aw.equip}</p>
        {own && potSlots.map((stats, slot) => {
          const line = own.potentials[slot]
          const grade = line ? potGrade(slot, line) : ''
          const setLine = (l: PotentialLine | null) => setOwned(r.id, o => { o.potentials[slot] = l })
          return (
            <Field key={slot} label={`잠재 ${slot + 1}`}>
              <div className="pot">
                <Select value={grade} aria-label="등급" style={grade ? gradeStyle(grade) : undefined}
                  onChange={e => setLine(e.target.value ? potLine(slot, line?.stat ?? [...stats.keys()][0], e.target.value) : null)}>
                  <option value="">없음</option>
                  {POT_GRADE_LIST.map(g => <option key={g} value={g}>{g}</option>)}
                </Select>
                <Select value={line?.stat ?? ''} disabled={!line} aria-label="옵션"
                  onChange={e => setLine(potLine(slot, e.target.value, grade))}>
                  {!line && <option value="">—</option>}
                  {[...stats.keys()].map(k => <option key={k} value={k}>{k}</option>)}
                </Select>
                <Select value={line?.value ?? ''} disabled={!line || potValues(slot, line.stat, grade).length < 2} aria-label="수치"
                  onChange={e => line && setLine({ ...line, value: +e.target.value })}>
                  {!line && <option value="">—</option>}
                  {line && potValues(slot, line.stat, grade).map(v => <option key={v} value={v}>{v}{line.unit}</option>)}
                </Select>
              </div>
            </Field>
          )
        })}
        {own && <div><Button size="sm" variant="danger" onClick={() => confirm(`${r.name} 보유를 끌까요? 각성·잠재 기록과 모든 프리셋 장착이 지워져요.`) && update(d => {
          delete d.inventory.relics[r.id]
          for (const p of d.presets.relic as { data: RelicPreset }[]) p.data.equipped = p.data.equipped.filter(x => x !== r.id)
        }, `${r.name} 보유를 껐어요`)}>보유 해제</Button></div>}
      </div>
    )
  }

  return (
    <>
      <Card title="유물 프리셋" sub="보유 효과는 스탯창에 이미 포함. 시뮬레이터는 장착 효과·잠재만 추가 계산."
        actions={
          <Select value={inv.relicSlots} style={{ width: 'auto' }} aria-label="개방 슬롯"
            onChange={e => update(d => { d.inventory.relicSlots = +e.target.value })}>
            {Array.from({ length: MAX_RELIC_SLOTS }, (_, i) => <option key={i} value={i + 1}>{i + 1}칸 개방</option>)}
          </Select>
        }>
        <div className="stack">
          <PresetBar kind="relic" store={store} selected={preset} onSelect={setPresetId} update={update} />
          <div className="slots">
            {Array.from({ length: MAX_RELIC_SLOTS }, (_, i) => {
              const id = equipped[i]
              const locked = i >= inv.relicSlots
              const r = id ? byId[id] : undefined
              return (
                <button key={i} className={`slot${r ? ' filled' : ''}`} style={r ? gradeStyle(r.grade) : undefined}
                  disabled={locked} onClick={() => setSlotPick(i)}>
                  {locked ? <span className="aw"><Icon name="lock" /></span> : r ? <><Thumb src={img(r.id)} grade={r.grade} pixel size={36} /><span>{r.name}</span><span className="aw">★{inv.relics[r.id]?.awakening ?? 0}</span></> : <span className="aw">빈 슬롯</span>}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      <Card title="보유 유물" sub={quick ? '눌러서 보유 켜기·끄기, 아래 칸에 각성(★)' : '눌러서 각성·장착·잠재 편집'}
        actions={<div className="row"><Check checked={quick} onChange={setQuick}>빠른 입력</Check>{!quick && <Check checked={ownedOnly} onChange={setOwnedOnly}>보유만</Check>}</div>}>
        <div className="stack">
          {!quick && ownedList.length === 0 && <p className="hint">'빠른 입력'을 켜고 가진 유물을 눌러 넣으세요.</p>}
          <div className="tiles">
            {(ownedOnly && !quick ? ownedList : relics).map(r => {
              const own = inv.relics[r.id]
              const max = r.awakenings.length - 1
              if (quick) return (
                <div key={r.id} className="tile" data-off={!own || undefined} style={gradeStyle(r.grade)}>
                  <button className="tile-hit" onClick={() => (!own?.potentials.some(Boolean) || confirm(`${r.name}의 잠재까지 지워져요. 보유를 끌까요?`)) && update(d => {
                    if (own) { delete d.inventory.relics[r.id]; for (const p of d.presets.relic) (p.data as RelicPreset).equipped = (p.data as RelicPreset).equipped.filter(x => x !== r.id) }
                    else d.inventory.relics[r.id] = { awakening: 0, potentials: [null, null, null] }
                  }, own ? `${r.name} 보유를 껐어요` : undefined)}>
                    <Thumb src={img(r.id)} grade={r.grade} pixel size={40} />
                    <span className="tile-name">{r.name}</span>
                  </button>
                  {own && <NumberInput className="input tile-num" aria-label={`${r.name} 각성`} min={0} max={max} value={own.awakening}
                    onValue={v => setOwned(r.id, o => { o.awakening = Math.min(max, Math.max(0, Math.round(v))) })} />}
                </div>
              )
              return (
                <button key={r.id} className="tile" aria-pressed={open === r.id} data-off={!own || undefined}
                  style={gradeStyle(r.grade)} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <Thumb src={img(r.id)} grade={r.grade} pixel size={44} />
                  <span className="tile-name">{r.name}</span>
                  {own && <span className="tile-tag">★{own.awakening}</span>}
                  {equipped.includes(r.id) && <span className="tile-dot" aria-label="장착 중" />}
                </button>
              )
            })}
          </div>
        </div>
      </Card>
      <Sheet open={slotPick != null} onClose={() => setSlotPick(null)} title={`${(slotPick ?? 0) + 1}번 칸 유물${slotId ? ` · ${byId[slotId]?.name}` : ''}`}>
        <div className="stack">
          {slotId && <div className="row">
            <Button size="sm" onClick={() => { setSlotPick(null); setOpen(slotId) }}>각성·잠재 편집</Button>
            <Button size="sm" variant="ghost" onClick={() => pickRelic(null)}>비우기</Button>
          </div>}
          <small className="hint">{slotId ? '다른 유물을 고르면 이 칸과 바꿔요' : '넣을 유물을 고르세요'} · 점 = 다른 칸 장착 중 (자리 바꿈)</small>
          <div className="tiles">
            {ownedList.map(r => (
              <button key={r.id} className="tile" aria-pressed={slotId === r.id} style={gradeStyle(r.grade)} onClick={() => pickRelic(r.id)}>
                <Thumb src={img(r.id)} grade={r.grade} pixel size={44} />
                <span className="tile-name">{r.name}</span>
                <span className="tile-tag">★{inv.relics[r.id].awakening}</span>
                {equipped.includes(r.id) && slotId !== r.id && <span className="tile-dot" aria-label="다른 칸에 장착" />}
              </button>
            ))}
          </div>
          {ownedList.length === 0 && <p className="hint">보유 유물이 없어요. '보유 유물'의 '빠른 입력'에서 먼저 넣으세요.</p>}
        </div>
      </Sheet>
      <Sheet open={!!sel} onClose={() => setOpen(null)}>{sel && relicDetail(sel)}</Sheet>
    </>
  )
}
