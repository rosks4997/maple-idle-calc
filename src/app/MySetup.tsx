// 내 세팅 한눈에: 스탯 프리셋·핵심 스탯·스킬·동료·유물·장비·어빌리티. PC는 왼쪽 열(App.tsx .side, 페이지와 같이 스크롤), 폰은 홈 카드(상세 접힘).
// 장비·유물은 눌러서 팝오버로 상세 (SetupDetail.tsx, 처음 누를 때 불러옴). 계산은 안 돌림 (전투력 식만). 배치: Codex 설계안 (슬롯 위치 유지 격자)
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import companionData from '../data/companions.json'
import relicData from '../data/relics.json'
import { powerText } from '../engine/growth/combatPower'
import { DEFAULT_JOB, jobData, statName } from '../engine/sim/jobData'
import { AB_META as AB, abilityGrade } from '../state/grades'
import type { Pick } from './SetupDetail'
import { activeId, findPreset, gearOf, MAX_RELIC_SLOTS, PARTS, selectStats, SKILL_SLOTS, SUB_COMPANION_SLOTS, type AbilityPreset, type CompanionPreset, type RelicPreset, type SkillPreset, type StatsData, type StoreData } from '../state/store'
import type { Go } from './navigation'
import { Button, Card, Select, Thumb, gradeStyle, useIcons } from './ui'
import { powerOf } from '../calc/worth'

const SetupDetail = lazy(() => import('./SetupDetail'))
const PotSums = lazy(() => import('./SetupDetail').then(m => ({ default: m.PotSums })))
const StatSync = lazy(() => import('../tabs/setup/StatSync')) // 장비 자료가 커서 따로
const COMPS = new Map((companionData as { id: string; name: string; grade: string }[]).map(c => [c.id, c]))
const RELIC = new Map((relicData as { id: string; name: string; grade: string }[]).map(r => [r.id, r]))
const GRADE = ['노말', '레어', '에픽', '유니크', '레전드리', '미스틱'] // Grade1~6 (어빌리티·장비 잠재 공통)
const gradeName = (g?: string) => GRADE[+(g ?? '').replace('Grade', '') - 1]


interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; go: Go
  /** 홈 카드(폰): 스킬~어빌리티 상세를 접어 둠 */
  compact?: boolean
  /** 홈(PC): 오른쪽 열 대신 본문에 크게 — 아이콘 키우고 묶음을 두 단으로 */
  wide?: boolean }

export default function MySetup({ store, update, go, compact = false, wide = false }: Props) {
  const icons = useIcons()
  const pop = useRef<HTMLDivElement>(null)
  const [pick, setPick] = useState<(Pick & { img?: string }) | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const open = (p: Pick & { img?: string }, el: HTMLElement) => { anchor.current = el; setPick(p); pop.current?.showPopover() }
  // 누른 아이콘 바로 아래(공간 없으면 위)에 띄움. 내용이 늦게 와 높이가 바뀌면 다시 맞춤, 페이지를 스크롤하면 닫음
  // 장비 테두리 = 장비 자체 등급 (동료·유물처럼). 잠재·에디셔널은 오른쪽 아래 점. 장비 자료는 StatSync가 이미 불러오는 청크라 추가 비용 없음
  const [itemGrade, setItemGrade] = useState<Map<number, string>>()
  useEffect(() => { import('../data/gear-options.json').then(({ default: g }) => setItemGrade(new Map(g.items.map(i => [i.id, (g.grades as Record<string, string>)[i.grade].replace('+', '')])))) }, [])
  useLayoutEffect(() => {
    const d = pop.current, a = anchor.current
    if (!pick || !d || !a) return
    const place = () => {
      const r = a.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight
      d.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8))}px`
      d.style.top = `${r.bottom + 6 + h <= innerHeight ? r.bottom + 6 : Math.max(8, r.top - 6 - h)}px`
    }
    place()
    const ro = new ResizeObserver(place); ro.observe(d)
    const close = () => d.hidePopover()
    addEventListener('scroll', close); addEventListener('resize', close)
    return () => { ro.disconnect(); removeEventListener('scroll', close); removeEventListener('resize', close) }
  }, [pick])

  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats'))
  const s = stats.data
  const D = jobData(store.profile.job ?? DEFAULT_JOB)
  const skill = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill'))
  const comp = findPreset<CompanionPreset>(store, 'companion', activeId(store, 'companion'))
  const relic = findPreset<RelicPreset>(store, 'relic', activeId(store, 'relic'))
  const ab = findPreset<AbilityPreset>(store, 'ability', activeId(store, 'ability'))
  const gearP = findPreset(store, 'gear', activeId(store, 'gear'))
  const gear = gearOf(store, gearP.id)
  // 빈 칸도 자리 유지 (장착 순서가 실제 세팅과 같게)
  const slots = Array.from({ length: SKILL_SLOTS }, (_, i) => skill.data.slots?.[i] ?? null)
  const team = [comp.data.main, ...Array.from({ length: SUB_COMPANION_SLOTS }, (_, i) => comp.data.subs[i] ?? null)]
  const relics = Array.from({ length: MAX_RELIC_SLOTS }, (_, i) => relic.data.equipped[i] ?? null)
  const lines = ab.data.lines.slice(0, store.ability?.slots ?? ab.data.lines.length).filter(l => l != null) // 연 칸만 (Ability.tsx)
  const mpOn = !!s.mp && !s.mp.off
  const notes = [!mpOn && 'MP 무한', !s.guild && '길드 스킬 미입력', !slots.some(Boolean) && '스킬 0개'].filter(Boolean)
  const { power, shown } = s.attack ? powerOf(store, s) : { power: 0, shown: false }
  const metrics = [['보스뎀', s.bossDamage, '보스 데미지'], ['최종뎀', s.finalDamage, '최종 데미지'], ['크확', s.critChance, '크리티컬 확률'],
    ['크뎀', s.critDamage, '크리티컬 데미지'], ['방관', s.piercePower, '방어 관통'], ['공속', s.attackSpeed, '공격 속도'],
    // 홈(PC) 크게 볼 때만: 나머지 딜 스탯
    ...(wide ? [['데미지', s.damage, '데미지'], ['데증', s.damageAmp, '데미지 증폭'], ['스킬뎀', s.skillDamage, '스킬 데미지'],
      ['최소', s.minDamageRatio, '최소 데미지 배율'], ['최대', s.maxDamageRatio, '최대 데미지 배율'], ['쿨감', s.coolPct ?? 0, '재사용 대기시간 감소']] as const : [])] as const

  // 묶음: 제목(누르면 그 입력 화면) + 내용
  const sec = (title: string, to: Parameters<Go>[0], name: string, body: ReactNode) => <section className="setup-sec">
    <h3><button type="button" className="setup-head" onClick={() => go(to)} title={`${title} 설정 · ${name}`} aria-label={`${title} 설정으로 이동, 현재 프리셋 ${name}`}>
      <b>{title}</b><small>{name}</small><span aria-hidden="true">›</span></button></h3>
    {body}
  </section>
  const Fold = wide ? 'div' : 'details'
  const z = (n: number) => wide ? Math.round(n * 1.3) : n
  const none = <small className="hint">없음</small>
  const empty = (label: string, i: number) => <span key={i} className="setup-empty" role="img" aria-label={label} title={label} />

  return (
    <div className={wide ? 'setup wide' : 'setup'}>
      {/* 장비·어빌·용사의 힘을 바꾸면 여기서 바로 스탯 반영 (캐릭터 탭까지 안 가도 되게, 사용자 요청) */}
      <Suspense fallback={null}><StatSync store={store} update={update} presetId={stats.id} onlyPending /></Suspense>
      <Card title={`${D.name} Lv.${store.profile.level}`} sub={`챕터 ${store.profile.chapter}-${store.profile.stage ?? 1}`}
        actions={<Button size="sm" variant="ghost" aria-label="캐릭터 정보 고치기" onClick={() => go('캐릭터')}>고치기</Button>}>
        <div className="setup-body">
          <Select value={stats.id} aria-label="스탯 프리셋" onChange={e => update(d => selectStats(d, e.target.value))}>
            {store.presets.stats.map(p => <option key={p.id} value={p.id}>{p.name} 스탯</option>)}
          </Select>
          {!s.attack ? <Button variant="primary" onClick={() => go('캐릭터')}>스탯 입력하기</Button> : <>
            <div className="setup-primary">
              <div className="stat hero"><span>전투력{shown ? '' : ' (계산)'}</span><b>{powerText(power)}</b></div>
              <div className="stat"><span>공격력</span><b>{powerText(s.attack)}</b></div>
              {wide && <div className="stat"><span>{statName(D.main)}</span><b>{s.mainStat.toLocaleString()}{s.mainStatPct ? <small className="hint"> +{s.mainStatPct}%</small> : null}</b></div>}
            </div>
            <div className="setup-metrics">
              {metrics.map(([k, v, full]) => <div className="kv" key={k}><span title={full}>{k}</span><b>{v}%</b></div>)}
            </div>
            {notes.length > 0 && <small className="hint setup-notes">{notes.join(' · ')}</small>}
          </>}

          <Fold className="setup-details" {...(wide ? {} : { open: !compact })}>{/* wide: details는 grid가 안 먹어 div로 */}
            {!wide && <summary className="fold">세팅 상세</summary>}
            {sec('스킬', '스킬', skill.name, slots.some(Boolean) ? <div className="setup-skills">{[0, 6].map(at => /* 1-1~1-6 왼쪽, 2-1~2-6 오른쪽 (게임 프리셋 두 줄) */
              <div key={at} className="setup-icons setup-skillset">{slots.slice(at, at + 6).map((x, k) => {
                const i = at + k, label = `스킬 ${Math.floor(i / 6) + 1}-${i % 6 + 1} · ${x ? D.skills[x.id]?.name ?? x.id : '빈 칸'}`
                return x ? <span key={i} role="img" aria-label={label} title={label}><Thumb src={icons?.skills[x.id]} pixel size={z(36)} /></span> : empty(label, i)
              })}</div>)}</div> : none)}
            {sec('동료', '동료', comp.name, team.some(Boolean) ? <div className="setup-icons setup-companions">{team.map((id, i) => {
              const c = id ? COMPS.get(id) : undefined
              const lv = id ? store.inventory.companions[id] : undefined
              const label = `${i === 0 ? '메인' : `서브 ${i}`} · ${c?.name ?? id ?? '빈 칸'}${lv ? ` Lv.${lv}` : ''}`
              return id ? <span key={i} role="img" aria-label={label} title={label} >
                <Thumb src={icons?.companions[id]} grade={c?.grade} pixel size={z(i === 0 ? 52 : 40)} />{(lv != null || i === 0) && <i className={i === 0 ? 'setup-cap setup-main' : 'setup-cap'} aria-hidden="true">{i === 0 ? `메인${lv != null ? ` · Lv${lv}` : ''}` : `Lv${lv}`}</i>}</span> : empty(label, i)
            })}</div> : none)}
            {sec('유물', '유물', relic.name, relics.some(Boolean) ? <div className="setup-icons setup-relics">{relics.map((id, i) => {
              if (!id) return empty(`유물 ${i + 1} · 빈 칸`, i)
              const r = RELIC.get(id), img = icons?.relics[id], aw = store.inventory.relics[id]?.awakening ?? 0
              return <button type="button" key={i} title={`${r?.name ?? id} ★${aw}`} aria-label={`${r?.name ?? id} 각성 ${aw} 유물 상세 보기`} onClick={e => open({ kind: 'relic', id, img }, e.currentTarget)}>
                <Thumb src={img} grade={r?.grade} pixel size={z(40)} /><i className="setup-cap" aria-hidden="true">★{aw}</i></button>
            })}</div> : none)}
            {sec('장비', '장비', gearP.name, <div className="setup-icons setup-gear">{PARTS.map(([part, name]) => {
              const it = gear[part]?.item, img = (it && icons?.gear[it]) || icons?.parts[part]
              const pot = gradeName(store.gear?.[part]?.pot?.grade), add = gradeName(store.gear?.[part]?.add?.grade)
              const label = `${name}${pot ? ` · 잠재 ${pot}` : ''}${add ? ` · 에디셔널 ${add}` : ''}`
              return <button type="button" key={part} title={label} aria-label={`${label} 장비 상세 보기`} onClick={e => open({ kind: 'gear', part, name, img }, e.currentTarget)}>
                <Thumb src={img} grade={it ? itemGrade?.get(it) : undefined} pixel size={z(40)} />
                {pot && <i className="setup-dot pot" style={gradeStyle(pot)} aria-hidden="true" />}{add && <i className="setup-dot" style={gradeStyle(add)} aria-hidden="true" />}</button>
            })}</div>)}
            {sec('어빌리티', '어빌리티', ab.name, lines.length ? <div className="setup-abilities">{lines.map((l, i) => {
              const meta = AB[l.key], g = gradeName(abilityGrade(l)) // 등급 없는 예전 기록은 수치로 추정 (Ability.tsx와 같음)
              return <div className="kv" key={i}>
                <span><i className="setup-grade" style={g ? gradeStyle(g) : undefined} aria-hidden="true" />{meta?.name ?? l.key}</span>
                {g && <small className="setup-grade-name">{g}</small>}
                <b>{l.value}{meta?.suffix ?? ''}</b>
              </div>
            })}</div> : none)}
            {wide && <section className="setup-sec pot-sums"><Suspense fallback={null}><PotSums store={store} relics={relics} /></Suspense></section>}
          </Fold>
        </div>
        {/* 팝오버 (브라우저 popover: 바깥 누르거나 Esc면 닫힘) */}
        <div ref={pop} popover="auto" className="gear-pop setup-pop" onToggle={e => { if ((e as unknown as ToggleEvent).newState === 'closed') setPick(null) }}>
          {pick && <Suspense fallback={<small className="hint">불러오는 중…</small>}><SetupDetail store={store} pick={pick} img={pick.img} /></Suspense>}
        </div>
      </Card>
    </div>
  )
}
