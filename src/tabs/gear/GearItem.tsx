import sf from '../../data/starforce.json'
import { knownLevel, optionValues } from '../../engine/growth/gear'
import { boardsOf, findPreset, gearOf, gearSlot, isBaseGear, stash, type GearItem, type GearLine, type GearPreset, type GearSlot, type StoreData } from '../../state/store'
import { Badge, Button, Field, Fold, NumberInput, Select, TextInput, Thumb } from '../../app/ui'
import GearCompare, { GearBox } from './GearCompare'
import { G, GEAR_GRADES, PotEditor, SLOTS, colorOf, ench, itemAt, itemById, label, near, optStat, show, type Item } from './gearData'

/** 화면 값이 이 레벨·성에서 몇 단계인지. 부 옵션 값엔 마법 부여가 더해져 있어 빼고 맞춤 */
function stepHint(optionId: number | undefined, level: number | undefined, star: number, slot: 'main' | 'sub', value: number, ench = 0) {
  if (!optionId || !value) return null
  if (!level) return <small className="hint">장비 레벨을 넣으면 몇 단계인지 계산해요</small>
  const { stat, values } = optionValues(optionId, level, star, slot)
  const k = values.findIndex(v => near(v, value - ench)) + 1
  const range = values.length > 1 ? `${show(stat, values[0])}~${show(stat, values.at(-1)!)}` : show(stat, values[0])
  if (!k) {
    // 맞는 레벨 찾기 (장비 레벨을 잘못 넣은 경우가 가장 흔함)
    const fit: number[] = []
    for (let lv = Math.max(1, level - 40); lv <= level + 40; lv++) if (knownLevel(lv) && optionValues(optionId, lv, star, slot).values.some(v => near(v, value - ench))) fit.push(lv)
    // 이어지는 레벨만 범위로 묶음 (31, 33만 맞는데 31~33으로 보이던 것, A09)
    const runs = fit.reduce<number[][]>((r, lv) => { const last = r.at(-1); if (last && lv === last.at(-1)! + 1) last.push(lv); else r.push([lv]); return r }, [])
    const lvText = fit.length ? ` · 레벨 ${runs.slice(0, 3).map(r => r.length > 1 ? `${r[0]}~${r.at(-1)}` : r[0]).join('·')}${runs.length > 3 ? ' 등' : ''}이면 맞음` : ' · 스타포스·마법 부여 확인'
    return <small className="hint step-off">{ench ? `부여 뺀 ${show(stat, value - ench)}` : show(stat, value)}이 Lv{level} ★{star} 범위 {range} 밖{lvText}</small>
  }
  return <small className="hint">{values.length > 1 ? <><b className={k === values.length ? 'step-max' : undefined}>{k}/{values.length}단계{k === values.length ? ' 최대' : ''}</b> · </> : '고정 · '}범위 {range}</small>
}

interface Props {
  store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; part: string; name: string
  img: (part: string, it?: Item) => string | undefined; close: () => void; toScrolls?: () => void
}

/** 장비 한 부위 편집 (장비·주/부 옵션은 프리셋별, 스타포스·잠재·메모는 슬롯 공통) */
export default function ItemDetail({ store, update, presetId, part, name, img, close, toScrolls }: Props) {
  const gear = store.gear ?? {}
  const items = gearOf(store, presetId)
  const base = isBaseGear(store, presetId), own = !!findPreset<GearPreset>(store, 'gear', presetId).data[part]
  const boards = store.scrollOpt ? boardsOf(store.scrollOpt) : {}
  const set = (fn: (r: GearSlot) => void) => update(d => { d.gear ??= {}; fn(d.gear[part] ??= {}) })
  // 값 고치기는 그 장비에 (덧입지 않은 부위면 기본 프리셋 장비), 장비를 바꾸면 이 프리셋 전용으로 덧입음
  const setItem = (fn: (r: GearItem) => void) => update(d => fn(gearSlot(d, presetId, part)))
  const setOwn = (fn: (r: GearItem) => void) => update(d => { const p = findPreset<GearPreset>(d, 'gear', presetId); fn(p.data[part] ??= { level: items[part]?.level }) })
  // 해제: 이 프리셋 것이면 보관함으로. 기본 장비를 물려받은 부위면 이 프리셋에서만 비움 (기본 프리셋 장비는 그대로)
  const unequip = () => update(d => {
    const p = findPreset<GearPreset>(d, 'gear', presetId)
    if (base || own) { stash(d, part, p.data[part]); delete p.data[part] } else p.data[part] = { level: items[part]?.level }
  }, '장비를 해제했어요')
  const b = boards[part]
  const scrollText = b?.length ? `주문서 ${b.filter(e => e.ok).length}작 · ${b.length}/${SLOTS}칸` : ''
  const r = gear[part] ?? {}
  const e = items[part] ?? {}
  const it = e.item ? itemById.get(e.item) : undefined
  const star = r.star ?? 0
  const bonus = sf.bonuses[star]
  // 등급·티어가 바뀌면 일반 장비 우선. 주 옵션 구성이 달라지면 입력값 버림
  // 장비 바꾸기 (등급·티어·출처 공통). 주 옵션 구성이 다르면 버리고, 부 옵션은 새 장비 칸에 맞는 것만 남김
  const retarget = (next: Item | undefined) => setOwn(g => {
    if (g.item === next?.id) return
    g.item = next?.id
    delete g.conv // 변환 기록은 그 장비 것 (줄 수가 바뀌면 남은 줄을 변환 못 하던 것, A08)
    if (next?.main.join() !== it?.main.join()) delete g.main
    // 부 옵션: 고정 칸은 그 고정 옵션만, 나머지 칸은 새 장비에 있는 옵션만 (출처만 바꿔도 고정 칸에 옛 줄이 남던 것, A07)
    if (next && g.sub) {
      const fixedNext = next.fixedSub.map(optStat)
      const n = fixedNext.length + next.countP.reduce((m, p, k) => p > 0 ? k : m, 0)
      const ok = new Set(next.randomSub.map(optStat))
      g.sub = g.sub.slice(0, n).map((l, i) => !l ? null : i < fixedNext.length ? (l.stat === fixedNext[i] ? l : null) : ok.has(l.stat) ? l : null)
    }
  })
  const pick = (grade: string, tier: number) => retarget(itemAt(part, grade, tier))
  const same = it ? G.items.filter(i => i.part === part && i.grade === it.grade && i.tier === it.tier) : []
  const fixed = it?.fixedSub.map(optStat) ?? []
  const randomStats = [...new Set(it?.randomSub.map(optStat) ?? [])]
  const maxRandom = it ? it.countP.reduce((m, p, n) => p > 0 ? n : m, 0) : 0
  const sub = e.sub ?? []
  const setSub = (i: number, l: GearLine | null) => setItem(g => {
    const list = [...(g.sub ?? [])]
    list[i] = l
    g.sub = list
  })

  return (
    <div className="item-detail wide">
      {/* 머리: 지금 장비 한눈에 + 자주 쓰는 동작 */}
      <div className="detail-head compare">
        <div className="row">
          <Thumb src={img(part, it)} pixel size={48} />
          <div className="grow">
            <div className="item-title">{it ? <Badge grade={G.grades[it.grade].replace('+', '')}>{G.grades[it.grade]} {G.tiers[it.tier - 1]}</Badge> : <span className="hint">장비 없음</span>}
              {e.level ? <small>Lv{e.level}</small> : null}{star > 0 && <small>★{star}</small>}</div>
            <small className="hint">{[scrollText, base ? '' : own ? '이 프리셋 전용 장비' : '기본 프리셋 장비 (값을 고치면 기본에도 반영, 등급·티어를 바꾸면 이 프리셋 전용)'].filter(Boolean).join(' · ')}</small>
          </div>
        </div>
        <div className="row">
          {toScrolls && <Button size="sm" variant="ghost" onClick={() => {
            // 주문서 탭 '진행 중'의 부위를 이 장비로 바꾸고 이동
            update(d => { const o = d.scrollOpt ??= { goal: 3, owned: {}, board: [] }; o.boards = boardsOf(o); o.part = part })
            close()
            toScrolls()
          }}>주문서 입력</Button>}
          {(base || own) && it && <Button size="sm" variant="ghost" onClick={unequip}>장비 해제{base ? ' (보관함으로)' : ' (기본 장비로)'}</Button>}
        </div>
      </div>

      <div className="detail-cols">
      <section className="stack detail-sec">
      <h3 className="sec-title">장비</h3>
      <Field label="장비 등급 · 티어 · 레벨">
        <div className="pot grade">
          <Select value={it?.grade ?? ''} aria-label="등급" style={colorOf(it?.grade)}
            onChange={e => e.target.value ? pick(e.target.value, it?.tier ?? 1) : unequip()}>
            <option value="">—</option>
            {GEAR_GRADES.filter(g => G.items.some(i => i.part === part && i.grade === g)).map(g => <option key={g} value={g}>{G.grades[g]}</option>)}
          </Select>
          <Select value={it?.tier ?? 1} disabled={!it} aria-label="티어" onChange={e => it && pick(it.grade, +e.target.value)}>
            {G.tiers.map((t, i) => (!it || G.items.some(x => x.part === part && x.grade === it.grade && x.tier === i + 1)) && <option key={t} value={i + 1}>{t}</option>)}
          </Select>
          <NumberInput value={e.level ?? 0} min={0} aria-label="장비 레벨" onValue={v => setItem(g => { g.level = v })} />
        </div>
      </Field>
      {same.length > 1 && (
        <Field label="출처">
          <Select value={it!.id} onChange={ev => retarget(itemById.get(+ev.target.value))}>
            {same.map(i => <option key={i.id} value={i.id}>{i.source} · {i.code}{i.fixedSub.length ? ' (고정 부 옵션)' : ''}</option>)}
          </Select>
        </Field>
      )}

      <Field label={`스타포스 (0~${sf.maxStar})`}>
        <div className="row">
          <input type="range" className="grow" min={0} max={sf.maxStar} value={star}
            onChange={e => set(g => { g.star = +e.target.value })} />
          <b style={{ minWidth: '3em', textAlign: 'right' }}>★{star}</b>
        </div>
        {star > 0 && <small className="hint">
          주 옵션 +{bonus.mainPct}%{bonus.subPct ? ` · 부 옵션 +${bonus.subPct}%` : ''}{bonus.finalDamagePct ? ` · 최종 데미지 +${bonus.finalDamagePct}%` : ''}
        </small>}
      </Field>

      {it && <>
        <h3 className="sec-title">주 · 부 옵션</h3>
        <Field label="주 옵션 (게임 표시값)">
          <div className="stack" style={{ gap: 'var(--sp-1)' }}>
            {it.main.map((oid, i) => {
              const stat = optStat(oid)
              return (
                <div key={stat}>
                  <div className="pot pot2">
                    <span className="hint">{label(stat)}</span>
                    <NumberInput value={e.main?.[i] ?? 0} min={0} aria-label={label(stat)}
                      onValue={v => setItem(g => { const m = [...(g.main ?? [])]; m[i] = v; g.main = m })} />
                  </div>
                  {stepHint(oid, e.level, star, 'main', e.main?.[i] ?? 0)}
                </div>
              )
            })}
          </div>
        </Field>

        {fixed.length + maxRandom > 0 && (
          <Field label="부 옵션 · 마법 부여 (게임 표시값)">
            <div className="stack" style={{ gap: 'var(--sp-1)' }}>
              {Array.from({ length: fixed.length + maxRandom }, (_, i) => {
                const l = sub[i] ?? (fixed[i] ? { stat: fixed[i], value: 0 } : null)
                const ev = l ? ench(l.stat) : []
                const oid = l ? [...(it.fixedSub ?? []), ...it.randomSub].find(o => optStat(o) === l.stat) : undefined
                return (
                  <div key={i}>
                  <div className="pot sub">
                    {fixed[i] ? <span className="hint">{label(fixed[i])} (고정)</span> : (
                      <Select value={l?.stat ?? ''} aria-label="부 옵션" onChange={e => setSub(i, e.target.value ? { stat: e.target.value, value: 0 } : null)}>
                        <option value="">없음</option>
                        {randomStats.map(k => <option key={k} value={k}>{label(k)}</option>)}
                      </Select>
                    )}
                    <NumberInput value={l?.value ?? 0} min={0} step="any" disabled={!l} aria-label="수치"
                      onValue={v => l && setSub(i, { ...l, value: v })} />
                    <Select value={l?.ench ?? ''} disabled={!ev.length} aria-label="마법 부여"
                      onChange={e => l && setSub(i, { ...l, ench: e.target.value ? +e.target.value : undefined })}>
                      <option value="">부여 —</option>
                      {l && ev.map(v => <option key={v} value={v}>+{show(l.stat, v)}</option>)}
                    </Select>
                  </div>
                  {l && stepHint(oid, e.level, star, 'sub', l.value, l.ench)}
                  </div>
                )
              })}
            </div>
          </Field>
        )}
      </>}
      </section>

      <section className="stack detail-sec">
      <h3 className="sec-title">잠재능력</h3>
      <PotEditor title="잠재능력" part={part} pot={r.pot} locked={star < sf.potentialStar ? `${sf.potentialStar}성부터 개방` : ''}
        onChange={p => set(g => { g.pot = p })} />
      <PotEditor title="에디셔널 잠재능력" part={part} pot={r.add} locked={star < sf.additionalPotentialStar ? `${sf.additionalPotentialStar}성부터 개방` : ''}
        onChange={p => set(g => { g.add = p })} />

      <h3 className="sec-title">바꿔 끼우기</h3>
      {it && <Fold title="새 장비와 비교 (얼마나 세지나)"><GearCompare store={store} update={update} presetId={presetId} part={part} cur={e} /></Fold>}
      <Fold title="보관함 (뺀 장비 다시 끼우기)"><GearBox store={store} update={update} presetId={presetId} part={part} cur={e} own={base || own} img={img} /></Fold>

      <Field label="메모">
        <TextInput defaultValue={r.memo ?? ''} onBlur={e => set(g => { g.memo = e.target.value || undefined })} />
      </Field>
      {base && (gear[part] || items[part]) && <div><Button size="sm" variant="danger" onClick={() => {
        if (confirm(`${name}: 이 프리셋의 장비와 슬롯 강화(스타포스·잠재) 기록을 지울까요? 장비 옵션은 보관함에 남아요.`)) update(d => {
          delete d.gear?.[part]
          const p = findPreset<GearPreset>(d, 'gear', presetId)
          stash(d, part, p.data[part]) // 장비 옵션은 보관함에 남김
          delete p.data[part]
        }, `${name} 기록을 지웠어요`)
      }}>기록 지우기</Button></div>}
      </section>
      </div>
    </div>
  )
}
