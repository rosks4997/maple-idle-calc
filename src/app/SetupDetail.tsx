// 내 세팅 팝오버 내용: 장비 한 부위·유물 하나 상세 (장비 자료가 커서 처음 누를 때 불러옴, MySetup.tsx)
// 머리(아이콘·이름) 아래 묶음마다 제목 + '이름 | 값' 줄 (줄글로 늘어놓아 읽기 힘들던 것)
import type { ReactNode } from 'react'
import relicData from '../data/relics.json'
import { activeId, gearOf, type GearPot, type StoreData } from '../state/store'
import { gearText } from '../tabs/gear/GearCompare'
import { colorOf, itemById, label, optStat, potName, show } from '../tabs/gear/gearData'
import { relicPotGrade } from '../state/grades'
import { code, dealStat } from '../engine/sim/statCode'
import { Thumb, gradeStyle } from './ui'

export type Pick = { kind: 'gear'; part: string; name: string } | { kind: 'relic'; id: string }
const RELICS = relicData as { id: string; name: string; grade: string; awakenings: { owned: string; equip: string }[] }[]

/** 묶음: 제목(등급이면 등급 색) + 내용 */
const Sec = ({ title, grade, children }: { title: string; grade?: string; children: ReactNode }) =>
  <section className="sd-sec" style={grade ? gradeStyle(grade) : undefined} data-grade={grade ? '' : undefined}><h4>{title}</h4>{children}</section>

function Pot({ title, pot }: { title: string; pot?: GearPot }) {
  const lines = pot?.lines.filter(l => l) ?? []
  if (!pot || !lines.length) return null
  const g = potName(pot.grade)
  return <Sec title={`${title} · ${g}`} grade={g}>{lines.map((l, i) => <div key={i} className="kv"><span>{label(l!.stat)}</span><b>{show(l!.stat, l!.value)}</b></div>)}</Sec>
}

/** 홈(PC) 내 세팅: 장비 잠재·에디셔널과 장착 유물 잠재를 옵션별로 합산 (부위마다 눌러 보지 않아도 한눈에) */
export function PotSums({ store, relics }: { store: StoreData; relics: (string | null)[] }) {
  const sum = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v)
  const gear = new Map<string, number>(), rel = new Map<string, number>()
  for (const s of Object.values(store.gear ?? {})) for (const p of [s.pot, s.add]) for (const l of p?.lines ?? []) if (l) sum(gear, l.stat, l.value)
  const unit = new Map<string, string>()
  for (const id of relics) for (const l of (id && store.inventory.relics[id]?.potentials) || []) if (l) { sum(rel, l.stat, l.value); unit.set(l.stat, l.unit) }
  // 줄마다 늘어놓으면 혼자 길어져서 태그로. 보스 딜에 드는 옵션 먼저, 나머지(HP·방어·다른 직업 스탯 등)는 뒤에 흐리게
  const rows = (m: Map<string, number>, f: (k: string, v: number) => [string, string, boolean]) => [...m].map(([k, v]) => [k, ...f(k, v)] as const)
    .sort((a, b) => +b[3] - +a[3] || a[1].localeCompare(b[1])).map(([k, n, t, d]) => <span key={k} className={d ? 'pot-tag' : 'pot-tag off'}>{n}<b>{t}</b></span>)
  return <>
    {gear.size > 0 && <><h4>장비 잠재·에디셔널 합</h4><div className="pot-tags">{rows(gear, (k, v) => [label(k), show(k, v), dealStat(k)])}</div></>}
    {rel.size > 0 && <><h4>장착 유물 잠재 합</h4><div className="pot-tags">{rows(rel, (k, v) => [k, `${+v.toFixed(2)}${unit.get(k) ?? ''}`, dealStat(code(k, unit.get(k) ?? ''))])}</div></>}
  </>
}

export default function SetupDetail({ store, pick, img }: { store: StoreData; pick: Pick; img?: string }) {
  if (pick.kind === 'gear') {
    const g = gearOf(store, activeId(store, 'gear'))[pick.part] ?? {}
    const it = g.item ? itemById.get(g.item) : undefined
    const slot = store.gear?.[pick.part] ?? {}
    const sub = (g.sub ?? []).filter(l => l)
    return <div className="sd">
      <div className="sd-head"><Thumb src={img} pixel size={44} />
        <div><b style={colorOf(it?.grade)}>{gearText(g)}</b><small>{pick.name}{slot.star ? ` · ★${slot.star}` : ''}</small></div></div>
      {!!it?.main.length && <Sec title="기본 옵션">{it.main.map((oid, i) => <div key={oid} className="kv"><span>{label(optStat(oid))}</span><b>{show(optStat(oid), g.main?.[i] ?? 0)}</b></div>)}</Sec>}
      {sub.length > 0 && <Sec title="부 옵션">{sub.map((l, i) => <div key={i} className="kv">
        <span>{label(l!.stat)}{l!.ench ? <small className="sd-ench">부여 +{show(l!.stat, l!.ench)}</small> : null}</span><b>{show(l!.stat, l!.value)}</b></div>)}</Sec>}
      <Pot title="잠재" pot={slot.pot} />
      <Pot title="에디셔널" pot={slot.add} />
      {slot.memo && <Sec title="메모"><small>{slot.memo}</small></Sec>}
    </div>
  }
  const r = RELICS.find(x => x.id === pick.id)
  const own = store.inventory.relics[pick.id]
  if (!r) return <small>{pick.id}</small>
  const aw = r.awakenings[Math.min(own?.awakening ?? 0, r.awakenings.length - 1)]
  const pots = (own?.potentials ?? []).flatMap((l, slot) => l ? [{ l, g: relicPotGrade(slot, l) }] : [])
  return <div className="sd">
    <div className="sd-head"><Thumb src={img} grade={r.grade} pixel size={44} />
      <div><b style={{ ...gradeStyle(r.grade), color: 'var(--c)' }}>{r.name}</b><small>{r.grade} · 각성 ★{own?.awakening ?? 0}</small></div></div>
    <Sec title="장착 효과"><small>{aw.equip}</small></Sec>
    <Sec title="보유 효과"><small>{aw.owned}</small></Sec>
    {pots.length > 0 && <Sec title="잠재">{pots.map(({ l, g }, i) => <div key={i} className="kv">
      <span><i className="setup-grade" style={g ? gradeStyle(g) : undefined} aria-hidden="true" />{l.stat}{g && <small className="setup-grade-name">{g}</small>}</span><b>{l.value}{l.unit}</b></div>)}</Sec>}
  </div>
}
