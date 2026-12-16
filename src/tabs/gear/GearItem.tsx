import { useState, type ReactNode } from 'react'
import sf from '../../data/starforce.json'
import { knownLevel, optionValues, restarValue } from '../../engine/growth/gear'
import { boardsOf, findPreset, gearOf, gearSlot, isBaseGear, stash, type GearItem, type GearLine, type GearPreset, type GearSlot, type StoreData } from '../../state/store'
import { Button, NumberInput, Select, TextInput, Thumb } from '../../app/ui'
import GearCompare, { GearBox, GearCard } from './GearCompare'
import { G, GEAR_GRADES, PotEditor, fits, SLOTS, colorOf, ench, itemAt, itemById, label, near, optColor, optStat, show, sourceName, type Item } from './gearData'

/**
 * 화면 값이 이 레벨·성에서 몇 단계인지. 부 옵션 값엔 마법 부여가 더해져 있어 빼고 맞춤.
 * tag = 줄 끝 짧은 표시 (범위는 마우스를 올리면), warn = 범위 밖일 때만 줄 아래 안내
 */
function step(optionId: number | undefined, level: number | undefined, star: number, slot: 'main' | 'sub', value: number, ench = 0): { tag?: ReactNode; warn?: ReactNode } {
  if (!optionId || !value) return {}
  if (!level) return { tag: <span className="step" title="장비 레벨을 넣으면 몇 단계인지 계산해요">?</span> }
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
    return { tag: <span className="step off">밖</span>, warn: <small className="hint step-off">{ench ? `부여 뺀 ${show(stat, value - ench)}` : show(stat, value)}이 Lv{level} ★{star} 범위 {range} 밖{lvText}</small> }
  }
  const max = k === values.length
  return { tag: <span className={max && values.length > 1 ? 'step max' : 'step'} title={`범위 ${range}`}>{values.length < 2 ? '고정' : max ? '최대' : `${k}/${values.length}`}</span> }
}

interface Props {
  store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; part: string; name: string
  img: (part: string, it?: Item) => string | undefined; close: () => void; toScrolls?: () => void
}

/** 장비 한 부위 편집 (장비·주/부 옵션은 프리셋별, 스타포스·잠재·메모는 슬롯 공통). 머리의 '새 장비와 비교'로 바꿔 끼우기 화면 */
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
  const [tab, setTab] = useState<'edit' | 'new' | 'box'>('edit') // 편집 / 새 장비 비교 / 보관함
  const b = boards[part]
  const scrollText = b?.length ? `주문서 ${b.filter(e => e.ok).length}작 · ${b.length}/${SLOTS}칸` : ''
  const r = gear[part] ?? {}
  const e = items[part] ?? {}
  const it = e.item ? itemById.get(e.item) : undefined
  // 끄는 동안은 이 화면만 갱신, 놓을 때 저장 (움직일 때마다 저장하면 앱 전체 재계산·워커 계산이 돌아 렉)
  const [drag, setDrag] = useState<number | null>(null)
  const star = drag ?? r.star ?? 0
  // 주·부 옵션 값도 새 성에 맞춰 바꿈 (성 올릴 때마다 값을 다 다시 넣던 것). 성은 칸 공통이라 이 부위를 가진 모든 프리셋 장비에
  const commitStar = () => {
    if (drag == null) return
    const from = r.star ?? 0, to = drag
    update(d => {
      ;(d.gear ??= {})[part] ??= {}
      d.gear[part].star = to
      for (const p of d.presets.gear) {
        const g = (p.data as GearPreset)[part], gi = g?.item ? itemById.get(g.item) : undefined
        if (!g?.level || !gi || from === to) continue
        g.main = g.main?.map((v, i) => gi.main[i] ? restarValue(gi.main[i], g.level!, from, to, 'main', v) : v)
        g.sub = g.sub?.map(l => {
          const oid = l && [...gi.fixedSub, ...gi.randomSub].find(o => optStat(o) === l.stat)
          return l && oid ? { ...l, value: restarValue(oid, g.level!, from, to, 'sub', l.value, l.ench) } : l
        })
      }
    })
    setDrag(null)
  }
  const bonus = sf.bonuses[star]
  // 끄는 동안 값도 새 성 기준으로 미리 보여줌 (성만 바뀌고 값은 옛 값이라 '밖' 경고가 떴다 사라지던 것)
  const pv = (oid: number | undefined, slot: 'main' | 'sub', v: number, extra?: number) =>
    drag != null && oid && e.level ? restarValue(oid, e.level, r.star ?? 0, drag, slot, v, extra) : v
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
  const same = it ? G.items.filter(i => fits(i, part) && i.grade === it.grade && i.tier === it.tier) : []
  // 레이드·파티 던전·이벤트 장비는 등급·티어를 맞춰야 출처 칸이 보여 찾기 어려움 → 이 부위 특수 장비를 바로 고르는 칸 (사용자 댓글 '카오스 자쿰 투구')
  const special = G.items.filter(i => fits(i, part) && i.source !== '일반').sort((a, b) => a.code.localeCompare(b.code) || a.id - b.id)
  const fixed = it?.fixedSub.map(optStat) ?? []
  const randomStats = [...new Set(it?.randomSub.map(optStat) ?? [])]
  const maxRandom = it ? it.countP.reduce((m, p, n) => p > 0 ? n : m, 0) : 0
  const sub = e.sub ?? []
  const setSub = (i: number, l: GearLine | null) => setItem(g => {
    const list = [...(g.sub ?? [])]
    list[i] = l
    g.sub = list
  })

  const head = (
    <div className="detail-head">
      <Thumb src={img(part, it)} pixel size={56} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="item-title">{it ? <b className="item-name" style={colorOf(it.grade)}>{G.grades[it.grade]} {G.tiers[it.tier - 1]}</b> : <span className="hint">장비 없음</span>}</div>
        <div className="cmp-chips">
          {e.level ? <span>Lv{e.level}</span> : null}{star > 0 && <span>★{star}</span>}
          {it && it.source !== '일반' && <span>{sourceName(it).split(' · ')[0]}</span>}
          {scrollText && <span>{scrollText}</span>}
          {!base && <span>{own ? '이 프리셋 전용' : '기본 프리셋 장비'}</span>}
        </div>
      </div>
      <div className="detail-acts">
        {toScrolls && it && <Button size="sm" variant="ghost" onClick={() => {
          // 주문서 탭 '진행 중'의 부위를 이 장비로 바꾸고 이동
          update(d => { const o = d.scrollOpt ??= { goal: 3, owned: {}, board: [] }; o.boards = boardsOf(o); o.part = part })
          close()
          toScrolls()
        }}>주문서 입력</Button>}
        {(base || own) && it && <Button size="sm" variant="ghost" onClick={unequip}>해제{base ? ' (보관함으로)' : ''}</Button>}
      </div>
    </div>
  )
  const nBox = (store.inventory.gearBox ?? []).filter(x => fits(itemById.get(x.gear.item ?? 0), part)).length
  const tabs: [typeof tab, string][] = [['edit', '편집'], ['new', '새 장비 비교'], ['box', `보관함${nBox ? ` ${nBox}` : ''}`]]

  return (
    <div className="item-detail wide">
      {head}
      {!base && !own && <small className="hint">기본 프리셋 장비예요. 값을 고치면 기본에도 바뀌고, 등급·티어를 바꾸면 이 프리셋 전용이 돼요.</small>}
      <div className="seg" role="tablist">
        {tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>

      {tab !== 'edit' ? <div className="cmp-cols">
        {/* 왼쪽: 지금 장비 고정 (읽기 전용), 오른쪽: 새 장비 입력 / 보관함 */}
        <aside className="cmp-now">
          <GearCard g={e} title="지금 장비" img={img} part={part} />
          <small className="hint">스타포스·잠재는 칸에 남아서 바꿔 껴도 그대로예요. 비교는 주·부 옵션만.</small>
        </aside>
        {tab === 'new' ? <GearCompare store={store} update={update} presetId={presetId} part={part} cur={e} done={setTab} />
          : <GearBox store={store} update={update} presetId={presetId} part={part} cur={e} own={base || own} img={img} />}
      </div>
      : <div className="detail-cols">
      <section className="stack detail-sec">
      <h3 className="sec-title">장비</h3>
      <div className="pot grade">
        <Select value={it?.grade ?? ''} aria-label="등급" style={colorOf(it?.grade)}
          onChange={e => e.target.value ? pick(e.target.value, it?.tier ?? 1) : unequip()}>
          <option value="">등급 —</option>
          {GEAR_GRADES.filter(g => G.items.some(i => fits(i, part) && i.grade === g)).map(g => <option key={g} value={g} style={optColor(G.grades[g])}>{G.grades[g]}</option>)}
        </Select>
        <Select value={it?.tier ?? 1} disabled={!it} aria-label="티어" onChange={e => it && pick(it.grade, +e.target.value)}>
          {G.tiers.map((t, i) => (!it || G.items.some(x => fits(x, part) && x.grade === it.grade && x.tier === i + 1)) && <option key={t} value={i + 1}>{t}</option>)}
        </Select>
        <NumberInput value={e.level ?? 0} min={0} aria-label="장비 레벨" placeholder="레벨" onValue={v => setItem(g => { g.level = v })} />
      </div>
      {special.length > 0 && (
        <Select value={it && it.source !== '일반' ? it.id : ''} aria-label="레이드·특수 장비" onChange={ev => ev.target.value && retarget(itemById.get(+ev.target.value))}>
          <option value="">레이드·파티 던전·이벤트 장비 고르기</option>
          {special.map(i => <option key={i.id} value={i.id} style={optColor(G.grades[i.grade])}>{sourceName(i).split(' · ')[0]} · {G.grades[i.grade]} {G.tiers[i.tier - 1]}</option>)}
        </Select>
      )}
      {same.length > 1 && (
        <Select value={it!.id} aria-label="출처" onChange={ev => retarget(itemById.get(+ev.target.value))}>
          {same.map(i => <option key={i.id} value={i.id}>{sourceName(i)}</option>)}
        </Select>
      )}
      <div className="row">
        <span className="hint" style={{ minWidth: '4.5em' }}>스타포스</span>
        <input type="range" className="grow" min={0} max={sf.maxStar} value={star} aria-label="스타포스"
          onChange={e => setDrag(+e.target.value)} onPointerUp={commitStar} onKeyUp={commitStar} onBlur={commitStar} />
        <b style={{ minWidth: '3em', textAlign: 'right' }}>★{star}</b>
      </div>
      {star > 0 && <small className="hint">
        주 옵션 +{bonus.mainPct}%{bonus.subPct ? ` · 부 옵션 +${bonus.subPct}%` : ''}{bonus.finalDamagePct ? ` · 최종 데미지 +${bonus.finalDamagePct}%` : ''}
      </small>}

      {it && <>
        <h3 className="sec-title">주 옵션 <small className="hint">게임 표시값</small></h3>
        {it.main.map((oid, i) => {
          const stat = optStat(oid), mv = pv(oid, 'main', e.main?.[i] ?? 0), s = step(oid, e.level, star, 'main', mv)
          return (
            <div key={stat}>
              <div className="opt-row">
                <span>{label(stat)}</span>
                <NumberInput value={mv} min={0} aria-label={label(stat)}
                  onValue={v => setItem(g => { const m = [...(g.main ?? [])]; m[i] = v; g.main = m })} />
                {s.tag ?? <span />}
              </div>
              {s.warn}
            </div>
          )
        })}

        {fixed.length + maxRandom > 0 && <>
          <h3 className="sec-title">부 옵션 <small className="hint">마법 부여 포함 표시값</small></h3>
          {Array.from({ length: fixed.length + maxRandom }, (_, i) => {
            const l = sub[i] ?? (fixed[i] ? { stat: fixed[i], value: 0 } : null)
            const ev = l ? ench(l.stat) : []
            const oid = l ? [...(it.fixedSub ?? []), ...it.randomSub].find(o => optStat(o) === l.stat) : undefined
            const sv = l ? pv(oid, 'sub', l.value, l.ench) : 0
            const s = l ? step(oid, e.level, star, 'sub', sv, l.ench) : {}
            return (
              <div key={i}>
                <div className="opt-row sub">
                  {fixed[i] ? <span>{label(fixed[i])} <small className="hint">고정</small></span> : (
                    <Select value={l?.stat ?? ''} aria-label="부 옵션" onChange={e => setSub(i, e.target.value ? { stat: e.target.value, value: 0 } : null)}>
                      <option value="">없음</option>
                      {randomStats.map(k => <option key={k} value={k}>{label(k)}</option>)}
                    </Select>
                  )}
                  <NumberInput value={sv} min={0} step="any" disabled={!l} aria-label="수치"
                    onValue={v => l && setSub(i, { ...l, value: v })} />
                  <Select value={l?.ench ?? ''} disabled={!ev.length} aria-label="마법 부여"
                    onChange={e => l && setSub(i, { ...l, ench: e.target.value ? +e.target.value : undefined })}>
                    <option value="">부여 —</option>
                    {l && ev.map(v => <option key={v} value={v}>+{show(l.stat, v)}</option>)}
                  </Select>
                  {s.tag ?? <span />}
                </div>
                {s.warn}
              </div>
            )
          })}
        </>}
      </>}
      </section>

      <section className="stack detail-sec">
      <h3 className="sec-title">잠재능력</h3>
      <PotEditor title="잠재능력" part={part} pot={r.pot} locked={star < sf.potentialStar ? `${sf.potentialStar}성부터 개방` : ''}
        onChange={p => set(g => { g.pot = p })} />
      <PotEditor title="에디셔널 잠재능력" part={part} pot={r.add} locked={star < sf.additionalPotentialStar ? `${sf.additionalPotentialStar}성부터 개방` : ''}
        onChange={p => set(g => { g.add = p })} />

      <h3 className="sec-title">메모</h3>
      <TextInput defaultValue={r.memo ?? ''} aria-label="메모" placeholder="이 부위 메모" onBlur={e => set(g => { g.memo = e.target.value || undefined })} />
      {base && (gear[part] || items[part]) && <div><Button size="sm" variant="danger" onClick={() => {
        if (confirm(`${name}: 이 프리셋의 장비와 슬롯 강화(스타포스·잠재) 기록을 지울까요? 장비 옵션은 보관함에 남아요.`)) update(d => {
          delete d.gear?.[part]
          const p = findPreset<GearPreset>(d, 'gear', presetId)
          stash(d, part, p.data[part]) // 장비 옵션은 보관함에 남김
          delete p.data[part]
        }, `${name} 기록을 지웠어요`)
      }}>기록 지우기</Button></div>}
      </section>
      </div>}
    </div>
  )
}
