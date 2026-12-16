import { useEffect, useMemo, useState } from 'react'
import bosses from '../../../data/stage-bosses.json'
import type { Move } from '../../engine/sim/bossPlan'
import type { Plan } from '../../calc/optimize'
import { calc, useCalc } from '../../calc/useCalc'
import { jobLevel } from '../../engine/sim/skillLevel'
import { needMul, SUMMON_LAG, verdict } from '../../calc/combo'
import { GUILD, factor } from '../../engine/growth/guild'
import CB from '../../data/content-bosses.json'
import GuildPanel from './GuildPanel'
import FieldPanel from './FieldPanel'
import { FIELD_KEYS, HUNT_SIM_MS, fieldRef } from '../../engine/sim/field'
import { activeId, findPreset, selectStats, relicsOffOf, SKILL_SLOTS, JUMP_MS, type SkillPreset, type StatsData, type StoreData } from '../../state/store'
import { Bars, Button, Card, Check, Field, Fold, NumberInput, Select, Stat, ThumbRow, useIcons } from '../../app/ui'
import { powerText } from '../../engine/growth/combatPower'
import { CONTENT_GUILD, CONTENT_GUILD_NAME, bossWorth, powerOf, targetStage, type CustomTarget } from '../../calc/worth'
import BossPattern from './BossPattern'
import ComboCard from './ComboCard'
import { DpsChart, Sequence, big, clearSeconds, hpPct, luckText, pctOf } from './SimCharts'
import { activesOf } from '../setup/Skills'
import { DEFAULT_JOB, MOVE_ONLY, VERIFIED, jobData } from '../../engine/sim/jobData'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; goStats?: () => void }

// 콘텐츠별 시뮬. 지금은 챕터 보스만 (다른 콘텐츠는 제한시간·HP·대상만 바꿔 여기에 추가)
// 길드 콘텐츠도 공유판에 (2026-12-15 사용자 결정: 바이퍼 외는 다른 화면처럼 '검증 전' 안내). 현상수배도 공유판에 (같은 날 사용자 결정)
const CONTENTS: { id: 'chapter' | 'hunt' | 'rush' | 'guildBoss' | 'wolf' | 'world' | 'weapon' | 'enhance' | 'dummy'; name: string }[] = [{ id: 'chapter', name: '챕터 보스' }, { id: 'hunt', name: '챕터 사냥' }, { id: 'rush', name: '챕터 도전' }, { id: 'guildBoss', name: '길드 토벌전' },
  { id: 'wolf', name: '길드 현상수배' }, { id: 'world', name: '월드보스' }, { id: 'weapon', name: '무기 던전' }, { id: 'enhance', name: '강화 던전' }, { id: 'dummy', name: '허수아비' }]
// 보스 한 마리 콘텐츠: 단계별 HP·방어·회피·시간 (src/data/content-bosses.json ← content-monsters.json, Codex 정리 docs/monster-sim-119.md).
// ponytail: 보스 패턴(월드보스 무적·방어 버프·다운 등)은 안 넣음 = 가만히 맞는 보스. 콘텐츠 전용 유물 효과(램프·맑은 샘물)도 아직
type CRow = { hp: number; def: number; eva: number; timeMs: number; cc: boolean }
const CONTENT_ROWS: Partial<Record<string, CRow[]>> = CB
const slot = (i: number) => `${Math.floor(i / 6) + 1}-${i % 6 + 1}번`
const moveTextOf = (name: (id: number) => string) => (m: Move) => m.kind === 'remove' ? `${name(m.a)} 빼기` : m.kind === 'add' ? `${name(m.a)} ${slot(m.to!)}에 넣기`
  : m.kind === 'replace' ? `${name(m.a)} → ${name(m.b!)}` : m.kind === 'swap' ? `${name(m.a)} ↔ ${name(m.b!)} 자리 바꾸기` : `${name(m.a)} ${slot(m.to!)}으로 옮기기`

export default function Boss({ store, update, goStats }: Props) {
  // 스탯 프리셋을 바꾸면 탭이 다시 열리므로(App key) 보던 콘텐츠는 설정에 둠
  type ContentId = (typeof CONTENTS)[number]['id']
  const content = (CONTENTS.some(c => c.id === store.settings.bossContent) ? store.settings.bossContent : 'chapter') as ContentId
  const setContent = (c: ContentId) => update(d => {
    d.settings.bossContent = c
    const p = d.settings.contentStats?.[c]
    if (p && d.presets.stats.some(x => x.id === p)) d.settings.activeStats = p
  })
  // 목표 보스는 앱 공통 (홈·성장 추천·효율 계산이 같은 보스를 봄)
  const stage = targetStage(store)
  const setStage = (v: string) => update(d => { d.settings.target = v })
  // 하위 화면: 결과(판정·필요량) / 추천 세팅(스킬·동료·유물) / 상세 분석(스킬별·타임라인·패턴)
  const [view, setView] = useState<'추천' | '분석'>('추천')
  const [planRaw, setPlan] = useState<(Plan & { key: string }) | 'busy' | null>(null)
  const icons = useIcons()
  const dummy: CustomTarget = store.settings.dummy ?? { defense: 10000, timeMs: 60000, ccImmune: false, summonAt: 6000 } // 설정에 둬서 유지
  const setDummy = (v: CustomTarget) => update(d => { d.settings.dummy = v })
  const isDummy = content === 'dummy'
  // 유물 프리셋: 기본은 스탯 프리셋에 연결된 것. 보스마다 다른 유물을 비교할 때 바꿈 (보호막 보스엔 불타는 용암 등)
  const [relicId, setRelicId] = useState(() => activeId(store, 'relic'))
  // 동료 소환 시점: 기본은 추천(6초부터 2초 간격으로 다 돌려 보고 가장 빨리 잡는/딜이 큰 시점). 소환 순간 버프·육각 중첩을 물려받아서 시점이 중요
  const [summonPick, setSummonPick] = useState<number | null>(null)
  // 길드 콘텐츠: 방어·시간은 콘텐츠 자료로 (worth.ts·engine/guild.ts)
  const guild = content === 'guildBoss' ? 'boss' as const : content === 'wolf' ? 'wolf' as const : undefined
  const wolfLv = store.settings.wolfLv ?? 1 // 설정에 둬서 프리셋을 바꿔 탭이 다시 열려도·새로 고쳐도 유지
  const setWolfLv = (v: number) => update(d => { d.settings.wolfLv = v })
  const rows = CONTENT_ROWS[content], lv = Math.min(store.settings.contentLv?.[content] ?? 1, rows?.length ?? 1), row = rows?.[lv - 1]
  const setLv = (v: number) => update(d => { (d.settings.contentLv ??= {})[content] = v })
  // 챕터 사냥·도전: 단계 = 챕터-번호 목록 위치 (처음엔 진행 챕터 첫 단계). 고른 단계 첫 일반 몬스터를 대상으로 시뮬 (FieldPanel)
  const field = content === 'hunt' || content === 'rush' ? content : undefined
  const fLv = field ? store.settings.contentLv?.[field] ?? FIELD_KEYS[field].findIndex(k => k.startsWith(`${store.profile.chapter}-`)) + 1 : 0
  const fRef = field ? fieldRef(field, FIELD_KEYS[field][Math.max(1, fLv) - 1]) : undefined
  const custom = fRef ? { defense: fRef.def, evasion: fRef.eva, hp: 0, timeMs: field === 'hunt' ? HUNT_SIM_MS : fRef.timeMs, ccImmune: false, summonAt: 6000, mob: true, content: field === 'hunt' ? 'hunt' as const : undefined }
    : row ? { defense: row.def, evasion: row.eva, hp: row.hp, timeMs: row.timeMs, ccImmune: row.cc, summonAt: 6000, content: content === 'world' ? 'world' as const : 'growth' as const }
    : isDummy ? dummy : guild ? { defense: 0, timeMs: GUILD[guild].timeMs, ccImmune: true, summonAt: GUILD[guild].firstReadyMs, guild, level: wolfLv } : undefined
  const ck = JSON.stringify(custom)
  const job = store.profile.job ?? DEFAULT_JOB
  // 추천은 계산한 조건(보스·콘텐츠·유물 + 저장 데이터 전체)을 달고, 무엇이든 바뀌면 안 보임 (계산 중에 바뀐 것도).
  // 레벨·마스터리·보유 동료 등 빠진 입력으로 옛 추천이 남던 것 (A15). ponytail: 매 렌더 직렬화, 느려지면 store 버전 번호로
  const planKey = JSON.stringify([stage, ck, relicId, store])
  const plan = planRaw && planRaw !== 'busy' && planRaw.key !== planKey ? null : planRaw
  // 무거운 부분(추천 소환 시점·오차 범위·MP 차이·최고 챕터·칸별 기여·필요량)은 워커에서 (src/calc/calc.ts bossExtras). 끝날 때까지 이전 결과
  const { res: ex, stale: exStale, err: exErr } = useCalc('boss', { store, stage, custom, relicId, summonPick, job }, [store, stage, ck, relicId, summonPick])
  // 새로고침 직후 워커가 끝나기 전엔 지난번 추천 소환 시점(이 기기 저장)으로 먼저 계산 → 21%→12.9%로 튀던 것. 입력이 같으면 결과도 같음
  const atKey = `bestAt|${stage}|${ck}`
  const bestAt = ex?.bestAt ?? (Number(localStorage.getItem(atKey)) || undefined)
  useEffect(() => { if (ex && !exStale && ex.bestAt != null) localStorage.setItem(atKey, String(ex.bestAt)) }, [ex, exStale, atKey])
  const busy = exStale && summonPick == null // 추천 소환 시점을 다시 찾는 중
  const summonAt = summonPick ?? bestAt ?? undefined
  // 현상수배: 워커가 찾은 서브 동료별 늦게 부르기를 붙여서 계산 (보스 계산 입력엔 안 넣음 — 넣으면 다시 계산이 돌아서)
  const subKey = JSON.stringify(ex?.subDelays ?? null)
  const runCustom = custom && ex?.subDelays ? { ...custom, subDelays: ex.subDelays } : custom
  const bw = useMemo(() => bossWorth(store, stage, runCustom, relicId, summonAt), [store, stage, ck, subKey, relicId, summonAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const { sim, bossHp = 0 } = bw
  // 클리어에 필요한 총 피해 = 실제 판정(보호막 교체·회복 상한)으로 구한 필요 딜 배율 × 지금 총 피해 (B01)
  const mul = useMemo(() => needMul(bw), [bw])
  const effHp = mul != null && Number.isFinite(mul) && sim ? sim.total * mul : bossHp
  const { sp = null, mpGain = null, best, drops = [], needs = [] } = ex ?? {}

  const learned = (job: number) => job === 0 || jobLevel(store.profile.level, job) > 0
  const actives = activesOf(job)
  const name = (id: number) => actives.find(s => s.id === id)?.name ?? String(id)
  const moveText = moveTextOf(name)
  const BASE_ATTACKS = [10000, ...jobData(job).base]
  const pool = actives.filter(s => learned(s.job) && !MOVE_ONLY.has(s.id)).map(s => s.id)
  /**
   * 추천 세팅: 스킬 순서와 동료 소환 시점이 얽혀 있어(소환 순간 버프를 물려받음) 소환 시점 여러 개로 돌려 가장 좋은 값으로 비교.
   * 한 수씩 바꾸기는 출발 순서에 따라 다른 곳에서 멈춰서, 지금 순서 + 같은 스킬을 다르게 늘어놓은 순서에서 출발해 가장 좋은 것.
   * ponytail: 찾을 땐 10초 간격 소환 시점(빠르게), 마지막 비교만 2초 간격. 지금 순서와 무관한 격자라 칸 위치를 바꿔도 같은 답
   */
  // 추천 세팅은 워커에서 (계산 중에도 화면이 안 멈춤). 계산 내용은 src/calc/optimize.ts
  const optimize = (from?: number[]) => calc('optimize', { store, stage, custom: runCustom, relicId, bestAt, summonAt, pool, job, from }, true)

  // 추천 칸 중 지금 프리셋의 같은 칸과 다른 것 표시 (off = 페이지 시작 칸)
  const curSlots = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill')).data.slots ?? []
  const skillRow = (sl: (number | null)[], off = 0) => sl.map((id, i) => ({ ...(id == null ? { label: '' } : { src: icons?.skills[id], pixel: true, label: name(id) }), mark: id != null && id !== curSlots[off + i]?.id }))

  const apply = (slots: (number | null)[]) => update(d => {
    const p = findPreset<SkillPreset>(d, 'skill', activeId(d, 'skill'))
    const old = p.data.slots ?? []
    p.data.slots = Array.from({ length: SKILL_SLOTS }, (_, i) => slots[i] == null ? null : { id: slots[i], auto: old.find(x => x?.id === slots[i])?.auto ?? true })
  }, '스킬 세팅을 바꿨어요')

  const nameOf = (sid: number) => sid === -1 ? '동료 소환' : sid === 112030 ? '씨 서펜트 버스트' : sim?.bySkill.find(x => x.sid === sid)?.name ?? jobData(job).skills[sid]?.name ?? name(sid)

  // 콘텐츠·스탯 프리셋 고르기: 빈 프리셋을 골라 시뮬이 없을 때도 보여야 다시 바꿀 수 있음
  const head = <>
    {/* 콘텐츠가 7개라 탭이면 글자가 두 줄로 깨짐 → 고르기 상자 */}
    <Field label="콘텐츠">
      <Select value={content} onChange={e => { setContent(e.target.value as ContentId); setSummonPick(null) }}>
        {CONTENTS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
    </Field>
    <div className="pc-hide"><Field label="스탯 프리셋 (이 콘텐츠에서 기억, 연결된 스킬·장비·유물도 같이)">
      <Select value={activeId(store, 'stats')} onChange={e => update(d => selectStats(d, e.target.value))}>
        {store.presets.stats.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </Select>
    </Field></div>{/* PC는 왼쪽 내 세팅에 있음 */}
  </>
  if (!sim) return <Card title="보스"><div className="stack">{head}<p className="hint">이 프리셋에 스탯을 넣으면 보스를 깰 수 있는지 계산해요.</p>
    {goStats && <Button variant="primary" onClick={goStats}>스탯 입력하러 가기</Button>}</div></Card>
  const vd = verdict(bw)
  // score 단위 → 화면 (score: 클리어면 2 - 초/1000, 아니면 깎은 비율, 허수아비는 총 피해)
  const spText = (v: number) => !bossHp && guild !== 'wolf' ? (guild ? `점수 ${Math.floor(v).toLocaleString()}` : big(v)) : v > 1 ? `${clearSeconds(v)}초 클리어` : `HP ${hpPct(1 - v)} 남음`
  const spRange = ([lo, hi]: readonly [number, number]) => {
    if (bossHp && hi <= 1) return `HP ${hpPct(1 - hi)} ~ ${hpPct(1 - lo)} 남음` // score는 깎은 비율 → 남은 HP로
    const [a, b] = lo > 1 ? [hi, lo] : [lo, hi] // 클리어 시간은 빠른 쪽부터
    return spText(a) === spText(b) ? spText(a) : `${spText(a)} ~ ${spText(b)}`
  }
  // 판정 옆 괄호: 확률 운 범위 (점수 → 초 / 남은 HP). 성공·실패가 섞이면 그렇게 표시
  const luckNote = (() => {
    if (!sp || (!bossHp && guild !== 'wolf')) return '' // 토벌전 점수·허수아비는 아래 오차 범위 줄만
    return luckText(sp.luck)
  })()
  // 전투력(스탯창 그대로) vs 실투력(보스 딜에 상관없는 항목 뺀 같은 식)
  const sd = findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data
  const { power, real, shown } = powerOf(store, sd)
  const mpOn = !!sd.mp && !sd.mp.off
  // 실제 소환된 시각들 (현상수배는 메인 → 서브 1 → 서브 2)
  // 인게임은 제한 시간 타이머가 줄어드는 방식이라 남은 시간(타이머 표시)도 같이 (사용자 지정)
  const timer = (ms: number) => { const r = Math.max(0, Math.round((bw.timeMs - ms) / 100)) / 10; return `${Math.floor(r / 60)}:${(r % 60).toFixed(1).padStart(4, '0')}` }
  const atText = (ms: number) => `${Math.round(ms / 100) / 10}초 (타이머 ${timer(ms)})`
  const summonTimes = (sim.events.filter(e => e[1] === -1).map(e => atText(e[0])).join(' → ')) || atText(summonAt ?? 0)
  const kt = vd?.kill != null ? Math.ceil(vd.kill) : null
  const clear = kt != null
  // 단계별 클리어: 지금 시뮬 피해를 단계마다 방어·회피 배율과 제한 시간까지의 피해로 환산 (단계마다 다시 돌리지 않음, 길드 콘텐츠와 같은 근사)
  // 시뮬한 시간보다 긴 단계(월드보스 1·2단계 37초 → 3단계부터 75초)는 시간 비례로 늘림 (ponytail: 긴 쿨 스킬 횟수 차이는 무시)
  const upTo = (t: number): number => t > bw.timeMs ? upTo(bw.timeMs) * t / bw.timeMs : sim.hitLog.reduce((a, h) => h[0] < t ? a + h[1] : a, 0)
  const bestLv = rows && row ? rows.reduce((b, r, i) => r.hp > 0 && sim.total * upTo(r.timeMs) / (upTo(row.timeMs) || 1) * factor(bw.stats, r.def, r.eva, bw.curve) / factor(bw.stats, row.def, row.eva, bw.curve) >= r.hp ? i + 1 : b, 0) : 0

  return (
    <div className="stack split">{/* PC: 왼쪽 보스·판정·수치, 오른쪽 추천 세팅 / 상세 분석 */}
      <div className="stack">
      {/* 보스 선택과 판정은 하위 화면과 상관없이 항상 위에 */}
      <Card title="보스 시뮬" sub="활성 스탯 + 연결 스킬 프리셋, 순서대로 쿨마다 사용 (자동 끈 칸·동료도 쓴다고 봄)">
        <div className="stack">
          {head}
          {!VERIFIED.has(job) && <div className="notice">
            <b>{jobData(job).name}: 검증 전</b>
            <small> 클라이언트 스킬 자료를 그대로 해석한 결과라 게임과 다를 수 있어요 (바이퍼만 실측 대조).{sim.unsupported ? ` 아직 해석 못 하는 동작: ${sim.unsupported.join(', ')}` : ''}</small>
          </div>}
          {guild ? <GuildPanel store={store} update={update} bw={bw} kind={guild} level={wolfLv} setLevel={setWolfLv} /> : isDummy ? <div className="grid">
            <Field label="시간 (초)"><NumberInput min={1} max={600} value={dummy.timeMs / 1000} onValue={v => setDummy({ ...dummy, timeMs: Math.min(600, Math.max(1, Math.round(v))) * 1000 })} /></Field>
            <Field label="방어력"><NumberInput min={0} value={dummy.defense} onValue={v => setDummy({ ...dummy, defense: Math.max(0, v) })} /></Field>
            <Check checked={dummy.ccImmune} onChange={v => setDummy({ ...dummy, ccImmune: v })}>CC 면역 (기절 안 걸림)</Check>
          </div> : field ? <FieldPanel bw={bw} kind={field} lv={Math.max(1, fLv)} setLv={setLv} /> : <>
            {row && <div className="grid">{/* 이 콘텐츠 전용 길드 스킬 (스탯창엔 없음, 활성 스탯 프리셋에 저장). 레벨별 데미지 6/12/20%, 월드보스 최종뎀 1/2/3% */}
              {CONTENT_GUILD[content === 'world' ? 'world' : 'growth'].map(k => <Field key={k} label={`길드 ${CONTENT_GUILD_NAME[k]} (Lv)`}>
                <NumberInput min={0} max={3} value={sd.guild?.[k] ?? 0} onValue={v => update(d => {
                  const s = findPreset<StatsData>(d, 'stats', activeId(d, 'stats')).data; (s.guild ??= {})[k] = Math.min(3, Math.max(0, Math.round(v)))
                })} />
              </Field>)}
            </div>}
            {rows ? <Field label="단계">
              <Select value={lv} onChange={e => { setLv(+e.target.value); setPlan(null) }}>
                {rows.map((r, i) => <option key={i} value={i + 1}>{i + 1}단계{r.hp ? '' : ' (무한 HP · 점수만)'}{i + 1 === bestLv ? ' · 클리어 가능 최고' : ''}</option>)}
              </Select>
            </Field> : <Field label="목표 보스 (홈·성장 추천과 같이 바뀜)">
              <Select value={stage} onChange={e => { setStage(e.target.value); setPlan(null) }}>
                {bosses.bosses.map(b => <option key={b.stage} value={b.stage}>{b.stage}{b.stage === best ? ' · 클리어 가능 최고' : ''}</option>)}
              </Select>
            </Field>}
            {row && !row.hp ? <div className="verdict">
              <span>점수 (보스에 준 피해 그대로)</span>
              <b>{Math.floor(sim.total).toLocaleString()}</b>
              <div className="kv"><span>제한 시간</span><span>{bw.timeMs / 1000}초</span></div>
            </div> : <>
            {/* 판정: 대표 숫자 하나를 크게, 나머지는 줄 맞춘 보조 정보 */}
            <div className={busy ? 'verdict stale' : 'verdict'} data-ok={clear || undefined} aria-busy={busy}>
              <span>{clear ? '클리어 예상' : '실패 예상'}{busy && ' · 계산 중…'}</span>
              <b>{clear ? `약 ${kt}초` : `HP ${hpPct(1 - (vd?.done ?? 0))} 남음`}{luckNote && <small className="hint">{luckNote}</small>}</b>
              <div className="summary-bar"><i style={{ width: `${Math.min(100, (vd?.done ?? 0) * 100)}%` }} /></div>
              <div className="kv"><span>제한 시간</span><span>{bw.timeMs / 1000}초</span></div>
              {summonAt != null && <div className="kv"><span>동료 소환{summonPick == null ? ' (추천)' : ''}</span><b>{summonTimes}</b></div>}
              {clear ? <div className="kv"><span>딜 여유</span><b>{pctOf(sim.total / effHp - 1)}</b></div>
                : <div className="kv"><span>딜 더 필요</span><b>+{pctOf(effHp / sim.total - 1)}</b></div>}
            </div>
            <small className="hint">기준: {findPreset(store, 'stats', activeId(store, 'stats')).name} 스탯 · 스킬 {findPreset(store, 'skill', activeId(store, 'skill')).name} · MP {mpOn ? '반영' : '무한'}</small>
            {/* 크확 100% 이상이면 크리 운은 없음. 최소~최대 데미지 운은 수천 타 평균이라 무시 (ponytail: 계산 안 함) */}
            {/* 70초 경계에 걸린 긴 쿨 스킬: 실전에서 몇백 ms 밀리면 빠짐 (노틸러스 3회차, 2026-12-15 실측 13% ↔ 18%) */}
            {!!sim.edge?.length && <small className="notice">경계 · {sim.edge.map(e => `${sim.bySkill.find(b => b.sid === e.sid)?.name ?? name(e.sid)} ${e.late ? `${(e.at / 1000).toFixed(1)}초 도착 → 시간 초과로 빠짐` : `마지막 타격 ${(e.at / 1000).toFixed(1)}초 (여유 ${((bw.timeMs - e.at) / 1000).toFixed(1)}초)`}`).join(' · ')}</small>}
            {sp && <small className="hint">오차 범위 · 확률 운 (파이널 어택·동료 발동·시작 타이밍, 40판 중 10~90%): {spRange(sp.luck)}{sp.phase ? ` · 시작 타이밍: ${spRange(sp.phase)}` : ''}{sp.timing ? ` · 동료 소환 ±4초: ${spRange(sp.timing)}` : ''}</small>}
            {/* 클리어하려면: 접어 둠 (판정에 '딜 더 필요'가 이미 있어서). 하나만 올린다면 얼마나 */}
            {!clear && needs.length > 0 && <Fold title={`클리어하려면 · 딜 ×${(effHp / sim.total).toFixed(2)}, 하나만 올린다면`}>
              <div className={exStale ? 'stack stale' : 'stack'} style={{ gap: 6 }} aria-busy={exStale}>
                {needs.map(n => <div key={n.label}>
                  <div className="kv"><span>{n.label}</span>{n.v == null ? <span className="hint">이것만으로는 불가</span> : <b>+{n.v.toLocaleString()}{n.unit}</b>}</div>
                  {n.note && <small className="hint">{n.note}</small>}
                </div>)}
                <small className="hint">지금 스탯에 더해야 하는 양. 무엇부터는 성장 추천에서.</small>
              </div>
            </Fold>}
            {exErr && <div className="notice" role="alert">추가 계산 실패: {exErr} (새로고침해 보세요)</div>}
            {rows ? <small className="hint">지금 스탯으로 깰 수 있는 가장 높은 단계: <b>{bestLv ? `${bestLv}단계` : '없음'}</b> (이 단계 시뮬을 방어·회피·시간만 바꿔 환산)</small>
            : <small className="hint">지금 스탯으로 깰 수 있는 가장 높은 챕터 보스: <b className={exStale ? 'stale' : undefined}>{best ?? '없음'}{exStale && ' (다시 계산 중)'}</b>
              {bw.bossEvents.length > 0 && <> · 이 보스: {bw.bossEvents.map(e => `${e.t / 1000}초 ${e.kind === 'shield' ? '보호막' : '회복'} ${Math.round(e.amt / bossHp * 100)}%`).join(' · ')}</>}</small>}
            {rows && <small className="hint">보스 패턴(무적·방어 버프·다운)과 콘텐츠 전용 유물(램프·맑은 샘물)은 아직 안 넣었어요 — 가만히 맞는 보스로 계산. 길드 스킬은 이 콘텐츠 전용 것으로 바꿔 계산</small>}
            </>}
          </>}
        </div>
      </Card>
      <Card title="수치 · 조건">
        <div className="stack">
          <div className="grid g3">
            <Stat label="총 피해" value={big(sim.total)} hero />
            <Stat label="평균 DPS" value={big(sim.total / (bw.timeMs / 1000))} />
            <Stat label={bossHp ? '보스 HP' : '시간'} value={bossHp ? big(bossHp) : `${bw.timeMs / 1000}초`} />
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <div className="kv"><span>{shown ? '전투력 (게임 입력)' : '전투력 (계산)'}</span><b>{powerText(power)}</b></div>
            <div className="kv"><span>실투력</span><b>{powerText(real)}</b></div>
            <div className="kv"><span>뻥 비율</span><b>{real ? `×${(power / real).toFixed(2)}` : '—'}</b></div>
          </div>
          {sim.mp && <small className={sim.mp.short != null ? 'notice' : 'hint'}>
            MP {sim.mp.short != null ? <>부족 · <b>{(sim.mp.short / 1000).toFixed(1)}초</b>부터{sim.mp.waitMs ? ` · 기본 공격 못 하고 기다림 ${(sim.mp.waitMs / 1000).toFixed(1)}초` : ''}</> : `충분 · 최저 ${Math.round(sim.mp.min).toLocaleString()}`}
            {' '}· 물약 {sim.mp.potions}회{mpGain && <> · MP 무한이면 {mpGain.free >= 0.01 ? `+${mpGain.free.toFixed(2)}%` : '차이 없음'}{mpGain.up != null && ` · 물약 다음 레벨이면 ${mpGain.up >= 0.01 ? `+${mpGain.up.toFixed(2)}%` : '차이 없음'}`}{mpGain.needMax && <> · <b>최대 MP {mpGain.needMax.toLocaleString()}이면 부족 없음</b></>}{mpGain.auto && <> · <b>자동 사용 {mpGain.auto.a}% 미만으로 바꾸면 +{mpGain.auto.g.toFixed(2)}%</b></>}</>}
          </small>}
          <small className="hint">실투력 = 전투력에서 HP·방어 등 딜과 무관한 항목을 뺀 값</small>
          <Fold title={`조건 · 동료 소환 ${summonAt != null ? summonTimes : '—'} · 유물 ${store.presets.relic.find(p => p.id === relicId)?.name ?? ''} · MP ${mpOn ? '반영' : '무한'}`}>
            <div className="stack">
              <small className="hint">MP는 캐릭터 탭 'MP · 물약'에서 켜요 (지금 {mpOn ? '반영' : '무한으로 계산'}).</small>
              {bestAt != null && <Field label="동료 소환">
                <Select value={summonPick ?? ''} onChange={e => setSummonPick(e.target.value ? +e.target.value : null)}>
                  <option value="">추천 · {atText(bestAt)}</option>
                  {Array.from({ length: Math.floor((bw.timeMs - (custom?.summonAt ?? 6000)) / 2000) }, (_, i) => (custom?.summonAt ?? 6000) + SUMMON_LAG + i * 2000).map(t => <option key={t} value={t}>{atText(t)}</option>)}
                </Select>
              </Field>}
              {ex?.subDelays && <small className="hint">현상수배 서브 동료: 준비되면(앞 동료 소환 35초 뒤) {ex.subDelays.map((d, i) => `서브 ${i + 1} ${d ? `${d / 1000}초 늦게` : '바로'}`).join(' · ')} 부르는 게 가장 좋아요</small>}
              <Field label="유물 프리셋">
                <Select value={relicId} onChange={e => { setRelicId(e.target.value); setPlan(null) }}>
                  {store.presets.relic.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === activeId(store, 'relic') ? ' (연결됨)' : ''}</option>)}
                </Select>
              </Field>
              <Check checked={!relicsOffOf(store, findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data)}
                onChange={v => update(d => { findPreset<StatsData>(d, 'stats', activeId(d, 'stats')).data.relicsOff = !v })}>
                지금 스탯 프리셋은 연결된 유물을 낀 상태 (끄면 유물 해제 상태로 보고 장착 효과·잠재를 다 더함)
              </Check>
              <Field label="보스가 거는 기절·빙결 (22개 보스)">
                <Select value={store.settings.bossCc ?? 'jump'} onChange={e => update(d => { d.settings.bossCc = e.target.value === 'jump' ? undefined : e.target.value as 'hit' | 'off' })}>
                  <option value="jump">점프로 피함 (그때마다 점프 시간만큼 못 때림)</option>
                  <option value="hit">맞음 (자동 전투: 기절 동안 못 때림, 디버프 내성 감소는 아직 안 셈)</option>
                  <option value="off">안 넣음</option>
                </Select>
              </Field>
              {(store.settings.bossCc ?? 'jump') === 'jump' && <Field label="점프 한 번에 못 때리는 시간 (ms)">
                <NumberInput min={0} max={3000} value={store.settings.bossJumpMs ?? JUMP_MS} onValue={v => update(d => { d.settings.bossJumpMs = Math.max(0, Math.min(3000, Math.round(v))) })} />
              </Field>}
            </div>
          </Fold>
        </div>
      </Card>


      </div>
      <div className="stack">
      {/* 판정·수치·조건은 늘 보이고, 아래만 추천 세팅 / 상세 분석으로 나눔 */}
      <div className="seg" role="tablist">
        {(['추천', '분석'] as const).map(v => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>{v === '추천' ? '추천 세팅' : '상세 분석'}</button>)}
      </div>
      <div className="stack" style={view === '추천' ? { minHeight: '100vh' } : { display: 'none' }}>
      {/* 계산 버튼과 결과(합계)를 먼저, 스킬별 제외 효과는 아래 따로 */}
      <Card title="스킬 세팅 추천" sub="이 보스에서 딜이 가장 큰 순서·구성">
        <div className={exStale ? 'stack stale' : 'stack'} aria-busy={exStale}>
          <Button variant={plan && plan !== 'busy' ? undefined : 'primary'} disabled={plan === 'busy'} onClick={() => {
            const prev = plan && plan !== 'busy' ? plan : null
            setPlan('busy')
            optimize(prev?.slots).then(p => setPlan(prev && prev.total >= p.total ? prev : { ...p, key: planKey }), err => { setPlan(prev); alert(`추천 계산 실패: ${err.message ?? err}`) })
          }}>
            {plan === 'busy' ? '추천 계산 중…' : plan ? '더 찾기 (누를 때마다 이어서 찾음)' : '추천 세팅 계산'}
          </Button>
          {plan === 'busy' && <small className="hint">10초쯤 걸려요. 그동안 다른 화면을 봐도 돼요.</small>}
          {plan && plan !== 'busy' && (plan.total > plan.base * 1.001 ? <>
            <div className="verdict" data-ok>
              <span>예상 딜 증가</span>
              <b>+{(plan.total / plan.base * 100 - 100).toFixed(2)}%</b>
              {plan.at != null && plan.at !== summonAt && <small className="hint">동료 소환 {plan.at / 1000}초 기준 (적용하면 소환 시점은 다시 추천)</small>}
            </div>
            <small className="hint">테두리 = 지금과 달라지는 칸</small>
            {[0, 1].map(pg => <div key={pg} className="skill-page">
              <small className="hint">{pg + 1}페이지</small>
              <ThumbRow items={skillRow(plan.full.slice(pg * 6, pg * 6 + 6), pg * 6)} size={36} />
            </div>)}
            <div className="stack" style={{ gap: 4 }}>
              {plan.moves.map((m, i) => <div key={i} className="kv"><span>{moveText(m)}</span><b>+{m.gain.toFixed(2)}%</b></div>)}
              {/* 흔들어 찾은 결과는 한 수씩 경로가 없어서, 지금 세팅과의 차이만 */}
              {!plan.moves.length && (() => {
                const ps = plan.full.filter((x): x is number => x != null)
                const add = ps.filter(x => !bw.slots.includes(x)), del = bw.slots.filter(x => !ps.includes(x))
                return <>
                  {add.length > 0 && <div className="kv"><span>넣기</span><span>{add.map(name).join(', ')}</span></div>}
                  {del.length > 0 && <div className="kv"><span>빼기</span><span>{del.map(name).join(', ')}</span></div>}
                  {ps.filter(x => bw.slots.includes(x)).join() !== bw.slots.filter(x => ps.includes(x)).join() && <div className="kv"><span>순서</span><span>바뀜 (위 배치대로)</span></div>}
                </>
              })()}
            </div>
            <Button variant="primary" onClick={() => { apply(plan.full); setPlan(null); setSummonPick(null) }}>'{findPreset(store, 'skill', activeId(store, 'skill')).name}' 스킬 프리셋에 적용 (12칸 교체)</Button>
          </> : <small className="hint">지금 세팅이 가장 좋아요 (0.1% 넘게 오르는 변화 없음).</small>)}
        </div>
      </Card>

      {/* 한 줄에 하나씩이면 12줄이라 아이콘 격자로 (값은 아이콘 아래). 빼는 게 이득이면 테두리 */}
      <Card title="지금 스킬별 제외 효과" sub="빼면 딜 변화 · 테두리 = 빼는 게 이득">
        <div className={exStale ? 'stale' : undefined} aria-busy={exStale}>
          <ThumbRow size={36} items={drops.map(x => ({ src: icons?.skills[x.id], pixel: true, label: name(x.id), sub: `${x.d > 0 ? '+' : ''}${x.d.toFixed(1)}%`, mark: x.d > 0 }))} />
        </div>
      </Card>

      {(['relic', 'comp'] as const).map(k => <ComboCard key={k} kind={k} store={store} update={update} stage={stage} custom={runCustom} relicId={relicId} summonAt={summonAt} auto={summonPick == null && bestAt != null} bw={bw} />)}
      {/* 카드마다 길던 설명은 여기 한 곳에 접어 둠 */}
      <Fold title="계산 방법 · 가정">
        <div className="stack hint">
          <p>모두 위에서 고른 보스·동료 소환 시점 그대로 시뮬해요. 소환 시점이 자동 추천이면 조합마다 다시 찾아요.</p>
          <p>스킬: 지금 순서와 같은 스킬을 다르게 늘어놓은 순서에서 출발해 한 수씩 바꿔 가며 찾아요. 누를 때마다 이어서 더 찾아요.</p>
          <p>유물: 지금 세트에서 한 개씩 넣기·바꾸기로 오르는 동안 반복 (조합이 적으면 전부 비교). 콘텐츠 전용 유물은 잠재만.</p>
          <p>동료: 서브는 하나씩 붙여 가며, 메인은 보유 동료마다 소환까지 시뮬, 마지막에 서브 한 칸씩 바꿔 봐요. 서브 칸 수 = 동료 탭의 개방 서브 칸.</p>
          <p>적용해도 적어 둔 스탯은 그대로 두고 낀 유물·동료 몫만 바꿔 계산해요. 게임에서 바꾼 뒤 스탯창을 다시 적으면 더 정확해요.</p>
          <p>{job === DEFAULT_JOB ? '아직 안 넣은 것: 보스 공격(생존), 성배·낡은 오르골. 가정: 데미지 지연 합산, 파이널 어택 30% 기대값, 럭키 다이스 평균, 확률 받는 피해 증가는 평균 중첩, 챕터 보스는 CC 면역이라 기절·상태이상 데미지 없음.'
            : '아직 안 넣은 것: 보스 공격(생존), 버프 지속시간 증가, 성배·낡은 오르골. 가정: 발동 확률은 기대값(무작위로 하나 고르는 작업은 비율대로 돌아가며), 스탯창은 전투 밖 상태(타이머·발동 버프 꺼짐), HP·MP 가득, 확률 받는 피해 증가는 평균 중첩, 챕터 보스는 CC 면역.'}</p>
        </div>
      </Fold>

      </div>
      <div className="stack" style={view === '분석' ? { minHeight: '100vh' } : { display: 'none' }}>
      <Card title="스킬별 피해" sub={`공속 배율 ×${sim.rate.toFixed(2)}${Object.entries(sim.uptime).map(([k, v]) => ` · ${k} ${Math.round(v * 100)}%`).join('')}`}>
        <Bars items={sim.bySkill.filter(x => x.dmg > 0).map(x => ({ label: `${x.name}${x.casts ? ` ×${x.casts}` : ''}`, value: x.dmg / sim.total * 100 }))} />
      </Card>

      <Card title="타임라인">
        <div className="stack">
          <Fold title="초별 딜 (막대를 누르면 그 초의 스킬별 피해)"><DpsChart sim={sim} name={nameOf} /></Fold>
          <Fold title="스킬 시퀀스 · 버프/디버프 구간"><Sequence sim={sim} name={nameOf} base={BASE_ATTACKS} /></Fold>
        </div>
      </Card>
      {!custom && <BossPattern stage={stage} />}
      </div>
      </div>
    </div>
  )
}
