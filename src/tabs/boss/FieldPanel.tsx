import { useMemo } from 'react'
import { Field, Select } from '../../app/ui'
import type { bossWorth } from '../../calc/worth'
import { factor } from '../../engine/growth/guild'
import { FIELD_KEYS, fieldAreas, fieldRef, fieldRun, fieldStage, type FieldKind } from '../../engine/sim/field'

const HUNT_RUN_MS = 600000 // 사냥: 보스 시뮬(field.ts HUNT_SIM_MS 길이 흐름)을 되풀이해 10분 동안 몇 마리 잡나

// 챕터 사냥(분당 처치·경험치)·일반 도전(60초 안 전멸): engine/sim/field.ts. 고른 단계 첫 일반 몬스터를 대상으로 시뮬한 타격을
// 몬스터마다 방어·회피(·보스 피해) 배율로 바꿔 나눠 맞힘. 다른 단계도 같은 흐름에 배율만 바꿔 계산
export default function FieldPanel({ bw, kind, lv, setLv }: { bw: ReturnType<typeof bossWorth>; kind: FieldKind; lv: number; setLv: (v: number) => void }) {
  const keys = FIELD_KEYS[kind], key = keys[lv - 1]
  const { best, r, ref, cap } = useMemo(() => {
    const s = bw.stats, log = bw.sim!.hitLog, ar = fieldAreas(bw.job, bw.masteries, log), ref = fieldRef(kind, key), f0 = factor(s, ref.def, ref.eva, bw.curve)
    const bm = (100 + s.bossDamage) / (100 + s.normalDamage) // 보스 몬스터 = 보스 피해 (ponytail: 보스 전용 타수·스킬 계수 차이는 무시)
    const run = (k: string) => {
      const st = fieldStage(kind, k, kind === 'hunt' ? HUNT_RUN_MS : fieldRef(kind, k).timeMs, (d, e, b) => factor(s, d, e, bw.curve) / f0 * (b ? bm : 1))
      return { st, r: fieldRun(st, log, bw.timeMs, ar.areaOf, ar.main) }
    }
    const { st, r } = run(key)
    // 도전 클리어 가능 최고: 단계가 오를수록 어렵다고 보고 이분 탐색 (ponytail: 중간에 쉬운 단계가 끼면 놓침, 전부 돌리면 562번)
    let best = 0
    if (kind === 'rush') { let lo = 0, hi = keys.length; while (lo < hi) { const m = (lo + hi) >> 1; if (run(keys[m]).r.clearMs != null) lo = m + 1; else hi = m } best = lo }
    // 사냥 스폰 한도: 절대 주기 캠프가 주기마다 비어 있으면 다시 나옴
    const cap = st.camps.reduce((a, c) => a + (c.abs && c.cool ? c.mobs.reduce((x, m) => x + m.n, 0) * 60000 / c.cool : 0), 0)
    return { best, r, ref, cap }
  }, [bw, kind, key, keys])
  const perMin = r.kills / (HUNT_RUN_MS / 60000)
  return <>
    <Field label="단계">
      <Select value={lv} onChange={e => setLv(+e.target.value)}>
        {keys.map((k, i) => <option key={k} value={i + 1}>{k}{i + 1 === best ? ' · 클리어 가능 최고' : ''}</option>)}
      </Select>
    </Field>
    {kind === 'hunt' ? <div className="verdict" data-ok>
      <span>분당 처치</span>
      <b>약 {Math.round(perMin)}마리</b>
      <div className="summary-bar"><i style={{ width: `${Math.min(100, perMin / (cap || 1) * 100)}%` }} /></div>
      <div className="kv"><span>스폰 한도</span><span>분당 {Math.round(cap)}마리</span></div>
      <div className="kv"><span>분당 기준 경험치</span><b>{Math.round(perMin * ref.exp).toLocaleString()}</b></div>
      <div className="kv"><span>걷는 시간</span><span>{Math.round(r.walkMs / HUNT_RUN_MS * 100)}%</span></div>
    </div> : <div className="verdict" data-ok={r.clearMs != null || undefined}>
      <span>{r.clearMs != null ? '클리어 예상' : '실패 예상'}</span>
      <b>{r.clearMs != null ? `약 ${Math.ceil(r.clearMs / 1000)}초` : `${r.left}마리 남음`}</b>
      <div className="summary-bar"><i style={{ width: `${Math.min(100, r.kills / (r.spawned || 1) * 100)}%` }} /></div>
      <div className="kv"><span>처치</span><span>{r.kills} / {r.spawned}마리 (제한 {ref.timeMs / 1000}초)</span></div>
    </div>}
    {kind === 'rush' && <small className="hint">지금 스탯으로 깰 수 있는 가장 높은 도전: <b>{best ? keys[best - 1] : '없음'}</b> (이 단계 시뮬을 몬스터 방어·회피만 바꿔 환산)</small>}
    <small className="hint">스킬 범위·대상 수는 클라이언트 자료, 이동은 발판 없이 평면으로 초당 2m 걷고 걷는 동안은 공격 안 한다고 봄. 몬스터는 제자리, 퍼짐 무시 — 실측과 다를 수 있어요.
      {kind === 'hunt' ? ' 경험치는 사냥터 1마리 기준값(레벨 보정·보너스 전). 길드 스킬은 스탯창(일반 사냥) 그대로.' : ' 길드 스킬은 챕터 보스처럼 시련 데미지로 계산(미확인 가정).'}</small>
  </>
}
