import { Suspense, lazy, useState } from 'react'
import { DEFAULT_STATS, type Stats } from '../../engine/sim/damage'
import PresetBar from '../../app/PresetBar'
import { activeId, findPreset, selectStats, switchJob, type CompanionPreset, type PresetKind, type StatsData, type StoreData } from '../../state/store'
import { Button, Card, Check, Field, Fold, NumberInput, Select, Sheet } from '../../app/ui'
import { MP_REGEN_BASE, potionAmount } from '../../engine/sim/sim'
import { GUILD_OFF, autoSkillBonus, equippedRelics, powerOf } from '../../calc/worth'
import { powerText, type PowerExtra } from '../../engine/growth/combatPower'
import { DEFAULT_JOB, JOB_LIST, VERIFIED, jobData, ownerOf, statName } from '../../engine/sim/jobData'

/** part: 단계별 입력(Guide)에서 '내 정보'만 / 스탯 프리셋만 따로 보여 줄 때 */
interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; goBoss?: () => void; part?: 'profile' | 'stats' }

const AiImport = lazy(() => import('./AiImport'))
const StatSync = lazy(() => import('./StatSync')) // 장비·어빌리티 자료가 커서 따로 불러옴
// 전투력용 능력치. 이 중 버프·동료 지속, 재사용 대기 감소, 회피, 최대 MP는 보스 시뮬에도 씀 (calc/worth.ts)
const POWER: [keyof PowerExtra, string][] = [
  ['maxHp', '최대 HP'], ['defense', '방어력'], ['avoid', '회피'], ['statDamage', '스탯 비례 데미지 %'],
  ['critResist', '크리티컬 저항 %'], ['damageTaken', '받는 피해 감소 %'], ['buffDuration', '버프 지속시간 %'], ['summonDuration', '동료 소환 지속시간 %'],
  ['coolSec', '재사용 대기 감소 (초)'], ['coolPct', '재사용 대기 감소 %'], ['targets', '기본 공격 대상 수 +'], ['debuffResist', '디버프 내성'], ['debuffIgnore', '디버프 내성 무시'], ['shown', '게임 전투력 (억 단위)'],
]
const LINKS: [PresetKind, string][] = [['companion', '동료'], ['relic', '유물'], ['gear', '장비'], ['ability', '어빌리티'], ['skill', '스킬']]

const GROUPS: [string, [keyof Stats, string][]][] = [
  ['공격력 · 스탯', [
    ['attack', '공격력'], ['attackFlat', '공격력 상세 +'], ['attackPct', '공격력 상세 %'],
    ['mainStat', 'STR'], ['mainStatPct', 'STR 상세 %'], ['subStat', 'DEX'],
  ]],
  ['데미지', [
    ['damage', '데미지 %'], ['damageAmp', '데미지 증폭 %'], ['finalDamage', '최종 데미지 %'],
    ['bossDamage', '보스 데미지 %'], ['normalDamage', '일반 몬스터 %'], ['skillDamage', '스킬 데미지 %'],
    ['baseAttackDamage', '기본 공격 %'], ['statusDamage', '상태이상 %'],
  ]],
  ['치명 · 배율', [
    ['critChance', '크리티컬 확률 %'], ['critDamage', '크리티컬 데미지 %'],
    ['minDamageRatio', '최소 배율 %'], ['maxDamageRatio', '최대 배율 %'],
  ]],
  ['기타', [['piercePower', '방어 관통 %'], ['attackSpeed', '공격 속도 %'], ['accuracy', '명중']]],
]

// AI 입력 키 = 칸 이름. power.* = 전투력용 능력치
const HINT: Partial<Record<string, string>> = {
  attackFlat: '공격력 ⓘ 상세의 + 수치', attackPct: '공격력 ⓘ 상세의 % 수치', mainStatPct: 'STR ⓘ 상세의 % 수치',
  'power.shown': '전투력 표기 그대로, 예: "1151조 2810억"',
}
const AI_FIELDS = [
  ...GROUPS.flatMap(([, f]) => f.map(([key, label]) => ({ key, label, hint: HINT[key] }))),
  ...POWER.map(([key, label]) => ({ key: `power.${key}`, label, hint: HINT[`power.${key}`] })),
]


export default function Character({ store, update, goBoss, part }: Props) {
  // 고른 스탯 프리셋은 저장해서 동료·유물·장비·주문서 탭이 같은 세트로 열리게 함
  const presetId = activeId(store, 'stats')
  const setPresetId = (id: string) => update(d => selectStats(d, id)) // 보스 탭에서 보던 콘텐츠의 프리셋으로도 기억
  const { profile } = store

  const [aiOpen, setAiOpen] = useState(false)
  const preset = findPreset<Stats>(store, 'stats', presetId)
  const stats = preset.data
  // 안 적었으면 자동값(장비 잠재 모든 스킬)을 보여 주고, 한 칸만 고쳐도 나머지는 그 값에서 시작
  const skillBonus = (stats as StatsData).skillBonus ?? autoSkillBonus(store)
  const setStats = (fn: (s: Stats) => void) => {
    // 스탯을 고치면 = 지금 연결 유물을 낀 스탯창 (그 유물을 기억해 둠: 나중에 유물 프리셋을 바꿔 봐도 스탯창 몫은 이걸로 뺌)
    update(d => { const p = findPreset<StatsData>(d, 'stats', preset.id); fn(p.data); p.data.relicsAt = equippedRelics(d, p.links?.relic ?? ''); const c = findPreset<CompanionPreset>(d, 'companion', p.links?.companion ?? '').data; p.data.teamAt = [c.main, ...c.subs].filter((x): x is string => !!x) })
    // 기준이 없으면 직접 적은 스탯 = 지금 세팅의 스탯창 → 그때 기록을 기준으로 저장 (안 그러면 나중에 세팅을 바꾼 뒤 기준이 잡혀 차이가 안 보임)
    if (!preset.basis) void import('./StatSync').then(m => update(d => { const p = findPreset(d, 'stats', preset.id); p.basis ??= m.collect(d, p.id) }))
  }

  // 직업 주·부스탯 이름 (표의 STR·DEX 자리)
  const D = jobData(profile.job)
  const L = (t: string) => t.replace(/STR|DEX/g, m => statName(m === 'STR' ? D.main : D.sub))
  const aiFields = AI_FIELDS.map(f => ({ ...f, label: L(f.label), hint: f.hint && L(f.hint) }))

  const extra = (stats as StatsData).power ?? {}
  const mp = (stats as StatsData).mp
  // 값을 넣으면 MP 반영도 켜짐 (최대 MP는 전투력 칸이라 반영 여부와 무관)
  const setMp = (fn: (m: NonNullable<StatsData['mp']>, s: StatsData) => void) => update(d => {
    const s = findPreset<StatsData>(d, 'stats', preset.id).data
    if (s.mp) fn(s.mp, s); else { const m = {}; fn(m, s); if (Object.keys(m).length) s.mp = m }
  })
  const masteryLv = profile.masteryLv ?? profile.level
  // 스탯창 값에서 실행 효과를 빼서 계산 (게임과 ~1%). 게임 전투력을 넣으면 그 값 기준
  const { calc, power, real } = powerOf(store, stats as StatsData, preset.links?.relic ?? store.presets.relic[0].id)
  const setProfile = (key: 'level' | 'chapter' | 'stage', v: number) => update(d => { d.profile[key] = Math.max(1, Math.round(v)) })

  return (
    <>
      {part !== 'stats' && <Card title="내 정보" sub="직업·레벨·진행 스테이지. 주문서·여정·보스 기본값에 사용">
        <div className="stack">
          <Field label="직업">
            <Select value={profile.job ?? DEFAULT_JOB} onChange={e => update(d => switchJob(d, e.target.value, ownerOf, d.profile.job ?? DEFAULT_JOB))}>
              {JOB_LIST.map(j => <option key={j.job} value={j.job}>{j.name}{VERIFIED.has(j.job) ? '' : ' (검증 전)'}</option>)}
            </Select>
          </Field>
          <div className="grid g3">
            <Field label="레벨"><NumberInput min={1} value={profile.level} onValue={v => setProfile('level', v)} /></Field>
            <Field label="챕터"><NumberInput min={1} max={50} value={profile.chapter} onValue={v => setProfile('chapter', v)} /></Field>
            <Field label="스테이지"><NumberInput min={1} value={profile.stage} onValue={v => setProfile('stage', v)} /></Field>
          </div>
        </div>
      </Card>}

      {part !== 'profile' && <>
      {/* 맨 아래에 있으면 안 보여서 스탯 위에. 바뀐 세팅이 있을 때만 나옴 */}
      <Suspense fallback={null}><StatSync store={store} update={update} presetId={preset.id} /></Suspense>
      <Card title="스탯 프리셋" sub={L('스탯창 값 그대로. 공격력·STR은 ⓘ 상세의 + / % 값도 넣어야 정확해요. 위 묶음만 넣어도 보스 결과가 나와요.')}
        actions={<div className="row">
          <Button size="sm" onClick={() => setAiOpen(true)}>AI로 입력</Button>
          <Button size="sm" variant="ghost" onClick={() => confirm(`'${preset.name}' 스탯을 모두 0(기본값)으로 지울까요?`) && update(d => { Object.assign(findPreset<Stats>(d, 'stats', preset.id).data, DEFAULT_STATS) }, '스탯을 초기화했어요')}>초기화</Button>
        </div>}>
        <div className="stack">
          <PresetBar kind="stats" store={store} selected={preset} onSelect={setPresetId} update={update} />
          {!part && <Fold title={`연결된 세팅 · ${LINKS.map(([k, label]) => `${label} ${findPreset(store, k, preset.links?.[k] ?? '').name}`).join(' · ')}`}>
          <div className="grid">
            {LINKS.map(([k, label]) => (
              <Field key={k} label={`${label} 프리셋`}>
                <Select value={preset.links?.[k] ?? ''} onChange={e => update(d => {
                  const p = findPreset(d, 'stats', preset.id)
                  p.links = { ...p.links, [k]: e.target.value || undefined }
                })}>
                  <option value="">첫 프리셋</option>
                  {store.presets[k].map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
            ))}
          </div>
          <p className="hint">이 스탯을 낼 때 끼운 세트. 각 탭이 이 프리셋으로 열려요.{(stats as StatsData).relicsAt && <> 스탯을 적을 때 낀 유물: {(stats as StatsData).relicsAt!.join(' · ') || '없음'} (스탯을 고치면 지금 연결 유물로 바뀜)</>}</p>
          </Fold>}
          {GROUPS.map(([title, fields], gi) => (
            <Fold key={title} title={title} open={gi === 0}>
              <div className="grid">
                {fields.map(([key, label]) => (
                  <Field key={key} label={L(label)}>
                    <NumberInput value={stats[key] ?? 0} onValue={v => setStats(s => { s[key] = v })} />
                  </Field>
                ))}
              </div>
            </Fold>
          ))}
          {goBoss && <Button variant="primary" onClick={goBoss}>이 스탯으로 보스 결과 보기</Button>}
          <Fold title={`전투력 ${powerText(power)} · 실투력 ${powerText(real)}`}>
            <div className="stack">
              <div className="grid">
                {POWER.map(([key, label]) => (
                  <Field key={key} label={label}>
                    <NumberInput value={extra[key] ?? (key === 'maxMp' ? 500 : 0)} onValue={v => update(d => {
                      const s = findPreset<StatsData>(d, 'stats', preset.id).data; (s.power ??= {})[key] = v
                    })} />
                  </Field>
                ))}
              </div>
              <small className="hint">
                위 스탯과 이 칸을 스탯창 그대로 넣으면 자동 계산해요. 스탯창엔 직업 패시브·마스터리 실행 효과·고대의 책·헬레나의 장갑 효과가 섞여 있어 그만큼 빼고 공식에 넣어요 (마스터리 {masteryLv}레벨까지 습득, 게임과 약 1% 차이).
                럭키 다이스 같은 발동 버프가 켜져 있을 때 옮긴 스탯이면 조금 높게 나와요. '게임 전투력' 칸을 넣으면 그 값을 써요{extra.shown ? ` (계산값 ${powerText(calc)}, 게임 대비 ${((calc / power - 1) * 100).toFixed(1)}%)` : ''}. 
                실투력 = 같은 식에서 HP·방어력·MP·회피·크리 저항·일반 몬스터 데미지·받는 피해 감소·디버프 내성·대상 수를 뺀 값 (보스 딜에 상관있는 것만).
                버프 지속시간·동료 소환 지속시간·재사용 대기 감소·회피(보스 공격 피하기)·최대 MP는 보스 시뮬에도 들어가요.
              </small>
            </div>
          </Fold>
          <Fold title={`MP · 물약 (보스 시뮬 ${mp && !mp.off ? '반영' : '무한'})`}>
            <div className="stack">
              <Check checked={!!mp && !mp.off} onChange={v => update(d => { const s = findPreset<StatsData>(d, 'stats', preset.id).data; (s.mp ??= {}).off = !v || undefined })}>
                보스 시뮬에 MP 반영 (모자라면 자동 스킬은 건너뛰고, 훅 봄버 같은 기본 공격은 MP가 찰 때까지 멈춤)
              </Check>
              <div className="grid">
                <Field label="최대 MP"><NumberInput min={1} value={extra.maxMp ?? 500} onValue={v => setMp((_, s) => { (s.power ??= {}).maxMp = Math.max(1, v) })} /></Field>
                <Field label="초당 MP 회복"><NumberInput min={0} value={mp?.regen ?? MP_REGEN_BASE} onValue={v => setMp(m => { m.regen = Math.max(0, v) })} /></Field>
                <Field label="MP 물약 레벨"><NumberInput min={1} max={30} value={mp?.potionLv ?? 1} onValue={v => setMp(m => { m.potionLv = Math.min(30, Math.max(1, Math.round(v))) })} /></Field>
                <Field label="물약 강화 단계"><NumberInput min={0} max={9} value={mp?.potionStep ?? 0} onValue={v => setMp(m => { m.potionStep = Math.min(9, Math.max(0, Math.round(v))) })} /></Field>
                <Field label="자동 사용 (MP % 미만)"><NumberInput min={0} max={100} value={mp?.auto ?? 80} onValue={v => setMp(m => { m.auto = Math.min(100, Math.max(0, v)) })} /></Field>
              </div>
              <small className="hint">MP·회복은 스탯창 값 (기본 회복 초당 {MP_REGEN_BASE}). 물약 1회 {potionAmount(mp?.potionLv ?? 1, mp?.potionStep ?? 0).toLocaleString()} 회복 · 쿨 12초.</small>
            </div>
          </Fold>
          <Fold title={`길드 스킬 (일반 사냥 ↔ 챕터 보스${GUILD_OFF.some(g => (stats as StatsData).guild?.[g.key]) ? '' : ' · 미입력'})`}>
            <div className="stack">
              <div className="grid">
                {GUILD_OFF.map(g => (
                  <Field key={g.key} label={`${g.name} (Lv)`}>
                    <NumberInput min={0} max={g.values.length} value={(stats as StatsData).guild?.[g.key] ?? 0} onValue={v => update(d => {
                      const s = findPreset<StatsData>(d, 'stats', preset.id).data; (s.guild ??= {})[g.key] = Math.min(g.values.length, Math.max(0, Math.round(v)))
                    })} />
                  </Field>
                ))}
              </div>
              <small className="hint">스탯창엔 일반 사냥 길드 스킬만 들어 있어서, 보스 시뮬에선 빼고 챕터 보스용을 더해요. 레벨별 {GUILD_OFF.map(g => `${g.name} ${g.values.join('/')}%`).join(' · ')}</small>
            </div>
          </Fold>
          <Fold title="스킬 레벨 (추가분)">
            <div className="grid g3">
              {['1차', '2차', '3차', '4차', '모든 스킬'].map((l, i) => (
                <Field key={l} label={`${l} +`}>
                  <NumberInput min={0} value={skillBonus[i] ?? 0} onValue={v => update(d => {
                    const s = findPreset<StatsData>(d, 'stats', preset.id).data
                    s.skillBonus = Array.from({ length: 5 }, (_, j) => j === i ? Math.max(0, Math.round(v)) : skillBonus[j] ?? 0)
                  })} />
                </Field>
              ))}
            </div>
            <small className="hint">스탯창 스킬 레벨 칸 그대로 (장비 잠재 모든 스킬 포함). 보스전 시뮬에 써요.</small>
          </Fold>
        </div>
      </Card>
      <Sheet open={aiOpen} onClose={() => setAiOpen(false)} title={`AI로 스탯 입력 · ${preset.name}`}>
        <div className="stack">
            <Suspense fallback={null}>
              <AiImport fields={aiFields} money={['power.shown']}
                current={Object.fromEntries(aiFields.map(f => [f.key, f.key.startsWith('power.') ? extra[f.key.slice(6) as keyof PowerExtra] : stats[f.key as keyof Stats]]))}
                onApply={vals => setStats(st => {
                  const s = st as StatsData
                  for (const [k, v] of Object.entries(vals)) {
                    if (k.startsWith('power.')) (s.power ??= {})[k.slice(6) as keyof PowerExtra] = v
                    else s[k as keyof Stats] = v
                  }
                  setAiOpen(false)
                })} />
            </Suspense>
        </div>
      </Sheet>
      </>}
    </>
  )
}
