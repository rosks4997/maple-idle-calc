import { useState } from 'react'
import companionData from '../../data/companions.json'
import PresetBar from '../../app/PresetBar'
import { activeId, findPreset, SUB_COMPANION_SLOTS, type CompanionPreset, type Preset, type StoreData } from '../../state/store'
import { Badge, Button, Card, Check, Field, NumberInput, Select, Sheet, Thumb, GRADE_ORDER, byGrade, gradeStyle, useIcons } from '../../app/ui'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }

const companions = byGrade(companionData)
type Companion = (typeof companions)[number]
type Effect = Companion['equipped'][number]

const effectText = (list: Effect[], level: number) =>
  list.map(e => `${e.stat} +${+e.values[Math.min(level, e.values.length) - 1].toFixed(3)}${e.unit}`).join(', ')

export default function Companions({ store, update }: Props) {
  const [presetId, setPresetId] = useState(() => activeId(store, 'companion'))
  const [open, setOpen] = useState<string | null>(null)
  const [ownedOnly, setOwnedOnly] = useState(true)
  const [quick, setQuick] = useState(false)
  const icons = useIcons()
  const face = (id: string | null | undefined) => (id ? icons?.companions[id] : undefined)
  const preset = findPreset<CompanionPreset>(store, 'companion', presetId)
  const owned = store.inventory.companions
  const ownedList = companions.filter(c => owned[c.id])
  const sel = companions.find(c => c.id === open)

  // 보유 해제 = 모든 동료 프리셋에서도 뺌 (빼지 않으면 보스전에 Lv.1로 계속 소환되던 것)
  const unown = (d: StoreData, id: string) => {
    delete d.inventory.companions[id]
    for (const p of d.presets.companion as Preset<CompanionPreset>[]) { if (p.data.main === id) p.data.main = null; p.data.subs = p.data.subs.map(x => x === id ? null : x) }
  }
  const setPreset = (fn: (p: CompanionPreset) => void) =>
    update(d => { fn(findPreset<CompanionPreset>(d, 'companion', preset.id).data) })

  // 슬롯을 누르면 보유 동료를 이미지로 고르는 시트
  const [slot, setSlot] = useState<'main' | number | null>(null)
  const slotValue = slot === 'main' ? preset.data.main : slot == null ? null : preset.data.subs[slot]
  const used = new Set([preset.data.main, ...preset.data.subs].filter(Boolean))
  const choose = (id: string | null) => {
    setPreset(p => {
      // 같은 동료가 다른 칸에 있으면 서로 자리 바꿈 (한 동료는 한 칸, 원래 이 칸 동료는 그 칸으로)
      const prev = slot === 'main' ? p.main : slot == null ? null : p.subs[slot]
      if (id) { if (p.main === id) p.main = prev; p.subs = p.subs.map(x => x === id ? prev : x) }
      if (slot === 'main') p.main = id; else if (slot != null) p.subs[slot] = id
    })
    setSlot(null)
  }
  const slotTile = (id: string | null, label: string, onClick: () => void, size = 52) => {
    const c = companions.find(x => x.id === id)
    return (
      <button className="tile" style={c ? gradeStyle(c.grade) : undefined} data-off={!c || undefined} onClick={onClick}>
        <Thumb src={face(id)} grade={c?.grade} size={size} />
        <span className="tile-name">{c ? `${c.name} Lv.${owned[c.id]}` : label}</span>
      </button>
    )
  }

  return (
    <>
      <Card title="동료 프리셋" sub="메인: 30초×(1+소환 지속), 재사용 90초, 진입 6초 후부터"
        actions={<>
          <Select value={store.inventory.companionSlots ?? SUB_COMPANION_SLOTS} style={{ width: 'auto' }} aria-label="개방 서브 칸"
            onChange={e => update(d => { d.inventory.companionSlots = +e.target.value })}>
            {Array.from({ length: SUB_COMPANION_SLOTS }, (_, i) => <option key={i} value={i + 1}>서브 {i + 1}칸 개방</option>)}
          </Select>
          <Check checked={preset.data.autoSummon} onChange={v => setPreset(p => { p.autoSummon = v })}>자동 소환</Check>
        </>}>
        <div className="stack">
          <PresetBar kind="companion" store={store} selected={preset} onSelect={setPresetId} update={update} />
          <Field label="메인 동료 (전투 참여)">
            <div className="tiles" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>{slotTile(preset.data.main, '메인 선택', () => setSlot('main'), 60)}</div>
          </Field>
          <div className="tiles" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {preset.data.subs.map((id, i) => <div key={i} style={{ display: 'contents' }}>{slotTile(id, `서브 ${i + 1}`, () => setSlot(i))}</div>)}
          </div>
          {ownedList.length === 0 && <div className="notice">오른쪽(아래) '보유 동료'에서 '빠른 입력'을 켜고 가진 동료를 눌러 넣으세요.</div>}
        </div>
      </Card>

      <Card title="보유 동료" sub={quick ? '눌러서 보유 켜기·끄기, 아래 칸에 레벨' : '눌러서 레벨·효과 보기'}
        actions={<div className="row"><Check checked={quick} onChange={setQuick}>빠른 입력</Check>{!quick && <Check checked={ownedOnly} onChange={setOwnedOnly}>보유만</Check>}</div>}>
        <div className="stack">
          {!quick && ownedList.length === 0 && <p className="hint">'빠른 입력'을 켜고 가진 동료를 눌러 넣으세요.</p>}
          {GRADE_ORDER.map(g => {
            const list = (ownedOnly && !quick ? ownedList : companions).filter(c => c.grade === g)
            return list.length > 0 && (
              <div key={g} className="stack" style={{ gap: 'var(--sp-2)' }}>
                <div className="row"><Badge grade={g} /><span className="hint">{list.length}</span></div>
                <div className="tiles">
                  {list.map(c => quick ? (
                    <div key={c.id} className="tile" data-off={!owned[c.id] || undefined} style={gradeStyle(c.grade)}>
                      <button className="tile-hit" onClick={() => update(d => { if (owned[c.id]) unown(d, c.id); else d.inventory.companions[c.id] = 1 }, owned[c.id] ? '보유를 해제했어요' : undefined)}>
                        <Thumb src={face(c.id)} grade={c.grade} size={40} />
                        <span className="tile-name">{c.name}</span>
                      </button>
                      {owned[c.id] && <NumberInput className="input tile-num" aria-label={`${c.name} 레벨`} min={1} max={c.maxLevel} value={owned[c.id]}
                        onValue={v => update(d => { d.inventory.companions[c.id] = Math.min(c.maxLevel, Math.max(1, Math.round(v) || 1)) })} />}
                    </div>
                  ) : (
                    <button key={c.id} className="tile" aria-pressed={open === c.id} data-off={!owned[c.id] || undefined}
                      style={gradeStyle(c.grade)} onClick={() => setOpen(open === c.id ? null : c.id)}>
                      <Thumb src={face(c.id)} grade={c.grade} size={48} />
                      <span className="tile-name">{c.name}</span>
                      {owned[c.id] && <span className="tile-tag">Lv.{owned[c.id]}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </Card>
      <Sheet open={slot != null} onClose={() => setSlot(null)} title={`${slot === 'main' ? '메인 동료' : `서브 ${(slot as number) + 1}`} 선택`}>
        <div className="stack">
          {slotValue && <div><Button size="sm" onClick={() => choose(null)}>비우기</Button></div>}
          {used.size > 0 && <small className="hint">점 표시 = 다른 칸에 장착 중. 고르면 이 칸과 서로 자리를 바꿔요.</small>}
          {GRADE_ORDER.map(g => {
            const list = ownedList.filter(c => c.grade === g)
            return list.length > 0 && (
              <div key={g} className="stack" style={{ gap: 'var(--sp-2)' }}>
                <div><Badge grade={g} /></div>
                <div className="tiles">
                  {list.map(c => (
                    <button key={c.id} className="tile" aria-pressed={slotValue === c.id} style={gradeStyle(c.grade)} onClick={() => choose(c.id)}>
                      <Thumb src={face(c.id)} grade={c.grade} size={48} />
                      <span className="tile-name">{c.name}</span>
                      <span className="tile-tag">Lv.{owned[c.id]}</span>
                      {used.has(c.id) && slotValue !== c.id && <span className="tile-dot" aria-label="다른 칸에 장착" />}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
          {ownedList.length === 0 && <p className="hint">보유 동료가 없어요. '보유 동료'의 '빠른 입력'에서 먼저 넣으세요.</p>}
        </div>
      </Sheet>
      <Sheet open={!!sel} onClose={() => setOpen(null)}>{sel && (
            <div className="item-detail">
              <div className="row">
                <Thumb src={face(sel.id)} grade={sel.grade} size={56} />
                <div className="grow item-title">{sel.name} <Badge grade={sel.grade} /></div>
              </div>
              {owned[sel.id] && <Field label={`레벨 (최대 ${sel.maxLevel})`}>
                <NumberInput min={1} max={sel.maxLevel} value={owned[sel.id]}
                  onValue={v => update(d => { d.inventory.companions[sel.id] = Math.min(sel.maxLevel, Math.max(1, Math.round(v) || 1)) })} />
              </Field>}
              <p className="hint">장착: {effectText(sel.equipped, owned[sel.id] || 1)}</p>
              <p className="hint">보유: {effectText(sel.owned, owned[sel.id] || 1)}</p>
              {owned[sel.id]
                ? <div><Button size="sm" variant="danger" onClick={() => update(d => unown(d, sel.id), '보유를 해제했어요')}>보유 해제</Button></div>
                : <Button variant="primary" onClick={() => update(d => { d.inventory.companions[sel.id] = 1 })}>보유 추가</Button>}
            </div>
      )}</Sheet>
    </>
  )
}
