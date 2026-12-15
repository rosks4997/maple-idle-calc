// 레벨업 계산기: 사냥(분당 처치) + 오프라인 + 버닝필드 + 경험치 던전 → 하루 경험치, 목표 레벨 도달일
// 자료·미확인 항목: docs/leveling.md. ponytail: 보너스는 모두 더하는 합연산으로 봄 (산식·절사 미확인)
import { LV, addExp, expTo, levelDays } from '../engine/leveling'
import type { LevelPlan, StoreData } from '../store'
import { Card, Check, Field, NumberInput, Select, Stat } from '../ui'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }

const UNITS: [number, string][] = [[1e20, '해'], [1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']]
export const big = (n: number) => { const u = UNITS.find(([v]) => n >= v); return u ? `${+(n / u[0]).toFixed(2)}${u[1]}` : Math.round(n).toLocaleString() }
const dur = (h: number) => !isFinite(h) ? '—' : h >= 48 ? `${(h / 24).toFixed(1)}일` : h >= 1 ? `${Math.floor(h)}시간 ${Math.round(h % 1 * 60)}분` : `${Math.round(h * 60)}분`
const GUILD = [0, 1, 3, 5], ARENA = [0, 5, 10, 15], RANK = [0, 5, 7, 10, 13, 16]
const STAGES = Object.keys(LV.stages).sort((a, b) => { const [x, y] = a.split('-').map(Number), [z, w] = b.split('-').map(Number); return x - z || y - w })

export default function Leveling({ store, update }: Props) {
  const p: LevelPlan = store.settings.leveling ?? {}
  const set = (fn: (p: LevelPlan) => void) => update(d => { fn(d.settings.leveling ??= {}) })
  const level = store.profile.level, pct = p.pct ?? 0
  const target = Math.min(LV.maxLevel, Math.max(level + 1, p.target ?? level + 5))
  const guess = `${store.profile.chapter}-${Math.min(store.profile.stage, 14)}`
  const stage = p.stage && LV.stages[p.stage] ? p.stage : LV.stages[guess] ? guess : STAGES.at(-1)!
  const [mob, supply, burn] = LV.stages[stage]
  const kpm = p.kpm ?? supply, huntH = Math.min(24, p.huntH ?? 4)
  const bonus = (p.special ? 10 : 0) + (p.premium ? 10 : 0) + (p.noAd ? 5 : 0) + GUILD[p.guild ?? 0] + (p.arena ?? 0) + (p.gwar ?? 0) + (p.gtrain ?? 0) + (p.extra ?? 0)
  const mul = 1 + bonus / 100
  const perHour = kpm * 60 * mob * mul
  const offH = p.offline === false ? 0 : Math.min(24 - huntH, LV.offline.maxH + (p.special ? LV.offline.specialAddH : 0))
  const parts = [
    { name: `사냥 ${huntH}시간`, v: perHour * huntH },
    { name: `오프라인 ${+offH.toFixed(1)}시간 (추정)`, v: offH * 60 * LV.offline.perMin * mob * mul },
    { name: `버닝필드 ${p.boosters ?? 0}개 (추정)`, v: (p.boosters ?? 0) * LV.burningPerBooster * mob * (burn ?? 0) * mul },
    { name: `경험치 던전 ${p.dun ?? 0}단계 × ${p.keys ?? 0}회`, v: p.dun ? (LV.dungeon[p.dun - 1] ?? 0) * (p.keys ?? 0) : 0 },
  ]
  const perDay = parts.reduce((a, x) => a + x.v, 0)
  const toNext = expTo(level, pct, level + 1), toTarget = expTo(level, pct, target)
  const tomorrow = addExp(level, pct, perDay)
  const days = levelDays(level, pct, target, perDay)
  const date = (d: number) => { const t = new Date(); t.setDate(t.getDate() + Math.floor(d)); return `${t.getMonth() + 1}/${t.getDate()}` }
  const num = (label: string, v: number, f: (p: LevelPlan, v: number) => void, max?: number) => (
    <Field label={label}><NumberInput value={v} min={0} max={max} onValue={x => set(q => f(q, Math.max(0, max ? Math.min(max, x) : x)))} /></Field>
  )
  const pick = (label: string, list: number[], v: number, f: (p: LevelPlan, v: number) => void, fmt = (x: number) => x ? `+${x}%` : '없음') => (
    <Field label={label}><Select value={v} onChange={e => set(q => f(q, +e.target.value))}>{list.map((x, i) => <option key={x} value={label === '길드원 스킬' ? i : x}>{fmt(x)}</option>)}</Select></Field>
  )

  return (
    <>
      <Card title="레벨업 계산기" sub={`캐릭터 탭 레벨 ${level} 기준 · 최대 ${LV.maxLevel}레벨`}>
        <div className="stack">
          <div className="grid">
            {num('현재 경험치 %', pct, (q, v) => { q.pct = Math.min(99.999, v) }, 100)}
            {num('목표 레벨', target, (q, v) => { q.target = v }, LV.maxLevel)}
            <Field label="사냥터">
              <Select value={stage} onChange={e => set(q => { q.stage = e.target.value; delete q.kpm })}>
                {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
            {num('분당 처치 수', kpm, (q, v) => { q.kpm = v })}
            {num('하루 사냥(접속) 시간', huntH, (q, v) => { q.huntH = v }, 24)}
          </div>
          <small className="hint">몬스터 1마리 {big(mob)} · 이 사냥터 스폰 공급 약 {supply}마리/분 (자료 추정, 실제 처치 수를 넣으세요)</small>
        </div>
      </Card>

      <Card title="추가 경험치" sub={`합계 +${bonus}% (모두 더한다고 봄)`}>
        <div className="stack">
          <div className="row">
            <Check checked={!!p.special} onChange={v => set(q => { q.special = v })}>스페셜 회원권 +10%</Check>
            <Check checked={!!p.premium} onChange={v => set(q => { q.premium = v })}>프리미엄 +10%</Check>
            <Check checked={!!p.noAd} onChange={v => set(q => { q.noAd = v })}>광고 제거 +5%</Check>
          </div>
          <div className="grid">
            {pick('길드원 스킬', GUILD, p.guild ?? 0, (q, v) => { q.guild = v })}
            {pick('아레나 부스터', ARENA, p.arena ?? 0, (q, v) => { q.arena = v })}
            {pick('길드 대항전 부스터', RANK, p.gwar ?? 0, (q, v) => { q.gwar = v })}
            {pick('길드 수련장 부스터', RANK, p.gtrain ?? 0, (q, v) => { q.gtrain = v })}
            {num('그 밖 (어빌리티·여정·코디·쿠폰 등) %', p.extra ?? 0, (q, v) => { q.extra = v })}
          </div>
        </div>
      </Card>

      <Card title="하루 추가 획득">
        <div className="stack">
          <Check checked={p.offline !== false} onChange={v => set(q => { q.offline = v })}>
            접속 안 한 시간은 오프라인 보상 (분당 {LV.offline.perMin}마리, 최대 {LV.offline.maxH}시간{p.special ? ` + 스페셜 ${LV.offline.specialAddH}시간` : ''})
          </Check>
          <div className="grid">
            {num('버닝필드 부스터 (개/일)', p.boosters ?? 0, (q, v) => { q.boosters = Math.round(v) })}
            {num('경험치 던전 단계', p.dun ?? 0, (q, v) => { q.dun = Math.round(v) }, LV.dungeon.length)}
            {num('던전 소탕 (회/일)', p.keys ?? 0, (q, v) => { q.keys = Math.round(v) })}
          </div>
          <small className="hint">
            버닝: 부스터 1개 10분 ≈ 버닝 몬스터 {LV.burningPerBooster}마리, 이 사냥터 버닝 배율 ×{burn ?? '?'}. 던전 열쇠는 매일 3개 충전(최대 10개 보유).
          </small>
        </div>
      </Card>

      <Card title="결과">
        <div className="stack">
          <div className="grid">
            <Stat hero label="하루 경험치" value={big(perDay)} />
            <Stat label="시간당 (사냥)" value={big(perHour)} />
            <Stat label={`${level + 1}레벨까지 (사냥만)`} value={dur(toNext / perHour)} />
            <Stat label={`${target}레벨까지`} value={perDay ? `${(toTarget / perDay).toFixed(1)}일` : '—'} />
            <Stat label="하루 뒤" value={`${tomorrow.level}레벨 ${tomorrow.pct.toFixed(1)}%`} />
          </div>
          {parts.filter(x => x.v > 0).map(x => (
            <div key={x.name} className="row" style={{ justifyContent: 'space-between' }}>
              <span>{x.name}</span><small className="hint">{big(x.v)} · {(x.v / perDay * 100).toFixed(0)}%</small>
            </div>
          ))}
          {days.length > 0 && <div className="stack" style={{ gap: 4 }}>
            <b>레벨별 도달</b>
            {days.map(d => (
              <div key={d.level} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{d.level}레벨 <small className="hint">필요 {big(LV.levels[d.level - 1] ?? 0)}</small></span>
                <small>{d.days < 1 ? '오늘' : `${d.days.toFixed(1)}일 · ${date(d.days)}`}</small>
              </div>
            ))}
          </div>}
          <small className="hint">
            확정: 레벨별 필요 경험치, 사냥터 몬스터 경험치, 던전 소탕 기본 보상 (클라이언트 1.19.0).
            미확인: 보너스 합산 방식·절사, 몬스터와 레벨 차 보정, 오프라인 기준 사냥터(여기선 고른 사냥터), 버닝 배율과 보너스 순서, 던전 보상에 보너스 적용(여기선 미적용).
          </small>
        </div>
      </Card>
    </>
  )
}
