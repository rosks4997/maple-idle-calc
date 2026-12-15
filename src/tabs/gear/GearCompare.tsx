import { Fragment, useMemo, useState } from 'react'
import { findPreset, stash, type GearItem, type GearLine, type GearPreset, type StoreData } from '../../state/store'
import { Button, Field, NumberInput, Select, Thumb } from '../../app/ui'
import { bossWorth } from '../../calc/worth'
import { G, GEAR_GRADES, colorOf, fits, itemAt, itemById, label, optColor, optStat, show, sourceName, type Item } from './gearData'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; part: string; cur: GearItem }

/** 장비의 주·부 옵션 → [스탯, 표시값] (스타포스·잠재는 부위에 남아서 바꿔 껴도 그대로라 비교에서 빠짐) */
export const linesOf = (e?: GearItem): [string, number][] => {
  const it = e?.item ? itemById.get(e.item) : undefined
  if (!e || !it) return []
  return [...it.main.map((oid, i) => [optStat(oid), e.main?.[i] ?? 0] as [string, number]), ...(e.sub ?? []).flatMap(l => l ? [[l.stat, l.value] as [string, number]] : [])]
}

/**
 * b를 빼고 a를 꼈을 때 바뀌는 스탯 줄: b의 줄을 음수로(빼기) 먼저, 그다음 a의 줄.
 * 값 차이 하나로 합치면 최종 데미지(곱연산)·공속·방관(상한)에서 틀려서 따로 둠 (최종 10% → 20%는 +10%가 아니라 ×1.2/1.1)
 */
export function diffLines(a?: GearItem, b?: GearItem): [string, number][] {
  const add = linesOf(a), rem = linesOf(b).map(([k, v]) => [k, -v] as [string, number])
  // 같은 스탯·같은 값은 서로 지움 (결과는 같고 줄만 줄어듦)
  for (let i = rem.length - 1; i >= 0; i--) {
    const j = add.findIndex(([k, v]) => k === rem[i][0] && Math.abs(v + rem[i][1]) < 1e-9)
    if (j >= 0) { add.splice(j, 1); rem.splice(i, 1) }
  }
  return [...rem, ...add].filter(([, v]) => Math.abs(v) > 1e-9)
}

/** 장비 한 줄 요약: 등급 티어 Lv · 부 옵션 */
export const gearText = (g: GearItem) => {
  const it = g.item ? itemById.get(g.item) : undefined
  return it ? `${G.grades[it.grade]} ${G.tiers[it.tier - 1]} Lv${g.level ?? '?'}` : '장비 없음'
}

/** 장비 한 개 읽기 전용 (비교·보관함 탭 왼쪽 '지금 장비', 보관함에서 고른 장비) */
export function GearCard({ g, title, img, part }: { g?: GearItem; title: string; img: (part: string, it?: Item) => string | undefined; part: string }) {
  const it = g?.item ? itemById.get(g.item) : undefined
  return (
    <div className="stack gear-card" style={colorOf(it?.grade)}>
      <small className="hint">{title}</small>
      <div className="row" style={{ gap: 10 }}>
        <Thumb src={img(part, it)} pixel size={44} />
        <div style={{ minWidth: 0 }}>
          <b className="item-name">{it ? `${G.grades[it.grade]} ${G.tiers[it.tier - 1]}` : '장비 없음'}</b>
          {it && <div className="hint" style={{ fontSize: '.8rem' }}>Lv{g?.level ?? '?'}{it.source !== '일반' ? ` · ${sourceName(it).split(' · ')[0]}` : ''}</div>}
        </div>
      </div>
      {it && <dl className="gear-lines">
        {it.main.map((oid, i) => <Fragment key={oid}><dt>{label(optStat(oid))}</dt><dd>{show(optStat(oid), g?.main?.[i] ?? 0)}</dd></Fragment>)}
        {(g?.sub ?? []).flatMap((l, i) => l ? [<Fragment key={'s' + i}><dt className="sub">{label(l.stat)}</dt><dd className="sub">{show(l.stat, l.value)}{l.ench ? <small> (부여 +{show(l.stat, l.ench)})</small> : null}</dd></Fragment>] : [])}
      </dl>}
    </div>
  )
}

/** 이 부위 보관함: 이미지 타일(지금 장비 대비 딜 %), 누르면 상세 옵션·끼기·지우기. own = 지금 장비가 이 프리셋 것(덧입은 것이거나 기본 프리셋) */
export function GearBox({ store, update, presetId, part, cur, own, img }: Props & { own: boolean; img: (part: string, it?: Item) => string | undefined }) {
  const [sel, setSel] = useState<string | null>(null)
  const list = (store.inventory.gearBox ?? []).filter(b => fits(itemById.get(b.gear.item ?? 0), part)) // 이 칸에 낄 수 있는 것만 (반지는 보관함을 같이 씀)
  const bw = useMemo(() => bossWorth(store), [store])
  const rows = list.map(b => ({ b, it: itemById.get(b.gear.item ?? 0), gain: bw.sim ? bw.gainLines(diffLines(b.gear, cur)).gain : 0 })).sort((x, y) => y.gain - x.gain)
  const pick = rows.find(r => r.b.id === sel)
  const pctText = (g: number) => Math.abs(g) <= 0.05 ? '비슷' : `${g > 0 ? '+' : ''}${g.toFixed(1)}%`
  return (
    <div className="stack compare">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>보관함 {list.length ? `${list.length}개` : ''}</b>
        {cur.item && <Button size="sm" variant="ghost" onClick={() => update(d => stash(d, part, cur))}>지금 장비 보관함에 복사</Button>}
      </div>
      {!rows.length ? <small className="hint">빈 보관함. 장비를 해제하거나 바꾸면 뺀 장비가 여기 남아요.</small> : <>
        <div className="tiles">
          {rows.map(({ b, it, gain }) => (
            <button key={b.id} className="tile" aria-pressed={sel === b.id} style={colorOf(it?.grade)} onClick={() => setSel(sel === b.id ? null : b.id)}>
              <Thumb src={img(part, it)} pixel size={40} />
              <span className="tile-name">{it ? `${G.tiers[it.tier - 1]} Lv${b.gear.level ?? '?'}` : '?'}</span>
              <span className="tile-tag" style={gain > 0.05 ? { color: 'var(--accent-text)' } : undefined}>{pctText(gain)}</span>
            </button>
          ))}
        </div>
        {pick && <div className="stack gear-pick">
          <GearCard g={pick.b.gear} title="고른 보관함 장비" img={img} part={part} />
          <span>지금 장비 대신 끼면 보스전 딜 <b style={pick.gain > 0.05 ? { color: 'var(--accent-text)' } : undefined}>{Math.abs(pick.gain) <= 0.05 ? '거의 같음' : `${pick.gain > 0 ? '+' : ''}${pick.gain.toFixed(2)}%`}</b></span>
          <div className="row">
            <Button size="sm" onClick={() => { setSel(null); update(d => {
              const p = findPreset<GearPreset>(d, 'gear', presetId)
              const box = d.inventory.gearBox ?? []
              const i = box.findIndex(x => x.id === pick.b.id)
              if (i < 0) return
              const [x] = box.splice(i, 1)
              if (own) stash(d, part, p.data[part]) // 기본 장비를 물려받은 칸이면 기본 쪽은 그대로 둠
              p.data[part] = x.gear
            }, '장비를 바꿔 꼈어요 (지금 장비는 보관함)') }}>장착</Button>
            <Button size="sm" variant="ghost" onClick={() => { if (confirm(`보관함에서 ${gearText(pick.b.gear)}를 지울까요?`)) { const id = pick.b.id; setSel(null); update(d => { d.inventory.gearBox = (d.inventory.gearBox ?? []).filter(x => x.id !== id) }, '보관함에서 지웠어요') } }}>지우기</Button>
          </div>
        </div>}
        <small className="hint">% = 대신 끼면 보스전 딜 변화 (주·부 옵션만)</small>
      </>}
    </div>
  )
}

/**
 * 새로 얻은 장비 비교: 지금 장비와 줄을 나란히 두고 새 장비 값만 넣음 → 맨 위에 보스전 딜 변화.
 * 스타포스·잠재는 부위에 남아 바꿔 껴도 그대로라 주·부 옵션만 비교
 */
export default function GearCompare({ store, update, presetId, part, cur, done }: Props & { done: (to: 'edit' | 'box') => void }) {
  const [n, setN] = useState<GearItem>(() => ({ item: cur.item, level: cur.level, main: [], sub: [] }))
  const it = n.item ? itemById.get(n.item) : undefined
  const bw = useMemo(() => bossWorth(store), [store])
  const entered = !!(n.main?.some(v => v) || n.sub?.some(l => l?.value))
  const result = useMemo(() => {
    if (!n.item || !bw.sim || !entered) return null
    const diffs = diffLines(n, cur)
    const { gain, off } = bw.gainLines(diffs)
    return { diffs, off: new Set(off), gain }
  }, [n, bw, cur, entered])

  const retarget = (next?: Item) => setN({ item: next?.id, level: n.level, main: next?.main.join() === it?.main.join() ? n.main : [], sub: [] })
  const pick = (grade: string, tier: number) => retarget(itemAt(part, grade, tier))
  const same = it ? G.items.filter(i => fits(i, part) && i.grade === it.grade && i.tier === it.tier) : []
  const setSub = (i: number, l: GearLine | null) => { const sub = [...(n.sub ?? [])]; sub[i] = l; setN({ ...n, sub }) }
  const maxRandom = it ? it.countP.reduce((m, p, k) => p > 0 ? k : m, 0) : 0
  const fixed = it?.fixedSub.map(optStat) ?? []
  const randomStats = [...new Set(it?.randomSub.map(optStat) ?? [])]
  const rows = fixed.length + maxRandom
  // ponytail: ±0.05% 안은 공속 조금 바뀐 것 같은 시전 타이밍 흔들림이라 '거의 같음'
  const good = (result?.gain ?? 0) > 0.05, bad = (result?.gain ?? 0) < -0.05

  return (
    <div className="stack">
      <div className={`cmp-result${good ? ' good' : bad ? ' bad' : ''}`}>
        <b>{!it ? '새 장비 등급을 고르세요' : !bw.sim ? '캐릭터 탭에 스탯을 넣으면 딜 변화를 계산해요' : !result ? '새 장비 값을 넣으면 바로 계산해요'
          : good ? `바꾸면 보스전 딜 +${result.gain.toFixed(2)}%` : bad ? `바꾸면 ${result.gain.toFixed(2)}% · 지금 장비가 나아요` : '딜 차이 거의 없음'}</b>
        {result && <div className="cmp-chips">{result.diffs.map(([k, v], i) => <span key={i}>{label(k)} {v > 0 ? '+' : ''}{show(k, v)}{result.off.has(k) ? ' (계산 밖)' : ''}</span>)}</div>}
        {it && <div className="row" style={{ marginLeft: 'auto' }}>
          <Button size="sm" variant={good ? undefined : 'ghost'} onClick={() => {
            update(d => {
              const p = findPreset<GearPreset>(d, 'gear', presetId)
              if (p.data[part]) stash(d, part, p.data[part]) // 빼는 장비는 보관함으로
              p.data[part] = { item: n.item, level: n.level, main: n.main, sub: n.sub }
            }, '새 장비로 바꿨어요 (뺀 장비는 보관함)')
            done('edit')
          }}>이 장비로 바꾸기</Button>
          <Button size="sm" variant="ghost" onClick={() => { update(d => stash(d, part, { item: n.item, level: n.level, main: n.main, sub: n.sub }), '보관함에 넣었어요'); done('box') }}>보관함에 넣기</Button>
        </div>}
      </div>

      <Field label="새 장비 등급 · 티어 · 레벨">
        <div className="pot grade">
          <Select value={it?.grade ?? ''} aria-label="등급" style={colorOf(it?.grade)} onChange={e => e.target.value ? pick(e.target.value, it?.tier ?? 1) : setN({})}>
            <option value="">등급</option>
            {GEAR_GRADES.filter(g => G.items.some(i => fits(i, part) && i.grade === g)).map(g => <option key={g} value={g} style={optColor(G.grades[g])}>{G.grades[g]}</option>)}
          </Select>
          <Select value={it?.tier ?? 1} disabled={!it} aria-label="티어" onChange={e => it && pick(it.grade, +e.target.value)}>
            {G.tiers.map((t, i) => (!it || G.items.some(x => fits(x, part) && x.grade === it.grade && x.tier === i + 1)) && <option key={t} value={i + 1}>{t}</option>)}
          </Select>
          <NumberInput value={n.level ?? 0} min={0} aria-label="장비 레벨" onValue={v => setN({ ...n, level: v })} />
        </div>
      </Field>
      {same.length > 1 && <Field label="출처">
        <Select value={it!.id} onChange={e => retarget(itemById.get(+e.target.value))}>
          {same.map(i => <option key={i.id} value={i.id}>{sourceName(i)}</option>)}
        </Select>
      </Field>}

      {it && <div className="cmp-grid two">
        <span className="cmp-sec">주 옵션</span>
        {it.main.map((oid, i) => {
          const stat = optStat(oid)
          return <Fragment key={oid}>
            <span className="hint">{label(stat)}</span>
            <NumberInput value={n.main?.[i] ?? 0} min={0} aria-label={`새 ${label(stat)}`}
              onValue={v => { const main = [...(n.main ?? [])]; main[i] = v; setN({ ...n, main }) }} />
          </Fragment>
        })}
        {rows > 0 && <span className="cmp-sec">부 옵션 (마법 부여 포함 표시값)</span>}
        {Array.from({ length: rows }, (_, i) => {
          const slot = i < fixed.length + maxRandom
          const l = n.sub?.[i] ?? (fixed[i] ? { stat: fixed[i], value: 0 } : null)
          return <Fragment key={i}>
            <span className="hint">{i + 1}{fixed[i] ? ' 고정' : ''}</span>
            {slot ? <div className="cmp-new">
              {fixed[i] ? <span className="hint" style={{ alignSelf: 'center' }}>{label(fixed[i])}</span> : (
                <Select value={l?.stat ?? ''} aria-label={`새 부 옵션 ${i + 1}`} onChange={e => setSub(i, e.target.value ? { stat: e.target.value, value: 0 } : null)}>
                  <option value="">없음</option>
                  {randomStats.map(k => <option key={k} value={k}>{label(k)}</option>)}
                </Select>
              )}
              <NumberInput value={l?.value ?? 0} min={0} step="any" disabled={!l} aria-label="수치" onValue={v => l && setSub(i, { ...l, value: v })} />
            </div> : <span className="hint">—</span>}
          </Fragment>
        })}
      </div>}
    </div>
  )
}
