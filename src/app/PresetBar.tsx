import { jobData } from '../engine/sim/jobData'
import { activeId, DEFAULT_PRESET_DATA, findPreset, newId, type Preset, type PresetKind, type StoreData } from '../state/store'
import { useState } from 'react'
import { Button, Select } from './ui'

interface Props {
  kind: PresetKind
  store: StoreData
  selected: Preset
  onSelect: (id: string) => void
  update: (fn: (d: StoreData) => void, label?: string) => void
}

/** 프리셋 선택 · 복사 · 이름 변경 · 삭제 (모든 종류 공용) */
export default function PresetBar({ kind, store, selected, onSelect, update }: Props) {
  const list = store.presets[kind]
  // extra: 복사할 때 연결(links)·변경 반영 기준(basis)도 같이 (안 그러면 같은 수치로 다른 보스 결과)
  const add = (name: string, data: unknown, extra: Partial<Preset> = {}) => {
    const id = newId()
    update(d => { d.presets[kind].push({ ...extra, id, name, data }) })
    onSelect(id)
  }
  // 직업별로 치워 둔 같은 프리셋 기록 (스탯·스킬은 직업마다 따로 보관). 삭제하면 같이 사라짐
  const boxOf = (d: StoreData) => kind === 'stats' ? d.jobStats : kind === 'skill' ? d.jobSkills : undefined
  const otherJobs = Object.entries(boxOf(store) ?? {}).filter(([, m]) => m[selected.id]).map(([j]) => jobData(j).name)
  // 복사·새로·이름 변경·삭제는 가끔 쓰는 것이라 '관리'를 눌러야 보임 (폰에서 입력 칸 자리 확보)
  const [manage, setManage] = useState(false)
  // 스탯 외: 계산은 활성 스탯 프리셋에 연결된 것으로 함. 보고 있는 게 그것과 다르면 알리고 바로 연결할 수 있게
  const used = kind === 'stats' ? selected.id : activeId(store, kind)
  const statsName = findPreset(store, 'stats', store.settings.activeStats ?? '').name
  return (
    <div className="stack" style={{ gap: 'var(--sp-2)' }}>
      {kind !== 'stats' && (used === selected.id
        ? <p className="hint">계산에 사용 중 (스탯 '{statsName}'에 연결)</p>
        : <div className="row">
          <p className="hint" style={{ flex: 1 }}>편집 중 · 계산엔 '{findPreset(store, kind, used).name}' 사용</p>
          <Button size="sm" onClick={() => update(d => {
            const p = findPreset(d, 'stats', d.settings.activeStats ?? '')
            p.links = { ...p.links, [kind]: selected.id }
          }, `'${selected.name}'(으)로 계산해요`)}>이 세팅으로 계산</Button>
        </div>)}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Select value={selected.id} onChange={e => onSelect(e.target.value)} aria-label="프리셋">
          {list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Button size="sm" variant="ghost" aria-expanded={manage} onClick={() => setManage(!manage)}>관리</Button>
      </div>
      {manage && <div className="row">
        <Button size="sm" onClick={() => add(`${selected.name} 복사`, structuredClone(selected.data), structuredClone({ links: selected.links, basis: selected.basis }))}>복사</Button>
        <Button size="sm" onClick={() => add('새 프리셋', DEFAULT_PRESET_DATA[kind]!())}>새로</Button>
        <Button size="sm" onClick={() => {
          const name = prompt('프리셋 이름', selected.name)
          if (name) update(d => { d.presets[kind].find(p => p.id === selected.id)!.name = name })
        }}>이름 변경</Button>
        <Button size="sm" variant="danger" disabled={list.length === 1} onClick={() => {
          if (!confirm(`'${selected.name}' 프리셋을 삭제할까요?${otherJobs.length ? `\n${otherJobs.join('·')}에 보관된 이 프리셋 ${kind === 'stats' ? '스탯' : '스킬 칸'}도 같이 지워져요.` : ''}`)) return
          update(d => {
            d.presets[kind] = d.presets[kind].filter(p => p.id !== selected.id)
            for (const m of Object.values(boxOf(d) ?? {})) delete m[selected.id]
          }, `'${selected.name}' 프리셋을 삭제했어요`)
          onSelect(list.find(p => p.id !== selected.id)!.id)
        }}>삭제</Button>
      </div>}
    </div>
  )
}
