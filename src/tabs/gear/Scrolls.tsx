// 주문서 강화. 모든 비교는 "성공 횟수"가 아니라 내 스탯 기준 피해 증가(%)와 주문의 흔적으로 한다.
// 하위 탭: 진행 중(내 장비 판) · 전략(처음부터 최적 순서) · 직접 비교(내가 정한 조합)
/* eslint-disable react-hooks/exhaustive-deps -- 계산 메모는 입력을 모은 서명 문자열(m.sig)로 판단 */
import { useEffect, useMemo, useState } from 'react'
import bosses from '../../../data/stage-bosses.json'
import { defaultAvoidCurve, expectedHit, marginalGain, tableAvoidCurve, type OptionKey, type Stats } from '../../engine/sim/damage'
import { successChance, type Scroll, type ScrollData } from '../../engine/growth/scrollJourney'
import { RESET, finishFixed, scrollOutcomes, solveScrolls, type Candidate, type Solution } from '../../engine/growth/scrollOptimizer'
import { PARTS, activeId, boardsOf, findPreset, type ScrollEntry, type ScrollOpt, type ScrollSettings, type StoreData } from '../../state/store'
import { Button, Card, Check, Field, Fold, NumberInput, Select, Sheet, Stat, TextInput, Thumb, ko } from '../../app/ui'
import { POT_NAME } from './gearData'

type Update = (fn: (d: StoreData) => void, label?: string) => void
interface Props { store: StoreData; update: Update }

const DEF_OPT: ScrollOpt = { goal: 3, owned: {}, board: [] }
const SAFE_RISK = 0.1 // 이 장비가 초기화될 확률이 이보다 낮으면 특수 주문서를 넣어도 안전
const OWNED_KINDS = new Set(['drop', 'raid', 'event', 'slot'])
const KEY: Record<string, OptionKey> = { Attack: 'attackFlatLine', MainStat: 'mainStat', AttackPower2: 'damageAmp' }
const LABEL: Record<string, string> = { Attack: '공격력', MainStat: '주스탯', AttackPower2: '증폭' }
// 스탯 미입력 시 대략 가중치 (피해 % 증가): 공격력·주스탯 1000 ≈ 1%, 증폭 1% ≈ 1%
const FALLBACK: Record<string, number> = { Attack: 0.001, MainStat: 0.001, AttackPower2: 1 }
const U = 20 // 기준 주문서(최고 흔적 15%) 1회 성공 = 20단위. 가치 반올림 해상도
const BONUS_SLOTS = [4, 9] // 0부터: 5칸 +10%p, 10칸 +20%p
const pct = (p: number) => `${(p * 100).toFixed(p > 0 && p < 0.01 ? 2 : 0)}%`
const short = (s: Scroll) => s.name.replace('레벨 주문서', '').replace(/ ?주문서/, '')

function defaults(data: ScrollData, level: number): ScrollSettings {
  const best = data.scrolls.filter(s => s.kind === 'trace' && s.baseP === 0.7 && (s.requireLevel ?? s.viewLevel ?? 0) <= level)
    .sort((a, b) => (b.viewLevel ?? 0) - (a.viewLevel ?? 0))[0] ?? data.scrolls.find(s => s.kind !== 'reset')!
  return { ids: Array(data.rules.slotBonus.length).fill(best.id), target: 5, guildLevel: 0, membership: false, stopWhenImpossible: true }
}

/** 스탯·주문서 → 가치 단위, 후보 목록 */
function buildModel(data: ScrollData, store: StoreData, opt: ScrollOpt, plan: ScrollSettings) {
  const { level, chapter } = store.profile
  const stats = findPreset<Stats>(store, 'stats', activeId(store, 'stats')).data
  const boss = bosses.bosses.find(b => b.stage.startsWith(`${chapter}-`)) ?? bosses.bosses[bosses.bosses.length - 1]
  const tgt = { defense: boss.defense, evasion: boss.evasion, isBoss: true }
  const curve = store.settings.avoidChanceByGap ? tableAvoidCurve(store.settings.avoidChanceByGap) : defaultAvoidCurve
  const hasStats = expectedHit(stats, tgt, { isSkill: false }, curve) > 0
  const gain = (stat: string, amount: number) => !KEY[stat] ? 0
    : hasStats ? marginalGain(stats, KEY[stat], amount, tgt, { isSkill: false }, curve) : FALLBACK[stat] * amount

  const resetCost = data.scrolls.find(s => s.kind === 'reset')?.costs.MAGIC_SCROLL ?? 0
  const traces = data.scrolls.filter(s => s.kind === 'trace' && (s.requireLevel ?? s.viewLevel ?? 0) <= level)
  const specials = data.scrolls.filter(s => OWNED_KINDS.has(s.kind))
  const owned = specials.filter(s => (opt.owned[s.id] ?? 0) > 0)
  const outs = new Map(data.scrolls.filter(s => s.kind !== 'reset').map(s => [s.id, scrollOutcomes(s, gain)]))
  const value = (s: Scroll) => outs.get(s.id)!.reduce((t, o) => t + o.value * o.p, 0) // 성공 1회 피해 증가 %
  const byValue = (a: Scroll, b: Scroll) => value(b) - value(a)
  const ref = [...traces].sort(byValue)[0] as Scroll | undefined
  const unit = ref ? value(ref) / U : 1 // 1단위 = 피해 %
  const cand = (s: Scroll): Candidate => ({
    scroll: s, cost: s.kind === 'trace' ? s.costs.MAGIC_SCROLL ?? 0 : 0,
    outcomes: outs.get(s.id)!.map(o => ({ units: Math.round(o.value / unit), p: o.p })),
  })
  const ofRate = (rate: number) => [...traces].filter(s => s.baseP === rate).sort(byValue)[0] as Scroll | undefined
  // 최적화 후보: 확률별 가장 좋은 흔적 주문서만. 특수 주문서는 수량이 한정이라 초기화 반복 계산에 못 넣음
  // (넣으면 무제한으로 쓰는 답이 나옴) → 대신 '초기화 위험 낮을 때 넣기'와 남은 칸 비교로 다룸. 저레벨을 넣으면 "목표만 넘기면 됨" 계산이
  // 남는 칸을 싼 저레벨로 때우라고 하는데, 칸은 한 번 쓰면 끝이라 실제론 안 하는 선택
  const pool = [...new Set(traces.map(s => s.baseP))].map(r => ofRate(r!)!)
  const candidates = pool.map(cand)
  const chance = (s: Scroll, i: number) => {
    try { return successChance(data, s, i + 1, plan.guildLevel, plan.membership) } catch { return null }
  }
  // 수치가 갈리는 주문서(알쏭달쏭·확신)의 스탯별 실제 결과 단계. 없으면 기댓값
  const amounts = (s: Scroll, e?: Picked) => Object.entries(s.effects).filter(([k]) => KEY[k]).map(([k, l]) => {
    const i = e?.tiers?.[k] ?? e?.tier
    return [k, (i != null && l[i] ? l[i].raw : l.reduce((t, v) => t + v.raw * v.p, 0)) / (k === 'AttackPower2' ? 10 : 1)] as const
  })
  const entryUnits = (s: Scroll, e?: Picked) => e?.tiers || e?.tier != null
    ? amounts(s, e).reduce((t, [k, v]) => t + gain(k, v), 0) / unit
    : cand(s).outcomes.reduce((u, x) => u + x.units * x.p, 0)
  const base = { data, candidates, resetCost, guildLevel: plan.guildLevel, membership: plan.membership }
  const sig = JSON.stringify([candidates.map(c => [c.scroll.id, c.cost, c.outcomes]), resetCost, plan.guildLevel, plan.membership])
  return { level, boss, hasStats, traces, specials, owned, value, ref, unit, cand, candidates, ofRate, chance, amounts, entryUnits, base, sig }
}
type Model = ReturnType<typeof buildModel>
type Picked = Pick<ScrollEntry, 'tier' | 'tiers'>

const dmg = (m: Model, units: number) => `+${(units * m.unit).toFixed(2)}%`
const statLine = (m: Model, list: { s: Scroll; e?: Picked }[]) => {
  const sum: Record<string, number> = {}
  for (const { s, e } of list) for (const [k, v] of m.amounts(s, e)) sum[k] = (sum[k] ?? 0) + v
  return Object.entries(sum).map(([k, v]) => `${LABEL[k]} +${k === 'AttackPower2' ? +v.toFixed(2) + '%' : Math.round(v).toLocaleString()}`).join(' · ')
}

/** 정책을 따를 때 목표까지 평균 흔적 (초기화 포함) */
const traceCost = (m: Model, sol: Solution) =>
  sol.expect(k => (m.candidates[k].scroll.kind === 'trace' ? m.candidates[k].scroll.costs.MAGIC_SCROLL ?? 0 : 0), m.base.resetCost)

export default function Scrolls({ store, update }: Props) {
  const [data, setData] = useState<ScrollData | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { fetch('maple/scrolls.json').then(r => r.json()).then(setData).catch(() => setFailed(true)) }, [])
  if (failed) return <Card title="주문서"><div className="notice">주문서 데이터(maple/scrolls.json)가 없어요. NAS 배포본에서 열어 주세요.</div></Card>
  if (!data) return <Card title="주문서"><p className="hint">불러오는 중…</p></Card>
  return <Loaded data={data} store={store} update={update} />
}

type View = 'run' | 'plan' | 'manual'

function Loaded({ data, store, update }: Props & { data: ScrollData }) {
  const [view, setView] = useState<View>('run')
  const plan = store.scroll ?? defaults(data, store.profile.level)
  const opt = { ...DEF_OPT, ...store.scrollOpt }
  const setPlan = (fn: (p: ScrollSettings) => void) => update(d => { d.scroll ??= structuredClone(plan); fn(d.scroll) })
  const setOpt = (fn: (o: ScrollOpt) => void, label?: string) => update(d => { d.scrollOpt = { ...DEF_OPT, ...d.scrollOpt }; fn(d.scrollOpt) }, label)
  const m = buildModel(data, store, opt, plan)
  // 목표 = 피해 증가 % 직접 입력 (예전 저장값 goal은 '기준 주문서 N번분'). 계산 해상도 상한 400단위
  const goalPct = opt.goalPct ?? opt.goal * U * m.unit
  const T = Math.max(1, Math.min(400, Math.round(goalPct / m.unit)))
  const best = useMemo(() => solveScrolls({ ...m.base, target: T }), [m.sig, T])

  if (!m.ref) return <Card title="주문서"><p className="hint">레벨 {m.level}에서 쓸 수 있는 흔적 주문서가 없어요.</p></Card>
  const props = { data, m, opt, plan, setOpt, setPlan, best, T }

  return (
    <>
      <Card title="주문서 강화" sub={`레벨 ${m.level} · ${m.boss.stage} 보스 기준 피해 증가로 비교 (공격력·증폭·주스탯, HP 제외)`}>
        <div className="stack">
          {!m.hasStats && <div className="notice">캐릭터 탭 첫 번째 스탯 프리셋이 비어 있어 대략 가중치(공격력 1000 ≈ 증폭 1%)로 계산했어요.</div>}
          <div className="grid">
            <Field label="목표 피해 증가 %">
              <TextInput type="text" inputMode="decimal" defaultValue={+goalPct.toFixed(2)}
                onChange={e => { const v = parseFloat(e.target.value); if (v > 0) setOpt(o => { o.goalPct = v }) }} />
            </Field>
            <Field label="길드 스킬">
              <Select value={plan.guildLevel} onChange={e => setPlan(p => { p.guildLevel = +e.target.value })}>
                {data.rules.guildBonus.map((b, i) => <option key={i} value={i}>{i ? `${i}레벨 (+${b * 100}%p)` : '없음'}</option>)}
              </Select>
            </Field>
          </div>
          <small className="hint">목표 = {short(m.ref)} {(goalPct / m.value(m.ref)).toFixed(1)}번 성공분</small>
          <Check checked={plan.membership} onChange={v => setPlan(p => { p.membership = v })}>멤버십 (+2%p)</Check>
          {/* 보관함은 맨 위에 (전략 탭 맨 아래에 있어서 보려면 탭을 옮겨 스크롤해야 했음) */}
          <OwnedSpecials m={m} opt={opt} setOpt={setOpt} />
          <div className="seg" role="tablist">
            {([['run', '진행 중'], ['plan', '전략'], ['manual', '직접 비교']] as const).map(([id, label]) =>
              <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}>{label}</button>)}
          </div>
        </div>
      </Card>
      {view === 'run' && <RunView {...props} />}
      {view === 'plan' && <PlanView {...props} />}
      {view === 'manual' && <ManualView {...props} />}
    </>
  )
}

interface ViewProps {
  data: ScrollData; m: Model; opt: ScrollOpt; plan: ScrollSettings; T: number; best: Solution | null
  setOpt: (fn: (o: ScrollOpt) => void, label?: string) => void; setPlan: (fn: (p: ScrollSettings) => void) => void
}

/* ── 진행 중: 내 장비 10칸 판 ─────────────────────────────── */
function RunView({ data, m, opt, T, best, setOpt }: ViewProps) {
  const [pick, setPick] = useState<number | null>(null)
  const [tiers, setTiers] = useState<Record<string, number>>({})
  const [picking, setPicking] = useState(false)
  const byId = Object.fromEntries(data.scrolls.map(s => [s.id, s]))
  const boards = boardsOf(opt)
  const part = opt.part ?? 'Cap'
  const board = (boards[part] ?? []).filter(b => byId[b.id])
  const setBoard = (fn: (o: ScrollOpt, b: ScrollEntry[]) => ScrollEntry[]) =>
    setOpt(o => { o.boards = { ...boardsOf(o) }; o.boards[part] = fn(o, board) })
  const slot = board.length
  const n = data.rules.slotBonus.length
  const done = board.filter(b => b.ok).map(b => ({ s: byId[b.id], e: b }))
  const units = done.reduce((t, d) => t + m.entryUnits(d.s, d.e), 0)
  const rec = best && slot < n && units < T ? best.actionAt(slot, Math.round(units)) : null
  const recScroll = rec != null && rec !== RESET ? m.candidates[rec].scroll : null
  const choices = [...m.traces].reverse().concat(m.specials).filter(s => m.chance(s, slot) != null)
  const slotOnlyOwned = m.owned.find(x => x.onlySlots.length > 0 && m.chance(x, slot) != null)
  const pickId = pick != null && choices.some(s => s.id === pick) ? pick : slotOnlyOwned?.id ?? recScroll?.id ?? choices[0]?.id
  // 보유 특수 주문서를 판에 쓰면 수량 차감, '한 칸 취소'면 되돌림 (초기화로 버린 건 이미 쓴 것이라 그대로)
  // 수치가 여러 개인 스탯 (딜에 들어가는 것만)
  const multi = pickId != null ? Object.entries(byId[pickId].effects).filter(([k, l]) => KEY[k] && l.length > 1) : []
  const push = (ok: boolean) => {
    setBoard((o, b) => {
      const spent = OWNED_KINDS.has(byId[pickId!].kind) && (o.owned[pickId!] ?? 0) > 0
      if (spent) o.owned[pickId!]--
      const e: ScrollEntry = { id: pickId!, ok }
      if (spent) e.spent = true
      if (ok && multi.length) e.tiers = Object.fromEntries(multi.map(([k]) => [k, tiers[k] ?? 0]))
      return [...b, e]
    })
    setPick(null); setTiers({})
  }
  const undo = () => setBoard((o, b) => {
    const last = b[b.length - 1]
    if (last?.spent) o.owned[last.id] = (o.owned[last.id] ?? 0) + 1
    return b.slice(0, -1)
  })

  const choose = (k: string) => {
    setOpt(o => { o.boards = boardsOf(o); o.part = k }); setPick(null); setTiers({})
    document.getElementById('scroll-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  return (
    <>
      <div id="scroll-board" />
      <Card title="내 장비" sub="부위마다 칸별로 쓴 주문서와 성공·실패를 넣어요"
        actions={<Select value={part} style={{ width: 'auto' }} aria-label="장비 부위" onChange={e => { setOpt(o => { o.boards = boardsOf(o); o.part = e.target.value }); setPick(null); setTiers({}) }}>
          {PARTS.map(([k, name]) => <option key={k} value={k}>{name}{boards[k]?.length ? ` (${boards[k].length}/${n})` : ''}</option>)}
        </Select>}>
        <div className="stack">
          <div className="board">
            {Array.from({ length: n }, (_, i) => {
              const b = board[i]
              const s = b && byId[b.id]
              return (
                <div key={i} className="cell" data-state={b ? (b.ok ? 'ok' : 'fail') : i === slot ? 'next' : undefined}>
                  <span className="cell-no">{i + 1}{BONUS_SLOTS.includes(i) && <small> +{data.rules.slotBonus[i] * 100}</small>}</span>
                  {s ? <Thumb src={s.icon} pixel size={30} /> : <span className="cell-empty" />}
                  {b && <span className="cell-mark">{b.ok ? '성공' : '실패'}</span>}
                </div>
              )
            })}
          </div>
          <div className="grid">
            <Stat hero label="지금 피해 증가" value={dmg(m, units)} />
            <Stat label="목표" value={dmg(m, T)} />
          </div>
          {done.length > 0 && <p className="hint">{statLine(m, done)}</p>}
          {/* 다음 행동 (목표에 못 미치면 초기화한다는 전제의 최소 흔적 판단): 판·입력 사이에 둬서 시선 이동 줄임 */}
          {best && <>
          <div className="compare">
              {units >= T ? <><b>목표 달성!</b> 이제 이 장비는 초기화할 일이 없어요.{slot < n && <> 남은 {n - slot}칸은 그대로 두거나, 아래 '남은 칸 마무리 비교'에서 흔적 대비 피해가 좋은 조합으로 채우세요. 특수 주문서·확신을 넣기에도 가장 좋은 때예요.</>}</>
                : slot >= n ? <b>10칸 끝, 목표 미달 → 초기화하거나 이대로 쓰기</b>
                : rec === RESET ? <><b>초기화가 이득</b> · 이어가는 것보다 처음부터(평균 흔적 {ko(best.cost)})가 싸요</>
                : recScroll && <><b>{slot + 1}칸: {(slotOnlyOwned ?? recScroll).name}</b> (성공 {pct(m.chance(slotOnlyOwned ?? recScroll, slot)!)}) · 남은 평균 흔적 {ko(best.costAt(slot, Math.round(units)))}</>}
              {units < T && slot < n && <Fold title="왜 이 주문서? · 특수 주문서 넣어도 될까">
              {(() => {
                // 왜 이 주문서인지: 남은 칸을 각 확률로 전부 성공해도 닿는지
                const left = n - slot
                const reachBy = [0.7, 0.3, 0.15].map(r => m.ofRate(r)).filter((x): x is Scroll => !!x)
                  .map(x => `${short(x)} 전부 성공 시 ${dmg(m, units + left * m.cand(x).outcomes[0].units)}`)
                return <div className="hint">목표까지 {dmg(m, T - units)} 남음 · {reachBy.join(' · ')}</div>
              })()}
              {units < T && slot < n && (() => {
                const risk = best.riskAt(slot, Math.round(units))
                const usableNow = m.owned.filter(x => m.chance(x, slot) != null)
                // 이 칸 전용(알쏭달쏭 1칸, 확신 10칸)은 아낄 칸이 없으니 있으면 바로 쓰기
                const slotOnly = usableNow.filter(x => x.onlySlots.length > 0)
                // 지금 칸에 특수 주문서를 넣었을 때의 초기화 확률 (그 뒤는 흔적 주문서 최적)
                const withSpecial = usableNow.filter(x => !x.onlySlots.length).map(x => {
                  const p = m.chance(x, slot)!
                  const c = m.cand(x)
                  const r = (1 - p) * best.riskAt(slot + 1, Math.round(units)) +
                    c.outcomes.reduce((t, o) => t + p * o.p * best.riskAt(slot + 1, Math.round(units) + o.units), 0)
                  return `${short(x)} 넣으면 ${pct(r)}`
                })
                return <div className="hint">
                  {slotOnly.map(x => <div key={x.id}><b>{x.name}</b> 보유 중: {slot + 1}칸 전용이라 아낄 칸이 없어요. 흔적 주문서 대신 지금 쓰세요 (성공 {pct(m.chance(x, slot)!)}, 평균 +{m.value(x).toFixed(2)}%)</div>)}
                  {slot > 0 && <>이 장비가 목표 전에 초기화될 확률 {pct(risk)} → {risk < SAFE_RISK
                    ? '특수 주문서(레이드·이벤트·확신)를 넣어도 안전해요'
                    : '특수 주문서는 아껴 두세요 (초기화하면 같이 날아가요)'}
                  {withSpecial.length > 0 && <><br />{withSpecial.join(' · ')}</>}</>}
                </div>
              })()}
              </Fold>}
            </div>
          </>}
          {slot < n && (
            <div className="stack" style={{ gap: 'var(--sp-2)' }}>
              {pickId != null && <button className="scroll-pick" aria-label={`${slot + 1}칸 주문서`} onClick={() => setPicking(true)}>
                <Thumb src={byId[pickId].icon} pixel size={36} />
                <span className="grow">{slot + 1}칸: <b>{byId[pickId].name}</b><small className="hint">성공 {pct(m.chance(byId[pickId], slot)!)}{pickId === recScroll?.id ? ' · 추천' : ''}</small></span>
                <span className="hint">바꾸기 ▾</span>
              </button>}
              <Sheet open={picking} onClose={() => setPicking(false)} title={`${slot + 1}칸에 쓸 주문서`}>
                <div className="stack">
                  <div className="tiles">
                    {choices.map(s => (
                      <button key={s.id} className="tile" aria-pressed={s.id === pickId} onClick={() => { setPick(s.id); setTiers({}); setPicking(false) }}>
                        <Thumb src={s.icon} pixel size={40} />
                        <span className="tile-name">{short(s)}</span>
                        <small className="hint">{pct(m.chance(s, slot)!)}</small>
                        {s.id === recScroll?.id ? <span className="tile-tag">추천</span>
                          : (opt.owned[s.id] ?? 0) > 0 && <span className="tile-tag">{opt.owned[s.id]}개</span>}
                      </button>
                    ))}
                  </div>
                </div>
              </Sheet>
              {multi.length > 0 && (
                <Field label="성공했다면 붙은 수치 (스탯마다 따로)">
                  <div className="grid">
                    {multi.map(([k, l]) => (
                      <Select key={k} aria-label={LABEL[k]} value={tiers[k] ?? 0} onChange={e => setTiers({ ...tiers, [k]: +e.target.value })}>
                        {l.map((o, j) => <option key={j} value={j}>{LABEL[k]} +{k === 'AttackPower2' ? `${o.raw / 10}%` : o.raw.toLocaleString()} ({pct(o.p)})</option>)}
                      </Select>
                    ))}
                  </div>
                </Field>
              )}
              <div className="grid">
                <Button variant="primary" onClick={() => push(true)}>성공</Button>
                <Button onClick={() => push(false)}>실패</Button>
              </div>
            </div>
          )}
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <Button size="sm" variant="ghost" disabled={!slot} onClick={undo}>한 칸 취소</Button>
            <Button size="sm" variant="danger" disabled={!slot} onClick={() => { if (confirm(`이 부위 ${slot}칸 기록을 모두 지울까요?`)) setOpt(o => { o.boards = { ...boardsOf(o), [part]: [] } }, '이 부위 주문서 기록을 지웠어요') }}>초기화 (처음부터)</Button>
          </div>
        </div>
      </Card>


      <PartRanking data={data} m={m} opt={opt} T={T} best={best} part={part} onPick={choose} />
      {slot < n && <FinishCompare data={data} m={m} opt={opt} slot={slot} units={units} T={T} />}
    </>
  )
}

/** 남은 칸을 초기화 없이 단순 조합(기본 확률 + 5·10칸 확률 + 확신 + 보유 특수)으로 채울 때 평균 결과 */
function finishRows(data: ScrollData, m: Model, opt: ScrollOpt, slot: number, units: number, T: number, specials: boolean) {
  const n = data.rules.slotBonus.length
  const rates = [0.7, 0.3, 0.15].map(r => m.ofRate(r)).filter((s): s is Scroll => !!s)
  const bonusLeft = BONUS_SLOTS.some(i => i >= slot)
  const owned = specials ? m.owned : []
  const sure = owned.find(s => s.onlySlots.length === 1 && s.onlySlots[0] === n && s.baseP === 1)
  const extras = owned.filter(s => s !== sure && !(s.onlySlots.length && !s.onlySlots.includes(slot + 1))).sort((a, b) => m.value(b) - m.value(a))
  const rows: { label: string; mean: number; reach: number; trace: number }[] = []
  for (const base of rates) for (const bonus of bonusLeft ? rates : [base]) for (const useSure of sure ? [false, true] : [false])
    for (const useExtra of extras.length ? [false, true] : [false]) {
      const plan: (Candidate | null)[] = Array.from({ length: n }, (_, i) => (i < slot ? null : m.cand(BONUS_SLOTS.includes(i) ? bonus : base)))
      if (useSure) plan[n - 1] = m.cand(sure!)
      const used: Scroll[] = []
      if (useExtra) {
        // 보유 특수 주문서를 가치 높은 순으로, 보너스 없는 칸부터 채움
        const order = Array.from({ length: n }, (_, i) => i).filter(i => i >= slot && !(useSure && i === n - 1))
          .sort((a, b) => +BONUS_SLOTS.includes(a) - +BONUS_SLOTS.includes(b))
        const left = Object.fromEntries(extras.map(s => [s.id, opt.owned[s.id] ?? 0]))
        for (const i of order) {
          const s = extras.find(x => left[x.id] > 0 && m.chance(x, i) != null)
          if (!s) continue
          left[s.id]--; plan[i] = m.cand(s); used.push(s)
        }
      }
      const r = finishFixed(data, plan, slot, units, m.base.guildLevel, m.base.membership)
      const label = [short(base), bonusLeft && bonus !== base ? `5·10칸 ${short(bonus)}` : '', useSure ? '10칸 확신' : '',
        used.length ? `특수 ${used.length}장` : ''].filter(Boolean).join(' + ')
      rows.push({ label, mean: r.mean, reach: r.atLeast(T), trace: r.costs.MAGIC_SCROLL ?? 0 })
    }
  return rows
}

/** 남은 칸 마무리 비교 (평균 피해 높은 순, 더 싸고 좋은 조합이 있으면 흐리게) */
function FinishCompare({ data, m, opt, slot, units, T }: { data: ScrollData; m: Model; opt: ScrollOpt; slot: number; units: number; T: number }) {
  const n = data.rules.slotBonus.length
  const rows = finishRows(data, m, opt, slot, units, T, true)
  // 더 싸면서 평균 피해도 같거나 높은 조합이 있으면 흐리게
  const dominated = (r: (typeof rows)[number]) => rows.some(o => o !== r && o.trace <= r.trace && o.mean >= r.mean + 1e-9)
  rows.sort((a, b) => b.mean - a.mean || a.trace - b.trace)

  return (
    <Card title="남은 칸 마무리 비교" sub={`${slot + 1}~${n}칸을 초기화 없이 채울 때 (평균 피해 높은 순). 흐린 줄은 더 싸고 좋은 조합이 있음`}>
      <div className="bars">
        {rows.slice(0, 12).map((r, i) => (
          <div key={i} className="bar" style={dominated(r) ? { opacity: 0.45 } : undefined}>
            <span>{r.label}<br /><small className="hint">흔적 {ko(r.trace)}{units < T ? ` · 목표 달성 ${pct(r.reach)}` : ''}</small></span>
            <b>평균 {dmg(m, r.mean)}</b>
          </div>
        ))}
      </div>
    </Card>
  )
}

/** 전 부위 작 현황 한눈에 + 다음 할 일을 흔적 1만당 피해 증가로 줄 세움 */
function PartRanking({ data, m, opt, T, best, part, onPick }: {
  data: ScrollData; m: Model; opt: ScrollOpt; T: number; best: Solution | null; part: string; onPick: (k: string) => void
}) {
  const n = data.rules.slotBonus.length
  const byId = Object.fromEntries(data.scrolls.map(s => [s.id, s]))
  const boards = boardsOf(opt)
  const fresh = best ? traceCost(m, best) + m.base.resetCost : null
  const fin = new Map<string, ReturnType<typeof finishRows>>() // 시작 전 부위들은 같은 계산
  const rows = PARTS.map(([k, name]) => {
    const b = (boards[k] ?? []).filter(e => byId[e.id])
    const slot = b.length
    const units = b.filter(e => e.ok).reduce((t, e) => t + m.entryUnits(byId[e.id], e), 0)
    const opts: { label: string; gain: number; cost: number }[] = []
    const key = `${slot}:${units}`
    if (slot < n && !fin.has(key)) fin.set(key, finishRows(data, m, opt, slot, units, T, false))
    if (slot < n) for (const r of fin.get(key)!) opts.push({ label: `남은 칸 ${r.label}로 채우기`, gain: r.mean - units, cost: r.trace })
    if (best && units < T && slot < n) opts.push({ label: slot ? '목표까지 진행 (안 되면 초기화)' : '목표까지 시작', gain: T - units, cost: best.costAt(slot, Math.round(units)) })
    if (fresh && units < T && slot) opts.push({ label: '초기화하고 목표까지 다시', gain: T - units, cost: fresh })
    const top = opts.filter(o => o.gain > 0 && o.cost > 0).sort((x, y) => y.gain / y.cost - x.gain / x.cost)[0]
    return { k, name, b, slot, units, top, eff: top ? top.gain / top.cost : -1 }
  }).sort((x, y) => y.eff - x.eff)
  const total = rows.reduce((t, r) => t + r.units, 0)
  const idle = rows.filter(r => !r.slot)
  const reached = rows.filter(r => r.units >= T).length

  return (
    <Card title="내 장비 작 현황" sub={`목표 ${dmg(m, T)} · 달성 ${reached}/${rows.length}부위 · 전체 ${dmg(m, total)}. 위일수록 흔적 대비 먼저 할 장비, 누르면 그 장비 판으로`}>
      <div className="scroll-parts">
        {rows.filter(r => r.slot).map((r, i) => (
          <button key={r.k} className="scroll-part" aria-pressed={r.k === part} data-done={r.units >= T || undefined} onClick={() => onPick(r.k)}>
            <span className="scroll-part-name">{r.top && i < 3 && <i>{i + 1}</i>}{r.name}</span>
            <span className="strip">{Array.from({ length: n }, (_, j) => <i key={j} data-s={r.b[j] ? (r.b[j].ok ? 'ok' : 'fail') : undefined} />)}</span>
            <b>{r.units >= T ? '달성' : dmg(m, r.units)}</b>
            <small className="hint">{r.top ? `${r.top.label} · 흔적 ${ko(r.top.cost)} → +${(r.top.gain * m.unit).toFixed(2)}% (1만당 +${(r.eff * m.unit * 1e4).toFixed(2)}%)` : '더 할 것 없음'}</small>
          </button>
        ))}
        {idle.length > 0 && (
          <div className="scroll-idle">
            <small className="hint">시작 전 {idle.length}부위{idle[0].top ? ` · ${idle[0].top.label}: 흔적 ${ko(idle[0].top.cost)} → +${(idle[0].top.gain * m.unit).toFixed(2)}% (1만당 +${(idle[0].eff * m.unit * 1e4).toFixed(2)}%)` : ''}</small>
            <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
              {idle.map(r => <Button key={r.k} size="sm" variant={r.k === part ? 'primary' : undefined} onClick={() => onPick(r.k)}>{r.name}</Button>)}
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}

/* ── 전략: 처음부터 최적 순서 ─────────────────────────────── */
function PlanView({ data, m, T, best }: ViewProps) {
  const n = data.rules.slotBonus.length
  const c15 = m.candidates.findIndex(c => c.scroll === m.ofRate(0.15))
  const { common, table } = useMemo(() => {
    const u15 = c15 >= 0 ? m.candidates[c15].outcomes[0].units : 0
    const common = c15 < 0 ? null : solveScrolls({
      ...m.base, target: T,
      force: (i, a) => (i === 1 && a === 0) || (i === 5 && a < 3 * u15) ? 'reset' : i < 5 ? [c15] : undefined,
    })
    const table = Array.from({ length: 10 }, (_, j) => ((j + 1) * U === T ? best : solveScrolls({ ...m.base, target: (j + 1) * U })))
    return { common, table }
  }, [m.sig, T, best])

  const trace = (s: Solution) => traceCost(m, s)
  const name = (k: number) => (k === RESET ? '초기화' : short(m.candidates[k].scroll))

  // 한 번의 도전 안에서 각 칸에 도달하는 상태 분포
  const reach: Map<number, number>[] = Array.from({ length: n + 1 }, () => new Map())
  if (best) {
    reach[0].set(0, 1)
    for (let i = 0; i < n; i++) for (const [a, q] of reach[i]) {
      if (a >= T) continue
      const k = best.actionAt(i, a)
      if (k === RESET) continue
      const c = m.candidates[k]
      const p = m.chance(c.scroll, i)!
      const add = (u: number, w: number) => reach[i + 1].set(Math.min(T, u), (reach[i + 1].get(Math.min(T, u)) ?? 0) + w)
      add(a, q * (1 - p))
      for (const o of c.outcomes) add(a + o.units, q * p * o.p)
    }
  }

  return (
    <>
      <Card title="처음부터 최적 전략" sub={`목표 ${dmg(m, T)}까지 평균 흔적이 가장 적은 방법`}>
        {!best ? <div className="notice">이 목표는 현재 주문서로 사실상 불가능해요.</div> : (
          <div className="stack">
            <div className="grid g3">
              <Stat hero label="평균 흔적" value={ko(trace(best))} />
              <Stat label="평균 초기화" value={`${best.expect(() => 0, 1).toFixed(1)}회`} />
              <Stat label="평균 메소" value={ko(best.expect(k => m.candidates[k].scroll.costs.Gold ?? 0, 0))} />
            </div>
            {common && <p className="hint">흔한 방식(1칸 15% 성공까지 초기화 → 5칸까지 15%, 15% 3작 미만이면 초기화 → 이후 최적): 흔적 {ko(trace(common))} <b>({((trace(common) / trace(best) - 1) * 100).toFixed(0)}% 더)</b></p>}
            <div className="notice">
              <b>읽는 법</b> · 칸마다 <b>그 칸을 쓰기 직전까지 쌓인 피해 증가</b>를 보고, 오른쪽 주문서를 써요.
              '초기화'가 나오면 그 장비는 버리고 1칸부터 다시.
            </div>
            <div className="plan">
              {reach.slice(0, n).map((states, i) => {
                // 이 칸에 실제로 올 수 있는 상태만, 피해 증가 오름차순으로 같은 행동끼리 묶음
                const total = [...states].reduce((t, [a, q]) => t + (a < T ? q : 0), 0)
                const live = [...states].filter(([a, q]) => a < T && q / total > 0.002).map(([a]) => a).sort((x, y) => x - y)
                if (total < 1e-4 || !live.length) return null
                const groups: { lo: number; hi: number; k: number }[] = []
                for (const a of live) {
                  const k = best.actionAt(i, a)
                  const g = groups[groups.length - 1]
                  if (g && g.k === k) g.hi = a; else groups.push({ lo: a, hi: a, k })
                }
                return (
                  <div key={i} className="plan-row">
                    <b className="plan-slot">{i + 1}칸{BONUS_SLOTS.includes(i) && <small> +{data.rules.slotBonus[i] * 100}%p</small>}</b>
                    <div className="plan-lines">
                      {groups.map((g, j) => (
                        <div key={j} className="plan-line" data-reset={g.k === RESET || undefined}>
                          <span>{g.lo === 0 && g.hi === 0 ? '아직 0' : g.lo === g.hi ? dmg(m, g.lo) : `${dmg(m, g.lo)} ~ ${dmg(m, g.hi)}`}</span>
                          <b>{name(g.k)}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="hint">목표 {dmg(m, T)}에 닿으면 그 장비는 끝(멈춤). 115(15%) 성공 1번 = {dmg(m, U)}, 115(70%) 1번 = {dmg(m, m.cand(m.ofRate(0.7) ?? m.ref!).outcomes[0].units)}.</p>
          </div>
        )}
      </Card>

      {best && (
        <Card title="특수 주문서 넣어도 되는 시점" sub={`레이드·이벤트·확신 주문서는 초기화하면 날아가니, 이 장비를 초기화할 확률이 ${pct(SAFE_RISK)} 미만일 때 넣기`}>
          <div className="stack">
            <div className="bars">
              {Array.from({ length: n - 1 }, (_, j) => j + 1).map(i => {
                let a = 0
                while (a < T && best.riskAt(i, a) >= SAFE_RISK) a++
                return <div key={i} className="bar"><span>{i}칸까지 쓴 뒤</span>
                  <b>{a >= T ? '목표 달성 후' : `${dmg(m, a)} 이상`}</b></div>
              })}
            </div>
            <p className="hint">칸 전용은 예외: 알쏭달쏭은 1칸에 15% 대신, 확신은 계속 쓸 장비의 10칸에.</p>
          </div>
        </Card>
      )}

      <Card title="목표별 평균 흔적" sub="추가 비용이 확 뛰는 지점 바로 앞이 효율 좋은 목표">
        <div className="bars">
          {table.map((s, j) => {
            const cur = s ? trace(s) : null
            const prevS = j ? table[j - 1] : null
            const prev = j === 0 ? 0 : prevS ? trace(prevS) : null
            return <div key={j} className="bar"><span>{dmg(m, (j + 1) * U)}</span>
              <b>{cur == null ? '불가' : `${ko(cur)}${prev != null ? ` (+${ko(cur - prev)})` : ''}`}</b></div>
          })}
        </div>
      </Card>

      <Card title="주문서 정보">
        <div className="stack">
          <Fold title="주문서별 성공 1회 가치 (내 스탯 기준)">
            <div className="bars">
              {[...m.traces].reverse().concat(m.specials).map(s => {
                const cost = s.costs.MAGIC_SCROLL
                return <div key={s.id} className="bar"><span>{s.name}<br /><small className="hint">{statLine(m, [{ s }])}</small></span>
                  <b>+{m.value(s).toFixed(2)}%{s.kind === 'trace' && cost ? <><br /><small className="hint">흔적 1000당 +{(m.value(s) * (s.baseP ?? 0) / cost * 1000).toFixed(3)}%</small></> : null}</b></div>
              })}
            </div>
          </Fold>
        </div>
      </Card>
    </>
  )
}

/** 보유 특수 주문서: 가진 것만 아이콘으로, 누르면 개수 고치기, '추가'로 종류(드롭·레이드·이벤트·특수) → 주문서 → 개수 */
const KIND_NAME: [string, string][] = [['drop', '드롭'], ['raid', '레이드'], ['event', '이벤트'], ['slot', '특수']]
function OwnedSpecials({ m, opt, setOpt }: { m: Model; opt: ScrollOpt; setOpt: (fn: (o: ScrollOpt) => void) => void }) {
  const [edit, setEdit] = useState(0)
  const [add, setAdd] = useState<{ id: number; n: number } | null>(null)
  const owned = m.specials.filter(s => (opt.owned[s.id] ?? 0) > 0)
  const setN = (id: number, n: number) => setOpt(o => { if (n > 0) o.owned[id] = n; else delete o.owned[id] })
  const tile = (s: Scroll, on: boolean, click: () => void, tag?: string) => (
    <button key={s.id} className="tile" aria-pressed={on} onClick={click}>
      <Thumb src={s.icon} grade={POT_NAME[s.grade]} pixel size={36} />
      <span className="tile-name">{s.name}</span>
      {tag && <span className="tile-tag">{tag}</span>}
    </button>
  )
  const editS = owned.find(s => s.id === edit), addS = m.specials.find(s => s.id === add?.id)
  // 맨 위 카드에 있어서 늘 펼쳐 두면 길어짐 → 접어 두고 제목에 장수만
  return (
    <Fold title={`주문서 보관함 · 특수 주문서 ${owned.reduce((t, s) => t + opt.owned[s.id], 0)}장`}>
    <div className="stack">
      <small className="hint">'진행 중'의 남은 칸 비교에 들어가요.</small>
      <div className="tiles">
        {owned.map(s => tile(s, edit === s.id, () => { setEdit(edit === s.id ? 0 : s.id); setAdd(null) }, `×${opt.owned[s.id]}`))}
        <button className="tile" aria-pressed={!!add} onClick={() => { setAdd(add ? null : { id: 0, n: 1 }); setEdit(0) }}>
          <span className="thumb" style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', fontSize: '1.3rem' }}>＋</span>
          <span className="tile-name">주문서 추가</span>
        </button>
      </div>
      {editS && <div className="row">
        <small><b>{editS.name}</b> 개수</small>
        <NumberInput min={0} style={{ width: 72 }} value={opt.owned[editS.id] ?? 0} aria-label="개수" onValue={v => setN(editS.id, Math.max(0, Math.round(v || 0)))} />
        <Button size="sm" variant="ghost" onClick={() => { setN(editS.id, 0); setEdit(0) }}>삭제</Button>
      </div>}
      {/* 추가는 창으로 (펼쳐 넣으면 보관함 아래가 길게 밀림). 고르면 위에 개수·추가 줄 */}
      <Sheet open={!!add} onClose={() => setAdd(null)} title="주문서 추가">
        {add && <div className="stack">
          {addS ? <div className="row">
            <Thumb src={addS.icon} grade={POT_NAME[addS.grade]} pixel size={36} />
            <b className="grow">{addS.name}</b>
            <NumberInput min={1} style={{ width: 64 }} value={add.n} aria-label="개수" onValue={v => setAdd({ ...add, n: Math.max(1, Math.round(v || 0)) })} />
            <Button size="sm" variant="primary" onClick={() => { setN(addS.id, (opt.owned[addS.id] ?? 0) + add.n); setAdd(null) }}>추가</Button>
          </div> : <small className="hint">넣을 주문서를 고르세요.</small>}
          {KIND_NAME.map(([k, name]) => {
            const list = m.specials.filter(s => s.kind === k)
            return list.length > 0 && <div key={k} className="stack" style={{ gap: 4 }}>
              <small><b>{name}</b></small>
              <div className="tiles">{list.map(s => tile(s, add.id === s.id, () => setAdd({ ...add, id: s.id })))}</div>
            </div>
          })}
        </div>}
      </Sheet>
    </div>
    </Fold>
  )
}

/* ── 직접 비교: 칸마다 정한 조합 ─────────────────────────── */
function ManualView({ data, m, plan, T, best, setPlan }: ViewProps) {
  const byId = Object.fromEntries(data.scrolls.map(s => [s.id, s]))
  const ids = plan.ids.map(id => (byId[id] ? id : m.traces[0].id))
  const sig = JSON.stringify([m.sig, ids, T])
  const result = useMemo(() => {
    if (ids.some((id, i) => m.chance(byId[id], i) == null)) return null
    const uniq = [...new Set(ids)].map(id => m.cand(byId[id]))
    const run = finishFixed(data, ids.map(id => m.cand(byId[id])), 0, 0, m.base.guildLevel, m.base.membership)
    const sol = solveScrolls({ ...m.base, candidates: uniq, target: T, force: i => [uniq.findIndex(c => c.scroll.id === ids[i])] })
    return { run, sol, uniq }
  }, [sig])
  const traceOf = (s: Solution, cands: Candidate[]) =>
    s.expect(k => (cands[k].scroll.kind === 'trace' ? cands[k].scroll.costs.MAGIC_SCROLL ?? 0 : 0), m.base.resetCost)
  const choices = (i: number) => [...m.traces].reverse().concat(m.specials).filter(s => m.chance(s, i) != null)

  return (
    <>
      <Card title="칸별 주문서" sub="정한 조합대로 쓰고, 목표에 못 미칠 것 같으면 초기화할 때">
        <div className="stack">
          <Select value="" onChange={e => { const id = +e.target.value; setPlan(p => { p.ids = ids.map((old, i) => (m.chance(byId[id], i) != null ? id : old)) }) }}>
            <option value="">전체 칸 한 번에…</option>
            {choices(1).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          {ids.map((id, i) => (
            <div key={i} className="row" style={{ flexWrap: 'nowrap' }}>
              <b style={{ width: 28, flexShrink: 0 }}>{i + 1}</b>
              <Thumb src={byId[id].icon} pixel size={32} />
              <Select className="grow" value={id} onChange={e => setPlan(p => { p.ids = ids.map((x, j) => (j === i ? +e.target.value : x)) })}>
                {choices(i).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <b style={{ width: 44, textAlign: 'right', flexShrink: 0 }}>{pct(m.chance(byId[id], i) ?? 0)}</b>
            </div>
          ))}
        </div>
      </Card>
      <Card title="결과">
        {!result ? <div className="notice">칸에 못 쓰는 주문서가 있어요.</div> : (
          <div className="stack">
            <div className="grid g3">
              <Stat hero label="목표까지 평균 흔적" value={result.sol ? ko(traceOf(result.sol, result.uniq)) : '불가'} />
              <Stat label="1회 목표 달성" value={pct(result.run.atLeast(T))} />
              <Stat label="1회 평균 피해" value={dmg(m, result.run.mean)} />
            </div>
            {result.sol && best && <p className="hint">최적 전략보다 흔적 {((traceOf(result.sol, result.uniq) / traceOf(best, m.candidates) - 1) * 100).toFixed(0)}% 더 (초기화 시점은 양쪽 다 최적으로 판단)</p>}
            <p className="hint">10칸 1회 흔적 {ko(result.run.costs.MAGIC_SCROLL ?? 0)} · 메소 {ko(result.run.costs.Gold ?? 0)} (특수 주문서는 흔적 0·무제한)</p>
          </div>
        )}
      </Card>
    </>
  )
}
