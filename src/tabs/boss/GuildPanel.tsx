// 보스 탭 길드 콘텐츠: 토벌전 점수 / 현상수배 단계, 콘텐츠별 길드 스킬 입력 (src/engine/growth/guild.ts)
import { GUILD, GUILD_SKILLS, NOBLESSE, guildBossRun, orbText, wolfBest, wolfBestOrbs, type GuildKind } from '../../engine/growth/guild'
import { activeId, findPreset, type StatsData, type StoreData } from '../../state/store'
import { Field, Fold, NumberInput, Select } from '../../app/ui'
import { GUILD_OFF, type bossWorth } from '../../calc/worth'
import { big, pctOf } from './SimCharts'

type W = ReturnType<typeof bossWorth>
interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; bw: W; kind: GuildKind; level: number; setLevel: (v: number) => void }

export default function GuildPanel({ store, update, bw, kind, level, setLevel }: Props) {
  const sd = findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data
  const setG = (key: string, v: number) => update(d => { const s = findPreset<StatsData>(d, 'stats', activeId(d, 'stats')).data; (s.guild ??= {})[key] = Math.max(0, v) })
  const sim = bw.sim!
  const skills = GUILD_SKILLS.filter(g => g[2] === kind)
  const inputs = (
    <Fold title="길드 스킬 (이 콘텐츠)">
      <div className="stack">
        <div className="grid">
          {GUILD_OFF.filter(g => g.sign < 0).map(g => <Field key={g.key} label={`${g.name} (Lv, 빠짐)`}>
            <NumberInput min={0} max={g.values.length} value={sd.guild?.[g.key] ?? 0} onValue={v => setG(g.key, Math.min(g.values.length, Math.round(v)))} /></Field>)}
          {skills.map(([key, name, , , raw]) => <Field key={key} label={`${name} (Lv ~${raw.length})`}>
            <NumberInput min={0} max={raw.length} value={sd.guild?.[key] ?? 0} onValue={v => setG(key, Math.min(raw.length, Math.round(v)))} /></Field>)}
          {kind === 'boss' && <Field label="토벌전 다운 지속 (마스터리 62, Lv ~3)">
            <NumberInput min={0} max={3} value={sd.guild?.['mastery:62'] ?? 0} onValue={v => setG('mastery:62', Math.min(3, Math.round(v)))} /></Field>}
          {NOBLESSE.map(([key, name]) => <Field key={key} label={`${name} (빠짐)`}>
            <NumberInput min={0} value={sd.guild?.[key] ?? 0} onValue={v => setG(key, v)} /></Field>)}
        </div>
        <small className="hint">
          스탯창(일반 사냥)엔 일반 사냥 데미지 길드 스킬·노블레스가 들어 있고 이 콘텐츠 전용 길드 스킬은 없어요. 앞의 것은 빼고 뒤의 것은 더해요.
          노블레스는 스탯창에 보이는 % 그대로. 현상수배 동료 지속 길드 스킬은 아직 안 넣었어요.
        </small>
      </div>
    </Fold>
  )

  if (kind === 'boss') {
    const r = guildBossRun(sim, bw.stats, bw.curve, bw.stunAt)
    return <>
      <div className="notice ok" style={{ fontSize: '1.05rem' }}>
        <b>점수 {Math.floor(r.score).toLocaleString()}</b>
        <small> · 피해 {big(r.dealt)} · 보스 {r.deaths}번 처치 · 전투 {r.endMs / 1000}초 (기본 {GUILD.boss.timeMs / 1000}초 + 처치 연장)</small>
      </div>
      <small className="hint">부활마다 HP·방어↑, 처음 10번 5초 연장. 38·76초 다운(피해 ×1.5) 건다고 봄. 넘친 피해도 점수에 포함.</small>
      {inputs}
    </>
  }
  const best = wolfBest(sim, bw.stats, bw.curve)
  const v = wolfBestOrbs(sim, bw.stats, level, bw.curve)
  const [hp, def, eva] = GUILD.wolf.levels[level - 1]
  return <>
    <Field label="단계">
      <Select value={level} onChange={e => setLevel(+e.target.value)}>
        {GUILD.wolf.levels.map((_, i) => <option key={i} value={i + 1}>{i + 1}단계{(i + 1) % 5 === 0 ? ' (강화 늑대)' : ''}{i + 1 === best ? ' · 클리어 가능 최고' : ''}</option>)}
      </Select>
    </Field>
    <div className={v.kill != null ? 'notice ok' : 'notice'} style={{ fontSize: '1.05rem' }}>
      <b>{v.kill != null ? `클리어 · 약 ${Math.ceil(v.kill)}초` : `실패 · HP ${pctOf(1 - v.done)} 남음`}</b>
      <small> (제한 {GUILD.wolf.timeMs / 1000}초 · HP {big(hp)} · 방어 {def.toLocaleString()} · 회피 {eva})</small>
    </div>
    <small className="hint">추천 구슬 (2 · 37 · 72초): <b>{orbText(v.orbs)}</b></small>
    <small className="hint">
      클리어 가능 최고 단계: <b>{best || '없음'}</b>. 동료는 메인 → 서브 1 → 서브 2가 35초 간격으로 차례로 참전, 늑대는 동료에게 받는 피해 +100% (HP 50% 미만 +250%), HP 50% 미만이면 방어 ×2.5.
      구슬은 단계마다 8가지 조합을 다 비교해 가장 좋은 것으로: 기절 = 8초 다운(피해 ×3 / ×2 / ×1.5, 내 공격은 상태이상 데미지도), 동료 = 이후 소환되는 동료 피해 +100%씩.
      늑대 공격 피격(최종뎀 감소)은 안 넣음.
    </small>
    {inputs}
  </>
}
