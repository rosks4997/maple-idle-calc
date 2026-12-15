// 마법 부여: 주문서가 생겼을 때 어느 줄에 쓸지. 자료·규칙: docs/gear-data.md '부 옵션 변환과 마법 부여'
// 성공하면 기존 부여를 무조건 바꿈(낮아질 수도), 실패면 그대로 → 지금 부여가 그 주문서 평균보다 낮을 때만 쓰는 게 이득
import { useMemo, useState } from 'react'
import { PARTS, gearOf, gearSlot, type StoreData } from '../store'
import { Button, Card, Field, NumberInput, Select, Thumb, useIcons } from '../ui'
import type { bossWorth } from '../worth'
import { G, withHunt, disp, gainText, itemById, label, potName, show } from './gearData'

type Ins = { id: number; grade: string; displayGrade: string; stat: string; success: number; valuesRaw: number[]; requireGrade: string | null; requireTier: number | null }
const INS = G.inscriptions as unknown as Ins[]
const GRADE_ORDER = Object.keys(G.grades)
const insName = (s: Ins) => `${potName(s.displayGrade)}${s.success >= 1 ? ' 100%' : ''}`
// 추가 창 옵션 묶음 (보기 좋은 고정 순서)
const GROUPS: [string, string[]][] = [
  ['공격', ['Attack', 'AttackPower', 'BaseAttackPower', 'SkillPower', 'FinalDamage', 'AttackPowerToBoss', 'AttackPowerExcludeBoss', 'PiercePower', 'MainStatR']],
  ['크리티컬·데미지 폭', ['CriticalChance', 'CriticalPower', 'MinDamageRatio', 'MaxDamageRatio']],
  ['스킬 레벨', ['AllSkillLevel', 'JobStep4SkillLevel', 'JobStep3SkillLevel', 'JobStep2SkillLevel', 'JobStep1SkillLevel']],
  ['기타', ['MaxHp', 'Defence', 'MaxMpR', 'HitChance', 'AvoidChance']],
]
const ORDER = GROUPS.flatMap(([, l]) => l)
const rank = (s: Ins) => -GRADE_ORDER.indexOf(s.displayGrade) * 2 - s.success
const avg = (s: Ins) => s.valuesRaw.reduce((a, r) => a + disp(s.stat, r), 0) / s.valuesRaw.length

/** 계획에 쓰는 줄: 지금 부여(cur), 단위 가치(pu), 이 주문서를 쓸 수 있는 장비인지 */
export interface PlanLine { stat: string; cur: number; pu: number; ok: (s: Ins) => boolean }
/**
 * 보유 주문서를 줄에 나눠 쓰는 순서. 매번 '장당 기대 딜(성공률 × (평균 − 지금) × 단위 가치)'이 가장 큰 (주문서, 줄)부터.
 * 쓴 뒤 그 줄은 기대값(성공률 × 평균 + 실패율 × 지금)으로 보고 이어서 계산 (ponytail: 실제 결과는 넣고 다시 계산)
 */
export function planEnchant(lines: PlanLine[], owned: [Ins, number][]) {
  const cur = lines.map(l => l.cur), left = owned.map(([, n]) => n), steps: { ins: Ins; line: number; e: number }[] = []
  for (;;) {
    let best: { k: number; line: number; e: number } | null = null
    owned.forEach(([s], k) => {
      if (!left[k]) return
      const a = avg(s), max = Math.max(...s.valuesRaw.map(r => disp(s.stat, r)))
      lines.forEach((l, i) => {
        if (l.stat !== s.stat || cur[i] >= max - 1e-9 || !l.ok(s)) return
        const e = s.success * (a - cur[i]) * l.pu
        if (e > 1e-9 && (!best || e > best.e)) best = { k, line: i, e }
      })
    })
    if (!best) break
    const { k, line, e } = best as { k: number; line: number; e: number }
    const s = owned[k][0]
    steps.push({ ins: s, line, e })
    left[k]--
    cur[line] = s.success * avg(s) + (1 - s.success) * cur[line]
  }
  return { steps, keep: owned.map(([s], k) => [s, left[k]] as [Ins, number]).filter(([, n]) => n > 0) }
}

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; bw: ReturnType<typeof bossWorth>; hunt: number }

export default function Enchant({ store, update, presetId, bw, hunt }: Props) {
  const items = gearOf(store, presetId)
  // 내 장비의 부 옵션 줄 (마법 부여가 되는 스탯만)
  const lines = PARTS.flatMap(([part, name]) => {
    const e = items[part], it = e?.item ? itemById.get(e.item) : undefined
    return (e?.sub ?? []).flatMap((l, i) => l && G.inscriptionByStat[l.stat] && it ? [{ part, name, i, stat: l.stat, cur: l.ench ?? 0, known: l.ench != null, it }] : [])
  })
  // 스탯 1단위당 딜 증가 (선형 근사: 미스틱 평균만큼 더해 본 값 ÷ 그 양)
  const statKey = lines.map(l => l.stat).join()
  const perUnit = useMemo(() => {
    const m = new Map<string, number>()
    for (const st of new Set([...lines.map(l => l.stat), 'AttackPowerToBoss'])) {
      const top = INS.filter(s => s.stat === st).sort((a, b) => avg(b) - avg(a))[0]
      const u = top ? avg(top) : 1
      m.set(st, bw.gainLines([[st, u]]).gain / u)
    }
    return withHunt(m, hunt)
  }, [bw, statKey, hunt]) // eslint-disable-line react-hooks/exhaustive-deps
  const useful = lines.filter(l => (perUnit.get(l.stat) ?? 0) > 0)
  const stats = [...new Set(useful.map(l => l.stat))].sort((a, b) => (perUnit.get(b) ?? 0) - (perUnit.get(a) ?? 0))
  const [stat, setStat] = useState('')
  const [insId, setInsId] = useState(0)
  const st = stats.includes(stat) ? stat : stats[0]
  const list = INS.filter(s => s.stat === st).sort((a, b) => avg(a) - avg(b) || a.success - b.success)
  const ins = list.find(s => s.id === insId) ?? list.at(-1)

  // 이 주문서 한 장을 이 줄에 쓸 때 기대 딜 변화 (성공률 × (평균 − 지금) × 단위 가치). 못 쓰는 경우 이유
  const judge = (s: Ins, l: (typeof lines)[number]) => {
    if (s.requireGrade && (GRADE_ORDER.indexOf(l.it.grade) < GRADE_ORDER.indexOf(s.requireGrade) || l.it.tier < (s.requireTier ?? 0)))
      return { e: 0, why: `${potName(s.requireGrade)} ${G.tiers[(s.requireTier ?? 1) - 1]} 이상 장비만` }
    const max = Math.max(...s.valuesRaw.map(r => disp(s.stat, r)))
    if (l.cur >= max - 1e-9) return { e: 0, why: '지금 부여가 이 주문서 최댓값 이상 (사용 불가)' }
    return { e: s.success * (avg(s) - l.cur) * (perUnit.get(s.stat) ?? 0), why: '' }
  }

  // 보유 주문서와 사용 계획
  const inv = store.inventory.inscriptions ?? {}
  const setInv = (id: number, n: number) => update(d => { const m = d.inventory.inscriptions ??= {}; if (n > 0) m[id] = n; else delete m[id] })
  const owned = INS.filter(s => (inv[s.id] ?? 0) > 0).map(s => [s, inv[s.id]] as [Ins, number])
  const plan = planEnchant(useful.map(l => ({ stat: l.stat, cur: l.cur, pu: perUnit.get(l.stat) ?? 0, ok: (s: Ins) => !judge(s, l).why })), owned)
  // 보유 칸: 누른 주문서 개수 고치기, 추가 (능력치 → 등급 → 개수). 내 장비 줄 능력치 먼저
  const icons = useIcons()
  const [edit, setEdit] = useState(0)
  const [add, setAdd] = useState<{ grade: string; stat: string; n: number } | null>(null)
  const editIns = INS.find(s => s.id === edit && inv[s.id])
  // 등급 먼저 (미스틱 100% → 레어), 그 등급에 있는 옵션을 묶음별로
  const grades = [...new Map([...INS].sort((a, b) => rank(a) - rank(b)).map(s => [insName(s), s])).values()]
  const inGrade = INS.filter(s => insName(s) === add?.grade)
  const addIns = inGrade.find(s => s.stat === add?.stat)
  // 고른 성공 값은 어느 주문서·줄 것인지 같이 (추천 대상이 바뀌면 안 쓰임)
  const [picked, setPicked] = useState<{ k: string; v: number } | null>(null)
  /** 다음 한 장 결과 넣기: 주문서 1장 빼고, 성공이면 그 줄 부여를 바꿈 (부 옵션 표시값도 부여 차이만큼) */
  const applyScroll = (s: Ins, l: (typeof useful)[number], v: number | null) => update(d => {
    const m = d.inventory.inscriptions ??= {}
    m[s.id] = Math.max(0, (m[s.id] ?? 0) - 1); if (!m[s.id]) delete m[s.id]
    const line = gearSlot(d, presetId, l.part).sub?.[l.i]
    if (line && v != null) { line.value = +(line.value - (line.ench ?? 0) + v).toFixed(3); line.ench = v }
  })
  const now = (l: (typeof lines)[number]) => !l.known ? '미입력(없음으로 계산)' : l.cur ? `+${show(l.stat, l.cur)}` : '없음'
  const topOf = (st: string) => INS.filter(s => s.stat === st).sort((a, b) => avg(b) - avg(a))[0]
  const mysticWorth = (l: (typeof lines)[number]) => { const t = topOf(l.stat); return t ? Math.max(0, avg(t) - l.cur) * (perUnit.get(l.stat) ?? 0) : 0 }
  if (!useful.length) return <Card title="마법 부여"><p className="hint">장비 편집 창에서 부 옵션을 넣으면 줄별로 계산해요.</p></Card>
  return (
    <>
      <Card title="보유 주문서 사용 순서" sub="장당 기대 딜 큰 순 · 쓰고 결과를 넣으면 다시 계산">
        <div className="stack">
          <div className="tiles">
            {[...owned].sort(([a], [b]) => rank(a) - rank(b) || ORDER.indexOf(a.stat) - ORDER.indexOf(b.stat)).map(([s, n]) => (
              <button key={s.id} className="tile" aria-pressed={edit === s.id} onClick={() => { setEdit(edit === s.id ? 0 : s.id); setAdd(null) }}>
                <Thumb src={icons?.inscriptions[s.id]} grade={potName(s.displayGrade)} pixel size={40} />
                <span className="tile-name">{label(s.stat)}<br />{insName(s)}</span>
                <span className="tile-tag">×{n}</span>
              </button>
            ))}
            <button className="tile" aria-pressed={!!add} onClick={() => { setAdd(add ? null : { grade: '', stat: '', n: 1 }); setEdit(0) }}>
              <span className="thumb" style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', fontSize: '1.4rem' }}>＋</span>
              <span className="tile-name">주문서 추가</span>
            </button>
          </div>
          {editIns && <div className="row">
            <small><b>{insName(editIns)} {label(editIns.stat)}</b> 개수</small>
            <NumberInput value={inv[editIns.id] ?? 0} min={0} style={{ width: 72 }} aria-label="개수" onValue={v => setInv(editIns.id, Math.max(0, Math.round(v)))} />
            <Button size="sm" variant="ghost" onClick={() => { setInv(editIns.id, 0); setEdit(0) }}>삭제</Button>
          </div>}
          {add && <div className="notice stack">
            <small className="hint">1. 주문서 등급</small>
            <div className="tiles">
              {grades.map(g => (
                <button key={g.id} className="tile" aria-pressed={add.grade === insName(g)} onClick={() => setAdd({ ...add, grade: insName(g) })}>
                  <Thumb src={icons?.inscriptions[g.id]} grade={potName(g.displayGrade)} pixel size={32} />
                  <span className="tile-name">{insName(g)}</span>
                </button>
              ))}
            </div>
            {add.grade && <>
              <small className="hint">2. 옵션 <span style={{ color: 'var(--accent-text)' }}>●</span> = 내 장비 줄에 있는 옵션</small>
              {GROUPS.map(([name, list]) => {
                const here = list.filter(st => inGrade.some(s => s.stat === st))
                return here.length > 0 && (
                  <div key={name} className="stack" style={{ gap: 4 }}>
                    <small><b>{name}</b></small>
                    <div className="chips">
                      {here.map(st => (
                        <button key={st} className="chip" aria-pressed={add.stat === st} onClick={() => setAdd({ ...add, stat: st })}>
                          {stats.includes(st) && <span style={{ color: 'var(--accent-text)' }}>● </span>}{label(st)}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </>}
            {addIns && <div className="row">
              <small><b>{insName(addIns)} {label(addIns.stat)}</b> · 평균 {show(addIns.stat, avg(addIns))}</small>
              <NumberInput value={add.n} min={1} style={{ width: 64 }} aria-label="개수" onValue={v => setAdd({ ...add, n: Math.max(1, Math.round(v)) })} />
              <Button size="sm" onClick={() => { setInv(addIns.id, (inv[addIns.id] ?? 0) + add.n); setAdd({ ...add, stat: '', n: 1 }) }}>추가</Button>
            </div>}
          </div>}
          {plan.steps.length === 0 && <small className="hint">{owned.length ? '지금 가진 주문서로 이득인 줄이 없어요. 아래 보관 목록을 보세요.' : '"주문서 추가"로 가진 주문서를 넣으면 순서를 짜요.'}</small>}
          {plan.steps.slice(0, 10).map((p, k) => {
            const l = useful[p.line], vals = p.ins.valuesRaw.map(r => disp(p.ins.stat, r))
            const pk = `${p.ins.id}:${l.part}:${l.i}`, pickV = picked?.k === pk ? picked.v : null
            return (
              <div key={k} className={k === 0 ? 'notice ok stack' : 'row'} style={k ? { justifyContent: 'space-between' } : undefined}>
                <span><b>{k + 1}. {insName(p.ins)} {label(p.ins.stat)}</b> → {l.name} <small className="hint">지금 {now(l)}</small></span>
                <small className={k ? 'hint' : undefined}>기대 {gainText(p.e)}</small>
                {k === 0 && <div className="row">
                  <Select value={pickV ?? ''} aria-label="나온 값" onChange={e => setPicked(e.target.value === '' ? null : { k: pk, v: +e.target.value })}>
                    <option value="">성공 시 새 부여값</option>
                    {vals.map(v => <option key={v} value={v}>부여 {show(p.ins.stat, v)}</option>)}
                  </Select>
                  <Button size="sm" disabled={pickV == null} onClick={() => { applyScroll(p.ins, l, pickV); setPicked(null) }}>성공 결과 넣기</Button>
                  {p.ins.success < 1 && <Button size="sm" variant="ghost" onClick={() => { applyScroll(p.ins, l, null); setPicked(null) }}>실패</Button>}
                </div>}
                {k === 0 && <small className="hint">
                  성공하면 기존 부여가 이 값으로 바뀌어요 (줄 값이 오른 만큼이 아니라 새 부여값 자체).
                  {!l.known && ' 이 줄의 지금 부여가 미입력이라, 원래 부여가 있었다면 장비 편집 창에서 부여·줄 값을 확인하세요.'}
                </small>}
              </div>
            )
          })}
          {plan.steps.length > 10 && <small className="hint">… 외 {plan.steps.length - 10}장</small>}
          {plan.keep.length > 0 && <small className="hint">보관 (지금 쓸 곳이 이득 없음): {plan.keep.map(([s, n]) => `${insName(s)} ${label(s.stat)} ×${n}`).join(' · ')}</small>}
          <small className="hint">2번부터는 앞 결과를 평균으로 본 예상이에요.</small>
        </div>
      </Card>

      <Card title="주문서가 생기면" sub="성공하면 기존 부여를 덮어써서, 지금 부여가 평균보다 낮을 때만 이득">
        <div className="stack">
          <div className="grid">
            <Field label="주문서 능력치">
              <Select value={st} onChange={e => { setStat(e.target.value); setInsId(0) }}>
                {stats.map(s => <option key={s} value={s}>{label(s)}</option>)}
              </Select>
            </Field>
            <Field label="주문서 등급">
              <Select value={ins?.id ?? ''} onChange={e => setInsId(+e.target.value)}>
                {list.map(s => <option key={s.id} value={s.id}>{insName(s)} · 평균 {show(s.stat, avg(s))}</option>)}
              </Select>
            </Field>
          </div>
          {ins && useful.filter(l => l.stat === st).map(l => ({ l, j: judge(ins, l) })).sort((a, b) => b.j.e - a.j.e).map(({ l, j }, k) => (
            <div key={`${l.part}${l.i}`} className={j.e > 0 && k === 0 ? 'notice ok' : 'notice'}>
              <b>{l.name} {label(l.stat)}</b> <small>지금 부여 {now(l)}</small>
              <small className="hint" style={{ display: 'block' }}>
                {j.why || (j.e > 0 ? `쓰면 기대 ${gainText(j.e)} / 장${k === 0 ? ' · 여기에 쓰세요' : ''}` : `쓰지 마세요 — 평균(${show(l.stat, avg(ins))})보다 이미 높아서 기대 ${j.e.toFixed(3)}%`)}
              </small>
            </div>
          ))}
        </div>
      </Card>

      <Card title="줄별 기준" sub="미스틱 주문서 한 장(평균)이 딜에 얼마나 되는 줄인지 순서. '레전드리 <5' = 지금 부여가 5보다 낮으면 레전드리 주문서를 써도 이득">
        <div className="stack">
          {[...useful].sort((a, b) => mysticWorth(b) - mysticWorth(a)).map(l => {
            const ss = INS.filter(s => s.stat === l.stat && s.success < 1).sort((a, b) => avg(a) - avg(b)).slice(-2) // 레전드리·미스틱
            return (
              <div key={`${l.part}${l.i}`} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{l.name} {label(l.stat)} <small className="hint">지금 {now(l)}</small></span>
                <small className="hint">{ss.map(s => `${potName(s.displayGrade)} <${show(s.stat, avg(s))}`).join(' · ')} · 미스틱 한 장 {gainText(mysticWorth(l))}</small>
              </div>
            )
          })}
          <small className="hint">
            팁: 낮은 등급 주문서는 이미 높은 등급 부여가 된 줄엔 쓰지 마세요. 미스틱은 유니크 하급 이상 장비에만 돼요. 부 옵션을 변환하면 그 줄의 부여가 사라지니 바꿀 줄엔 아끼세요.
            지금 부여 값은 장비 편집 창의 '마법 부여' 칸에서 넣어요 (안 넣으면 없음으로 봐요).
          </small>
        </div>
      </Card>
    </>
  )
}
