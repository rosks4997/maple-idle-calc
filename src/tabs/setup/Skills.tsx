import { useMemo, useState } from 'react'
import { DEFAULT_JOB, jobData } from '../../engine/sim/jobData'
import { jobLevel } from '../../engine/sim/skillLevel'
import PresetBar from '../../app/PresetBar'
import { SKILL_SLOTS, activeId, findPreset, type SkillPreset, type SkillSlot, type StoreData } from '../../state/store'
import { Button, Card, Check, Field, NumberInput, Sheet, Thumb, useIcons } from '../../app/ui'
import { bossWorth } from '../../calc/worth'

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void }

// 바이퍼 액티브 스킬 (docs/viper/skills.md, 클라이언트 1.19.0). job 0 = 공통
export const ACTIVES: { id: number; name: string; job: number; note?: string }[] = [
  { id: 9000, name: '민첩한 몸놀림', job: 0, note: '버프' },
  { id: 111010, name: '써머솔트 킥', job: 1, note: '기본 공격 대체' },
  { id: 112010, name: '쇼크 웨이브', job: 2, note: '기본 공격 대체' },
  { id: 112020, name: '어드밴스드 대쉬', job: 2, note: '이동' },
  { id: 113010, name: '터닝 킥', job: 3, note: '기본 공격 대체' },
  { id: 113020, name: '스크류 펀치', job: 3 },
  { id: 113030, name: '서펜트 스톤', job: 3, note: '버프' },
  { id: 114010, name: '훅 봄버', job: 4, note: '기본 공격 대체' },
  { id: 114020, name: '피스트 인레이지', job: 4 },
  { id: 114030, name: '전함 노틸러스', job: 4 },
  { id: 114050, name: '윈드 부스터', job: 4, note: '버프' },
  { id: 114040, name: '바이퍼지션', job: 4, note: '버프' },
  { id: 114060, name: '타임 리프', job: 4, note: '쿨 감소' },
]
type Active = (typeof ACTIVES)[number]
const cache = new Map<string, Active[]>()
/** 직업 액티브 스킬 목록. 바이퍼는 위 표, 나머지는 자료(heroActiveIds) */
export function activesOf(job = DEFAULT_JOB): Active[] {
  if (job === DEFAULT_JOB) return ACTIVES
  let list = cache.get(job)
  if (!list) {
    const D = jobData(job)
    list = D.actives.map(id => {
      const s = D.skills[id]
      const note = D.base.includes(id) ? '기본 공격 대체' : !s?.dmg.length && s?.ops.some(o => o?.Type === 'ModStat' || o?.Type === 'ModStatR') ? '버프' : undefined
      return { id, name: s?.name ?? String(id), job: id === 9000 ? 0 : s?.step ?? 0, note }
    })
    cache.set(job, list)
  }
  return list
}

export default function Skills({ store, update }: Props) {
  const [presetId, setPresetId] = useState(() => activeId(store, 'skill'))
  const [slot, setSlot] = useState<number | null>(null)
  const icons = useIcons()
  const actives = activesOf(store.profile.job)
  const byId = new Map(actives.map(s => [s.id, s]))
  const baseNames = actives.filter(s => s.note === '기본 공격 대체').map(s => s.name).join('·')
  const preset = findPreset<SkillPreset>(store, 'skill', presetId)
  // 다른 직업 스킬이 남은 칸은 빈 칸으로 (예전 버전 자료)
  const slots = Array.from({ length: SKILL_SLOTS }, (_, i) => { const x = preset.data.slots?.[i]; return x && byId.has(x.id) ? x : null })
  const learned = (job: number) => job === 0 || jobLevel(store.profile.level, job) > 0
  const set = (fn: (s: (SkillSlot | null)[]) => void) => update(d => {
    const p = findPreset<SkillPreset>(d, 'skill', preset.id)
    p.data.slots = Array.from({ length: SKILL_SLOTS }, (_, i) => p.data.slots?.[i] ?? null)
    fn(p.data.slots)
  })
  // 같은 스킬은 한 칸에만: 다른 칸에 있으면 비움
  // 다른 칸에 있는 스킬을 고르면 두 칸을 맞바꿈 (자동 사용 설정도 스킬 따라감)
  const choose = (i: number, id: number | null) => set(s => {
    const j = id == null ? -1 : s.findIndex(x => x?.id === id)
    if (j >= 0) [s[i], s[j]] = [s[j], s[i]]
    else s[i] = id == null ? null : { id, auto: s[i]?.auto ?? true }
  })
  const cur = slot != null ? slots[slot] : null
  // 모달 열고 닫기(로컬 상태)마다 보스 시뮬을 다시 돌려 폰에서 1~2초 걸리던 것 → 저장 데이터가 바뀔 때만
  const bw = useMemo(() => bossWorth(store), [store])

  return (
    <>
      <Card title="스킬 프리셋" sub="1·2페이지 × 6칸, 앞 칸부터 쿨마다 사용">
        <div className="stack">
          <PresetBar kind="skill" store={store} selected={preset} onSelect={setPresetId} update={update} />
          {/* 1·2페이지를 한 번에, 1페이지 왼쪽·2페이지 오른쪽 (사용자 요청) */}
          <div className="skill-pages">
          {[0, 1].map(page => <div key={page} className="stack" style={{ gap: 'var(--sp-1)' }}>
          <small className="hint">{page + 1}페이지</small>
          <div className="tiles skill-tiles">
            {slots.slice(page * 6, page * 6 + 6).map((x, k) => {
              const i = page * 6 + k
              const s = x ? byId.get(x.id) : undefined
              return (
                <button key={i} className="tile" data-off={!s || undefined} onClick={() => setSlot(i)}>
                  <Thumb src={s ? icons?.skills[s.id] : undefined} pixel size={44} />
                  <span className="tile-name">{s?.name ?? `${k + 1}번 비어 있음`}</span>
                  {x && <span className="tile-tag">{x.auto ? '자동' : '수동'}</span>}
                </button>
              )
            })}
          </div>
          </div>)}
          </div>
          <p className="hint">딜·추천은 보스 탭에서. 패시브는 자동, 기본 공격 대체({baseNames})는 칸에 넣어야 적용.</p>
        </div>
      </Card>

      <Card title="스킬 강화 · 마스터리" sub="추가 스킬 레벨은 캐릭터 탭 스탯 프리셋에서">
        <div className="stack">
          <div className="grid">
            <Field label={`${bw.cur}차 스킬 강화 Lv`}><NumberInput min={0} value={store.profile.skillEnhance ?? bw.baseLevels[bw.cur - 1]}
              onValue={v => update(d => { d.profile.skillEnhance = Math.max(0, Math.round(v)) })} /></Field>
            <Field label="마스터리 연구 Lv"><NumberInput min={1} value={store.profile.masteryLv ?? store.profile.level}
              onValue={v => update(d => { d.profile.masteryLv = Math.max(1, Math.round(v)) })} /></Field>
          </div>
          <small className="hint">강화 Lv = 스킬 강화 화면 값 (비우면 추정). 마스터리는 이 레벨까지 다 연구로 봄.</small>
        </div>
      </Card>


      <Sheet open={slot != null} onClose={() => setSlot(null)} title={slot != null && `${Math.floor(slot / 6) + 1}페이지 ${slot % 6 + 1}번 칸`}>
        {slot != null && <div className="stack">
          {cur && <Check checked={cur.auto} onChange={v => set(s => { s[slot] = { ...cur, auto: v } })}>자동 사용</Check>}
          <div className="tiles">
            {actives.map(s => {
              const at = slots.findIndex(x => x?.id === s.id)
              return (
                <button key={s.id} className="tile" aria-pressed={cur?.id === s.id} data-off={!learned(s.job) || undefined}
                  onClick={() => { choose(slot, s.id); setSlot(null) }}>
                  <Thumb src={icons?.skills[s.id]} pixel size={40} />
                  <span className="tile-name">{s.name}</span>
                  {s.note && <small className="hint">{s.note}</small>}
                  {at >= 0 && at !== slot && <span className="tile-tag">{Math.floor(at / 6) + 1}-{at % 6 + 1}</span>}
                </button>
              )
            })}
          </div>
          <Button variant="ghost" onClick={() => { choose(slot, null); setSlot(null) }}>칸 비우기</Button>
          <small className="hint">다른 칸에 있는 스킬을 고르면 두 칸을 맞바꿔요. 흐린 스킬은 지금 레벨에서 아직 전직 전.</small>
        </div>}
      </Sheet>
    </>
  )
}
