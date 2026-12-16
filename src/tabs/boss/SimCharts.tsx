// 보스 탭 그래프: 초별 딜(스킬별 누적 막대) + 스킬 시퀀스·버프/디버프 구간. 라이브러리 없이 SVG
import { useState } from 'react'
import type { SimResult } from '../../engine/sim/sim'

const COLORS = ['#4e79a7', '#f28e2b', '#e15759', '#59a14f', '#b07aa1', '#edc948', '#76b7b2']
const OTHER = '#8b95a1'

/** 큰 수: 경·조·억·만 */
export function big(n: number) {
  for (const [u, v] of [['자', 1e24], ['해', 1e20], ['경', 1e16], ['조', 1e12], ['억', 1e8], ['만', 1e4]] as const) if (n >= v) return `${(n / v).toFixed(n / v < 10 ? 2 : 1)}${u}`
  return Math.round(n).toLocaleString()
}

/** 10초마다 눈금 (끝은 전투 시간). 가로 위치 = 비율이라 SVG 단위와 무관 */
const ticksOf = (sec: number) => { const t = Array.from({ length: Math.floor((sec - 1) / 10) + 1 }, (_, i) => i * 10); return sec - t[t.length - 1] < 5 ? [...t.slice(0, -1), sec] : [...t, sec] } // 끝 눈금과 너무 가까운 10초 눈금은 뺌
function Axis({ sec }: { sec: number }) {
  return <div className="sim-axis">{ticksOf(sec).map(s => <span key={s} style={{ left: `${s / sec * 100}%` }}>{s}초</span>)}</div>
}
/** 세로 눈금선 (x 단위 u = 1초당 SVG 단위) */
const vgrid = (sec: number, u: number, h: number) => ticksOf(sec).slice(1, -1).map(s => <rect key={`g${s}`} x={s * u} width={sec * u / 600} y={0} height={h} className="grid" />)

export function DpsChart({ sim, name }: { sim: SimResult; name: (sid: number) => string }) {
  const [pick, setSel] = useState<number | null>(null)
  const n = sim.timeline.length
  const sel = pick != null && pick < n ? pick : null // 전투 시간을 줄이면 없는 초가 됨
  // 많이 넣은 스킬 7개 + 기타
  const top = Object.entries(sim.perSecond).map(([k, v]) => [Number(k), v.reduce((a, b) => a + b, 0)] as const).sort((a, b) => b[1] - a[1])
  const shown = top.slice(0, COLORS.length).map(([k]) => k)
  const series = [...shown.map((k, i) => ({ label: name(k), color: COLORS[i], v: sim.perSecond[k] })),
    ...(top.length > shown.length ? [{ label: '기타', color: OTHER, v: Array.from({ length: n }, (_, s) => top.slice(shown.length).reduce((a, [k]) => a + (sim.perSecond[k][s] ?? 0), 0)) }] : [])]
  const per = Array.from({ length: n }, (_, s) => series.reduce((a, x) => a + (x.v[s] ?? 0), 0))
  const max = Math.max(...per, 1)
  return (
    <div className="stack">
      <small className="hint">초당 최고 {big(max)} · 가로선 = 최고의 25·50·75%</small>
      <svg className="sim-chart" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" role="img" aria-label="초별 딜 그래프">
        {[0.25, 0.5, 0.75].map(f => <rect key={f} x={0} width={n} y={100 - 96 * f} height={0.5} className="grid" />)}
        {vgrid(n, 1, 100)}
        {per.map((_, s) => {
          let y = 100
          return <g key={s} onClick={() => setSel(sel === s ? null : s)} opacity={sel == null || sel === s ? 1 : 0.45}>
            {series.map(x => { const h = (x.v[s] ?? 0) / max * 96; y -= h; return h > 0 && <rect key={x.label} x={s + 0.08} width={0.84} y={y} height={h} fill={x.color}><title>{`${s + 1}초 · ${x.label} ${big(x.v[s])}`}</title></rect> })}
            <rect x={s} width={1} y={0} height={100} fill="transparent" />
          </g>
        })}
      </svg>
      <Axis sec={n} />
      <div className="sim-legend">{series.map(x => <span key={x.label}><i style={{ background: x.color }} />{x.label}</span>)}</div>
      {sel != null && <div className="sim-pick">
        <b>{sel + 1}초 · {big(per[sel])}</b>
        {series.filter(x => x.v[sel] > 0).sort((a, b) => b.v[sel] - a.v[sel]).map(x => <small key={x.label}><i style={{ background: x.color }} />{x.label} {big(x.v[sel])} ({Math.round(x.v[sel] / per[sel] * 100)}%)</small>)}
      </div>}
    </div>
  )
}

/** 스킬 시전 시점(점) + 버프·상대 디버프 구간(막대). 기본 공격은 너무 잦아 횟수만 */
export function Sequence({ sim, name, base }: { sim: SimResult; name: (sid: number) => string; base: number[] }) {
  const T = sim.timeline.length * 1000
  const bySkill = new Map<number, number[]>()
  for (const [t, sid] of sim.events) if (!base.includes(sid)) (bySkill.get(sid) ?? bySkill.set(sid, []).get(sid)!).push(t)
  // 가리키는 시각 (마우스·손가락 모두): SVG <title> 툴팁은 막대가 가늘거나 폰이면 안 떠서 직접 표시
  const [hx, setHx] = useState<number | null>(null)
  const point = (e: React.PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(); setHx(Math.max(0, Math.min(T, (e.clientX - b.left) / b.width * T))) }
  const row = (label: string, body: React.ReactNode, key: string) => (
    <div className="sim-row" key={key}><span>{label}</span><svg viewBox={`0 0 ${T} 10`} preserveAspectRatio="none" onPointerMove={point} onPointerDown={point}>
      {vgrid(T / 1000, 1000, 10)}{body}{hx != null && <rect x={hx} width={T / 400} y={0} height={10} className="cursor" />}</svg></div>
  )
  const on = hx == null ? [] : sim.bars.filter(b => b.spans.some(([s, e]) => s <= hx && hx < e)).map(b => b.name)
  const near = hx == null ? [] : [...bySkill].filter(([, ts]) => ts.some(t => Math.abs(t - hx) < 500)).map(([sid]) => name(sid))
  return (
    <div className="sim-seq" onPointerLeave={() => setHx(null)}>
      {[...bySkill].map(([sid, ts]) => row(`${name(sid)} ×${ts.length}`, ts.map((t, i) => <rect key={i} x={t} width={T / 200} y={1} height={8} className="tick" />), `s${sid}`))}
      {sim.bars.map(b => row(b.name, b.spans.map(([s, e], i) => <rect key={i} x={s} width={Math.max(e - s, T / 300)} y={2} height={6} className={b.debuff ? 'debuff' : 'buff'} />), `b${b.name}`))}
      <div className="sim-row"><span /><Axis sec={T / 1000} /></div>
      {/* 늘 자리를 잡아 둠 (가리킬 때마다 아래 범례가 밀리지 않게) */}
      <div className="sim-pick seq-pick">{hx == null ? <small className="hint">막대를 가리키거나 누르면 그 시각의 시전·버프</small> : <>
        <b>{(hx / 1000).toFixed(1)}초</b>
        <small>{near.length ? `시전 ±0.5초: ${near.join(', ')}` : '시전 없음'}</small>
        <small>{on.length ? `켜짐: ${on.join(', ')}` : '켜진 버프·디버프 없음'}</small></>}</div>
      {/* 범례: 막대 색은 index.css .sim-row .tick/.buff/.debuff와 같게 */}
      <div className="sim-legend">
        <span><i className="lg-tick" />스킬 시전</span>
        <span><i className="lg-buff" />내 버프 지속</span>
        <span><i className="lg-debuff" />보스 디버프 지속</span>
      </div>
    </div>
  )
}
/** 비율 표시: 1 미만은 %, 100 이상은 배 */
/** 남은 HP: 소수 한 자리 (사용자 지정) */
export const hpPct = (r: number) => `${(r * 100).toFixed(1)}%`
// 점수를 밀리초로 복원한 뒤 올림해야 60초가 부동소수점 오차로 61초가 되지 않는다.
export const clearSeconds = (score: number) => Math.ceil(Math.round((2 - score) * 1e6) / 1000)
/** 보스 탭과 홈에서 성공·실패가 섞이면 남은 HP와 클리어 시간을 함께 표시한다. */
export const luckText = ([lo, hi]: readonly [number, number]) =>
  lo > 1 ? ` (${clearSeconds(hi)}~${clearSeconds(lo)}초)`
    : hi > 1 ? ` (운 따라 실패 · HP ${hpPct(1 - lo)} 남음 ~ ${clearSeconds(hi)}초 클리어)`
      : ` (${hpPct(1 - hi)}~${hpPct(1 - lo)})`
export const pctOf = (r: number) => r >= 100 ? `${Math.round(r).toLocaleString()}배` : `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}%`
