import { useMemo, useState } from 'react'
import PresetBar from '../PresetBar'
import { PARTS, activeId, findPreset, gearOf, isBaseGear, type GearItem, type GearPot, type GearPreset, type GearSlot, type StoreData } from '../store'
import { Button, Card, Field, Select, Sheet, Thumb, gradeStyle, ko, useIcons } from '../ui'
import { bossWorth } from '../worth'
import CubeRoll, { type Roll } from './CubeRoll'
import { diffLines } from './GearCompare'
import Convert from './Convert'
import Enchant from './Enchant'
import ItemDetail from './GearItem'
import StatSync from './StatSync'
import { G, TOPS, colorOf, gainText, itemById, label, look, pct, potName, potSum, show, type Item } from './gearData'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; toScrolls?: () => void }

export default function Gear({ store, update, toScrolls }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const [presetId, setPresetId] = useState(() => activeId(store, 'gear'))
  const [top, setTop] = useState(0.1)
  const [view, setView] = useState<'sum' | 'cube' | 'ench' | 'conv'>('cube')
  const [all, setAll] = useState(false)
  const [roll, setRoll] = useState<Roll | null>(null)
  const icons = useIcons()
  const gear = store.gear ?? {} // 슬롯 강화 (모든 프리셋 공통)
  const preset = findPreset<GearPreset>(store, 'gear', presetId)
  const items = gearOf(store, preset.id) // 기본 프리셋 위에 이 프리셋 장비를 덧입은 결과
  const isBase = isBaseGear(store, preset.id)

  const img = (part: string, it?: Item) => (it && icons?.gear[it.id]) || icons?.parts[part]
  const set = (part: string, fn: (r: GearSlot) => void) => update(d => { d.gear ??= {}; fn(d.gear[part] ??= {}) })

  const sel = PARTS.find(([k]) => k === open)
  const withPot = PARTS.filter(([k]) => gear[k]?.pot || gear[k]?.add)
  const bw = bossWorth(store, undefined, undefined, undefined, undefined, { noMp: true }) // 재화 쓰는 화면: MP 부족 안 봄
  const hunt = store.settings.huntShare ?? 0.5 // 마법 부여·옵션 변환에서 일반 사냥 비중
  const lw = bw.gainCode
  // 큐브: 지금 잠재를 뺀 스탯에서 지금·새 잠재를 같은 기준으로 잼 (A04)
  const potLw = (p?: GearPot) => bw.gainCodeWithout(p?.lines.flatMap(l => l ? [[l.stat, l.value] as [string, number]] : []) ?? [])
  const totals = Object.entries(withPot.flatMap(([k]) => [gear[k].pot, gear[k].add]).flatMap(p => p?.lines ?? [])
    .reduce<Record<string, number>>((m, l) => { if (l) m[l.stat] = (m[l.stat] ?? 0) + l.value; return m }, {}))
    // 합계는 '이미 들어 있는 몫' = 빼면 줄어드는 1타 피해 (위에 더하는 방식은 큰 합에서 부풀려짐)
    .map(([stat, value]) => ({ stat, value, worth: -lw(stat, -value) })).sort((a, b) => b.worth - a.worth)
  // 기본 프리셋과 비교: 이 프리셋 전용 장비를 기본 장비 대신 꼈을 때 보스전 딜 (부위별 + 모두)
  const vsBase = useMemo(() => {
    if (isBase || !bw.sim) return null
    const own = preset.data, baseData = store.presets.gear[0].data as GearPreset
    // 스탯창은 연결된 장비 프리셋(linked)을 낀 값 → 두 장비 모두 linked 기준으로 재서 나눔 (이 프리셋을 낀 스탯이면 중복 적용되던 것, A05)
    const linked = gearOf(store, activeId(store, 'gear'))
    const vs = (parts: string[], pick: (k: string) => GearItem | undefined) => 1 + bw.gainLines(parts.flatMap(k => diffLines(pick(k), linked[k]))).gain / 100
    const cmp = (parts: string[]) => (vs(parts, k => own[k]) / vs(parts, k => baseData[k]) - 1) * 100
    // 해제한 부위(장비 없이 덮어쓴 칸)도 비교에 (A06)
    const rows = PARTS.filter(([k]) => own[k]).map(([part, name]) => ({ part, name, a: own[part], b: baseData[part], gain: cmp([part]) }))
    const win = rows.filter(r => r.gain > 0.05)
    return { rows, all: cmp(rows.map(r => r.part)), win, best: cmp(win.map(r => r.part)) }
  }, [store, preset.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const itemText = (e?: { item?: number; level?: number }) => { const i = e?.item ? itemById.get(e.item) : undefined; return i ? `${G.grades[i.grade]} ${G.tiers[i.tier - 1]} Lv${e?.level ?? '?'}` : '없음' }
  const verdict = (g: number) => g > 0.05 ? `+${g.toFixed(2)}% 이 장비가 좋아요` : g < -0.05 ? `${g.toFixed(2)}% 기본 장비가 좋아요` : '거의 차이 없음'

  const cubes = (kind: 'pot' | 'add') => withPot.filter(([k]) => gear[k][kind]).map(([part, name]) => {
    const p = gear[part][kind]!
    const plw = potLw(p) // 지금 잠재를 뺀 기준 (A04)
    const cur = potSum(plw, p)
    const u = G.potential.upgrade[kind === 'pot' ? 'normal' : 'additional'][part]?.[p.grade]
    const o = look(plw, part, p, top, cur)
    // 등급 업 경로: 업까지 평균 큐브 수(보장 횟수에서 끊김) + 다음 등급에서 목표까지. 업하면 옵션은 다음 등급으로 새로 나온다고 봄
    // ponytail: 업 전까지 돌린 큐브에서 지금 등급 목표가 나올 몫은 안 셈, 등급별 큐브 메소 차이도 안 봄
    const nx = u?.next && G.potential.byPart[part]?.[u.next] ? look(plw, part, { ...p, grade: u.next }, top, cur) : null
    const toUp = u?.next ? (u.count ? (1 - (1 - u.p) ** u.count) / u.p : 1 / u.p) : Infinity
    const upRoute = nx && nx.gain > 0 ? { next: u!.next!, gain: nx.gain, tries: toUp + nx.tries } : undefined
    const eff = Math.max(o.gain > 0 ? o.gain / o.tries : 0, upRoute ? upRoute.gain / upRoute.tries : 0)
    return { part, name, kind, grade: p.grade, cur, o, up: u?.next ? u : undefined, upRoute, eff }
  }).sort((a, b) => b.eff - a.eff).map((c, rank) => ({ ...c, rank }))

  return (
    <>
      {/* 장비를 바꾸면 바로 여기서 스탯 반영 여부를 고름 (캐릭터 탭까지 안 가도 되게) */}
      <StatSync store={store} update={update} presetId={activeId(store, 'stats')} onlyPending />
      <Card title="내 장비" sub={`장비·옵션은 프리셋별, 스타포스·잠재는 부위 공통${isBase ? '' : ' · 흐린 칸 = 기본 프리셋 장비를 그대로 씀'}`}>
        <div className="stack">
        <PresetBar kind="gear" store={store} selected={preset} onSelect={setPresetId} update={update} />
        <div className="equip">
          <div className="equip-mid hint">
            <b>{preset.name}</b>
            {!isBase && <small>회색 = 기본 프리셋 장비<br />밝은 칸 = 이 프리셋 전용</small>}
          </div>
          {PARTS.map(([part, name]) => {
            const r = gear[part]
            const it = items[part]?.item ? itemById.get(items[part].item!) : undefined
            return (
              <button key={part} className="tile" aria-pressed={open === part} data-off={!(r || it) || undefined}
                data-inherit={!isBase && it && !preset.data[part] || undefined}
                style={{ ...colorOf(it?.grade), gridArea: part }} onClick={() => setOpen(part)}>
                <Thumb src={img(part, it)} pixel size={40} />
                <span className="tile-name">{name}</span>
                {r && <span className="tile-tag">★{r.star ?? 0}</span>}
                {(r?.pot || r?.add) && <span className="pot-dots">
                  {[r.pot, r.add].map((p, i) => <i key={i} style={p ? gradeStyle(potName(p.grade)) : undefined} data-off={!p || undefined} />)}
                </span>}
              </button>
            )
          })}
        </div>
        </div>
      </Card>

      {vsBase && (
        <Card title="기본 프리셋과 비교" sub="밝은 칸 = 이 프리셋 전용, 회색 = 기본 장비 그대로 · 스타포스·잠재는 공통이라 제외">
          <div className="stack">
            {vsBase.rows.length > 1 && <div className={vsBase.all > 0.05 ? 'notice ok' : 'notice'}><b>모두 합쳐서</b> {verdict(vsBase.all)}</div>}
            {vsBase.rows.length === 0 && <small className="hint">이 프리셋은 기본 프리셋과 같은 장비예요. 부위를 눌러 등급·티어를 바꾸면 이 프리셋 전용 장비가 돼요.</small>}
            {vsBase.rows.map(r => (
              <div key={r.part} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{r.name} <small className="hint">{itemText(r.a)} ↔ 기본 {itemText(r.b)}</small></span>
                <small style={{ color: r.gain > 0.05 ? 'var(--accent-text)' : r.gain < -0.05 ? 'var(--danger)' : 'var(--text-dim)' }}>{verdict(r.gain)}</small>
              </div>
            ))}
            {vsBase.win.length > 0 && vsBase.win.length < vsBase.rows.length && <div className="notice ok">
              <b>좋은 부위만 이 장비로</b> ({vsBase.win.map(r => r.name).join('·')}) 나머지는 기본 장비 → 보스전 딜 +{vsBase.best.toFixed(2)}%
            </div>}
          </div>
        </Card>
      )}

      {/* 아래 내용 높이가 바뀌어도 페이지가 줄지 않게 (보기 바꿀 때 탭 위치가 튀지 않도록) */}
      <div className="stack" style={{ minHeight: '100vh' }}>
      <div className="seg" role="tablist">
        {([['cube', '큐브 추천'], ['sum', '잠재 요약'], ['ench', '마법 부여'], ['conv', '옵션 변환']] as const).map(([id, t]) =>
          <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}>{t}</button>)}
      </div>
      {(view === 'ench' || view === 'conv') && bw.hasStats && <div className="row">
        <small className="hint">일반 몬스터 사냥 비중</small>
        <div className="seg grow">
          {[0, 0.25, 0.5, 0.75].map(w => <button key={w} aria-selected={hunt === w} onClick={() => update(d => { d.settings.huntShare = w })}>{w * 100}%</button>)}
        </div>
      </div>}
      {(view === 'ench' || view === 'conv') && (!bw.hasStats ? <p className="hint">캐릭터 탭에 스탯을 넣으면 계산해요.</p>
        : view === 'ench' ? <Enchant store={store} update={update} presetId={preset.id} bw={bw} hunt={hunt} />
        : <Convert store={store} update={update} presetId={preset.id} bw={bw} hunt={hunt} />)}
      {withPot.length > 0 && view === 'sum' && <>
        <Card title="잠재 합계" sub={`잠재 + 에디셔널 전 부위 합. 오른쪽 = 이 합이 빠지면 줄어드는 ${bw.boss.stage} 보스전 딜`}>
          <div className="bars">
            {totals.map(t => (
              <div key={t.stat} className="bar" data-off={!t.worth || undefined}><span>{label(t.stat)} {show(t.stat, t.value)}</span><b>{gainText(t.worth)}</b></div>
            ))}
          </div>
        </Card>

        <Card title="부위별 잠재" sub="줄 옆 숫자 = 그 줄의 보스전 딜 증가. 흐린 줄은 딜과 무관">
          <div className="potsum">
            {withPot.map(([k, name]) => (
              <div key={k} className="potsum-row">
                <b className="potsum-part">{name}</b>
                {(['pot', 'add'] as const).map(kind => {
                  const p = gear[k][kind]
                  const ws = p?.lines.map(l => l ? lw(l.stat, l.value) : 0) ?? []
                  return (
                    <div key={kind} className="potsum-cell" style={p ? gradeStyle(potName(p.grade)) : undefined}>
                      <span className="potsum-grade">{kind === 'pot' ? '잠재' : '에디'} {p ? potName(p.grade) : '—'}
                        {p && <em>{gainText(ws.reduce((a, b) => a + b, 0))}</em>}</span>
                      {p?.lines.map((l, j) => l && (
                        <small key={j} data-off={!ws[j] || undefined}>{label(l.stat)} {show(l.stat, l.value)}<em>{ws[j] ? gainText(ws[j]) : ''}</em></small>
                      ))}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </Card>

      </>}
      {withPot.length > 0 && view === 'cube' && <>
        {bw.hasStats ? (
          <Card title="큐브 추천" sub="큐브 1개당 기대 상승이 큰 부위부터. 세 줄은 서로 독립이라고 가정">
            <div className="stack">
              <Field label="목표 (이 등급에서 나오는 결과 중)">
                <Select value={top} onChange={e => setTop(+e.target.value)}>
                  {TOPS.map(t => <option key={t} value={t}>상위 {pct(t)} 이상 나올 때까지</option>)}
                </Select>
              </Field>
              {(['pot', 'add'] as const).map(kind => (
                <div key={kind} className="stack" style={{ gap: 'var(--sp-1)' }}>
                  <b>{kind === 'pot' ? '미라클 큐브 (잠재)' : '에디셔널 큐브'}</b>
                  {cubes(kind).filter(c => all || c.rank < 5).map(c => (
                    <button key={c.part} className="cube-row" data-good={c.rank === 0 || undefined}
                      onClick={() => setRoll({ part: c.part, kind, name: c.name, draft: gear[c.part][kind], used: 0 })}>
                      <div><b>{c.name}</b> <span className="potsum-grade" style={gradeStyle(potName(c.grade))}>{potName(c.grade)}</span>
                        <small>현재 {gainText(c.cur)} · 상위 {pct(c.o.atLeast)}</small></div>
                      <div><b>{c.o.gain > 0 ? `${gainText(c.o.gain)} · ${c.o.tries < 1e4 ? `평균 ${ko(Math.round(c.o.tries))}개` : '너무 많음'}` : '이미 목표 이상'}</b>
                        <small>기억하기 1회 기대 {gainText(c.o.keepGain)} · 더 좋을 확률 {pct(c.o.pBetter)}{c.up ? ` · 등급 업 ${pct(c.up.p)} (${c.up.count}회 보장)` : ''}</small>
                        {c.upRoute && c.upRoute.gain / c.upRoute.tries > (c.o.gain > 0 ? c.o.gain / c.o.tries : 0) && <small>등급 업 노리면 {potName(c.upRoute.next)} 목표까지 {gainText(c.upRoute.gain)} · 평균 {ko(Math.round(c.upRoute.tries))}개 (이쪽이 효율 좋음)</small>}</div>
                    </button>
                  ))}
                </div>
              ))}
              {withPot.length > 5 && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? '위 5개만' : '모든 부위 보기'}</Button>}
              <p className="hint">부위를 누르면 나온 결과를 넣고 멈출지 봐요. 목표 = 그 기준 이상이 나오면 멈춤 (기억하기 없이). 순서는 큐브 1개당 효율, 등급 업까지 노리는 쪽이 낫으면 그 경로로 (업 확률·보장 횟수 반영).</p>
            </div>
          </Card>
        ) : <p className="hint">캐릭터 탭에 스탯을 넣으면 줄별 가치와 큐브 추천을 계산해요.</p>}
      </>}
      </div>
      <Sheet open={!!sel} onClose={() => setOpen(null)} title={sel && `${sel[1]} 편집`}>
        {sel && <ItemDetail store={store} update={update} presetId={preset.id} part={sel[0]} name={sel[1]} img={img} close={() => setOpen(null)} toScrolls={toScrolls} />}
      </Sheet>
      <Sheet open={!!roll} onClose={() => setRoll(null)}>
        {roll && <CubeRoll r={roll} setRoll={setRoll} cur={gear[roll.part]?.[roll.kind]} lw={potLw(gear[roll.part]?.[roll.kind])} top={top} setTop={setTop} set={set} />}
      </Sheet>
    </>
  )
}
