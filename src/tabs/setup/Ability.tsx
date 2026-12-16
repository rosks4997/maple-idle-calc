import { useMemo, useState } from 'react'
import heroAbility from '../../data/hero-ability.json'
import { analyzeAbility, thresholdPlans, type Outcome } from '../../engine/growth/ability'
import { AB_GRADES, abGradeOpts, abilityGrade } from '../../state/grades'
import PresetBar from '../../app/PresetBar'
import { ABILITY_LINES, activeId, findPreset, type AbilityLine, type AbilityPreset, type StoreData } from '../../state/store'
import { Card, Field, NumberInput, Select, gradeStyle, ko } from '../../app/ui'
import { bossWorth } from '../../calc/worth'
import HeroPower from './HeroPower'
import StatSync from './StatSync'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }

// 자료: hero-ability.json (Codex 정리, NEXON NOW 12,518행과 대조됨). key = 게임 스탯 코드
const H = heroAbility as unknown as {
  statMetadata: Record<string, { name: string; divisor: number; suffix: string }>
  gradeNames: Record<string, string>
  levels: { gradeP: Record<string, number>; honorByLockedCount: number[] }[]
  optionsByGrade: Record<string, { stat: string; valuesRaw: number[]; pGivenGrade: number }[]>
}
const label = (key: string) => H.statMetadata[key]?.name ?? key
const unitOf = (key: string) => H.statMetadata[key]?.suffix ?? ''
const GRADES = AB_GRADES
/** 등급에서 나오는 옵션별 수치 (오름차순) */
const gradeOpts = abGradeOpts
/** 예전 기록(등급 없음)은 수치로 등급 추정 */
const gradeOf = abilityGrade
/** 레벨별 한 줄 결과 분포: 등급 확률 × 등급 안 옵션 확률 × 수치 균등 */
const dist = (level: number): Outcome[] => Object.entries(H.levels[level - 1]?.gradeP ?? {}).flatMap(([g, pg]) =>
  (H.optionsByGrade[g] ?? []).flatMap(o => o.valuesRaw.map(raw =>
    ({ key: o.stat, value: raw / (H.statMetadata[o.stat]?.divisor ?? 1), p: pg * o.pGivenGrade / o.valuesRaw.length }))))
const pct = (p: number) => `${(p * 100).toFixed(p < 0.01 ? 2 : 1)}%`
// 비교할 기준: 새 줄 기준 상위 몇 %
const TOPS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.4]
const gainText = (v: number) => v > 0 ? `+${v.toFixed(v < 0.1 ? 3 : 2)}%` : '—'

export default function Ability({ store, update }: Props) {
  const [presetId, setPresetId] = useState(() => activeId(store, 'ability'))
  const [picked, setPicked] = useState<number | null>(null)
  const preset = findPreset<AbilityPreset>(store, 'ability', presetId)
  const { level, slots, honor } = { level: 1, slots: ABILITY_LINES, ...store.ability }
  const lines = preset.data.lines.slice(0, slots)

  // 모달 열고 닫기(로컬 상태)마다 보스 시뮬을 다시 돌려 폰에서 1~2초 걸리던 것 → 저장 데이터가 바뀔 때만
  const m = useMemo(() => {
    const { boss, hasStats, gainCode: worth } = bossWorth(store, undefined, undefined, undefined, undefined, { noMp: true })
    const outs = dist(level)
    return { boss, hasStats, worth, outs, a: analyzeAbility(outs, worth, lines) }
  }, [store, presetId]) // eslint-disable-line react-hooks/exhaustive-deps

  const setLine = (i: number, l: AbilityLine | null) =>
    update(d => { findPreset<AbilityPreset>(d, 'ability', preset.id).data.lines[i] = l })
  const setAbility = (patch: Partial<{ level: number; slots: number; honor: number }>) =>
    update(d => { d.ability = { level, slots, ...d.ability, ...patch } })
  const costs = H.levels[level - 1]?.honorByLockedCount ?? []
  const { a } = m
  // 빈 줄은 가치 0 (돌려야 함). 같은 기준이 겹치면 하나만
  const plans = thresholdPlans(a.outs, lines.map((_, i) => a.lines[i]?.worth ?? 0), costs, TOPS)
    .filter((p, i, all) => all.findIndex(x => x.t === p.t) === i)
  // 보유 훈장이 있으면 그 안에서 가장 많이 오르는 계획, 없으면 1만 훈장당 효율이 가장 좋은 계획
  const auto = honor
    ? [...plans].filter(p => p.cost <= honor).sort((x, y) => y.gain - x.gain)[0]
    : [...plans].filter(p => p.gain > 0).sort((x, y) => y.gain / Math.max(y.cost, 1) - x.gain / Math.max(x.cost, 1))[0]
  const plan = plans.find(p => p.top === picked) ?? auto

  // 이 레벨에서 나오는 옵션별 최고 수치와 가치 (딜 오르는 것만)
  const best = [...new Set(m.outs.map(o => o.key))].map(key => {
    const os = m.outs.filter(o => o.key === key)
    const top = Math.max(...os.map(o => o.value))
    return { key, top, worth: m.worth(key, top), pGood: plan ? os.filter(o => m.worth(o.key, o.value) >= plan.t).reduce((t, o) => t + o.p, 0) : 0 }
  }).filter(b => b.worth > 0).sort((x, y) => y.worth - x.worth)

  return (
    <>
      <StatSync store={store} update={update} presetId={activeId(store, 'stats')} onlyPending />
      <Card title="어빌리티" sub={`가치 = ${m.boss.stage} 보스전 딜 증가 (캐릭터 탭 활성 스탯 기준)`}>
        <div className="stack">
          <PresetBar kind="ability" store={store} selected={preset} onSelect={setPresetId} update={update} />
          <div className="grid">
            <Field label="변환 레벨">
              <Select value={level} onChange={e => setAbility({ level: +e.target.value })}>
                {H.levels.map((_, i) => <option key={i} value={i + 1}>Lv.{i + 1}</option>)}
              </Select>
            </Field>
            <Field label="열린 줄">
              <Select value={slots} onChange={e => setAbility({ slots: +e.target.value })}>
                {Array.from({ length: ABILITY_LINES }, (_, i) => <option key={i} value={i + 1}>{i + 1}줄 (용사의 힘 {i + 2}단계)</option>)}
              </Select>
            </Field>
          </div>
          {!m.hasStats && <div className="notice">캐릭터 탭에 스탯을 넣어야 가치를 계산해요.</div>}
          <div className="stack" style={{ gap: 'var(--sp-1)' }}>
            {lines.map((l, i) => {
              const info = a.lines[i]
              const locked = !!plan?.lock.includes(i)
              const g = l ? gradeOf(l) : ''
              const opts = g ? gradeOpts(g) : []
              const vs = opts.find(o => o.key === l?.key)?.values ?? []
              const name = H.gradeNames[g]
              return (
                <div key={i} className="ability-row" data-good={locked || undefined}>
                  <Select value={g} aria-label={`${i + 1}번 등급`} style={name ? gradeStyle(name) : undefined} onChange={e => {
                    const ng = e.target.value
                    if (!ng) return setLine(i, null)
                    const os = gradeOpts(ng)
                    const o = os.find(x => x.key === l?.key) ?? os[0]
                    setLine(i, { grade: ng, key: o.key, value: o.values.at(-1)! })
                  }}>
                    <option value="">{i + 1}번</option>
                    {GRADES.filter(x => (H.levels[level - 1]?.gradeP[x] ?? 0) > 0 || x === g).map(x => <option key={x} value={x}>{H.gradeNames[x]}</option>)}
                  </Select>
                  <Select value={l?.key ?? ''} disabled={!l} aria-label="옵션" onChange={e => {
                    const o = opts.find(x => x.key === e.target.value)
                    if (l && o) setLine(i, { grade: g, key: o.key, value: o.values.at(-1)! })
                  }}>
                    {!l && <option value="">—</option>}
                    {l && !opts.some(o => o.key === l.key) && <option value={l.key}>{label(l.key)}</option>}
                    {opts.map(o => <option key={o.key} value={o.key}>{label(o.key)}</option>)}
                  </Select>
                  <Select value={l?.value ?? ''} disabled={!l || vs.length < 2} aria-label="수치" onChange={e => l && setLine(i, { ...l, grade: g, value: +e.target.value })}>
                    {!l && <option value="">—</option>}
                    {l && !vs.includes(l.value) && <option value={l.value}>{l.value}{unitOf(l.key)}</option>}
                    {l && vs.map(v => <option key={v} value={v}>{v}{unitOf(l.key)}</option>)}
                  </Select>
                  {info && <span className="ability-worth">
                    <b>{gainText(info.worth)}</b>
                    <small>{plan ? (locked ? '잠금' : '돌리기') + ' · ' : ''}{info.pBetter > 0 ? `더 좋게 나올 확률 ${pct(info.pBetter)}` : '최고'}</small>
                  </span>}
                </div>
              )
            })}
          </div>
        </div>
      </Card>

      {m.hasStats && lines.length > 0 && (
        <Card title="잠금 · 변환 계획" sub="기준 이상 줄은 잠그고 나머지를 돌림, 전 줄이 기준 이상이면 끝">
          <div className="stack">
            <Field label="보유 명예의 훈장 (넣으면 그 안에서 가장 많이 오르는 계획)">
              <NumberInput value={honor ?? 0} min={0} onValue={v => setAbility({ honor: v || undefined })} />
            </Field>
            {plan ? <div className="notice">
              <b>{plan.lock.length ? `${plan.lock.map(i => `${i + 1}번`).join(', ')} 잠금` : '잠글 줄 없음'}</b>, 나머지 {lines.length - plan.lock.length}줄 변환.
              {' '}기준 {gainText(plan.t)} 이상(상위 {pct(plan.top)})이 나오면 잠그세요.
              {' '}끝까지 평균 {plan.tries.toFixed(0)}회 · 훈장 약 {ko(Math.round(plan.cost))} → 합계 {gainText(plan.gain)}.
            </div> : <p className="hint">보유 훈장 안에서 끝낼 수 있는 계획이 없어요. 기준을 직접 골라 보세요.</p>}
            <div className="plan-opts">
              {plans.map(p => (
                <button key={p.top} className="plan-opt" aria-pressed={p === plan} onClick={() => setPicked(p.top)}>
                  <span>상위 {pct(p.top)}<small>{gainText(p.t)} 이상</small></span>
                  <span>{p.lock.length}줄 잠금<small>{p.tries.toFixed(0)}회</small></span>
                  <span><b>{ko(Math.round(p.cost))}</b><small>훈장</small></span>
                  <span><b>{gainText(p.gain)}</b><small>{p.cost > 0 ? `1만당 ${gainText(p.gain / p.cost * 1e4)}` : ''}</small></span>
                </button>
              ))}
            </div>
            <p className="hint">새 줄 평균 가치 {gainText(a.mean)}. 기준↑ = 딜↑ 훈장 급증, 잠금↑ = 회당 비용↑</p>
          </div>
        </Card>
      )}

      {m.hasStats && (
        <Card title={`Lv.${level}에서 좋은 옵션`} sub="옵션별 최고 수치의 가치. 공격 속도는 초당 타수 근사">
          <div className="bars">
            {best.map(b => (
              <div key={b.key} className="bar"><span>{label(b.key)} {b.top}{unitOf(b.key)}</span>
                <b>{gainText(b.worth)}{b.pGood ? ` · 기준 이상 ${pct(b.pGood)}` : ''}</b></div>
            ))}
          </div>
        </Card>
      )}
      <HeroPower store={store} update={update} />
    </>
  )
}
