import companions from '../../data/companions.json'
import gearJson from '../../data/gear-options.json'
import heroAbility from '../../data/hero-ability.json'
import relics from '../../data/relics.json'
import { applyOption, type Stats } from '../../engine/sim/damage'
import { ABILITY_LINES, findPreset, gearOf, type AbilityPreset, type CompanionPreset, type StatsData, type StoreData } from '../../state/store'
import { useEffect } from 'react'
import { Button, Card } from '../../app/ui'
import { code, optionOf } from '../../engine/sim/statCode'
import { HP, disp as heroDisp, stageOf } from './HeroPower'
import { relicModel } from '../../engine/growth/relic'
import { statRelics } from '../../calc/worth'
const HPS = HP.stats

// 스탯 프리셋을 옮겨 적은 뒤 장비·잠재·어빌리티 기록이 바뀌면 그 차이만큼 스탯을 고침.
// 유물: 보유 효과 + (연결 유물을 낀 스탯창으로 적는 기본 설정이면) 연결된 유물의 잠재·고정 장착 효과. 유물 해제 상태로 적으면(relicsOff) 보유 효과만
type Meta = Record<string, { name: string; divisor: number; suffix: string }>
const G = gearJson as unknown as { stats: Meta; items: { id: number; main: number[] }[]; options: Record<string, { stat: string }> }
const HM = (heroAbility as unknown as { statMetadata: Meta }).statMetadata
const itemById = new Map(G.items.map(i => [i.id, i]))
const EXTRA: Meta = { AttackR: { name: '공격력%', divisor: 1, suffix: '%' }, StatusDamage: { name: '상태이상 데미지', divisor: 1, suffix: '%' } }
const meta = (stat: string) => G.stats[stat] ?? HM[stat] ?? EXTRA[stat] ?? HPS[stat]
type Comp = { id: string; equipped: { stat: string; unit: string; values: number[] }[]; owned: { stat: string; unit: string; values: number[] }[] }
const compById = new Map((companions as unknown as Comp[]).map(c => [c.id, c]))
const relicById = new Map((relics as unknown as { id: string; awakenings: { owned: string }[] }[]).map(r => [r.id, r]))
const label = (stat: string) => { const m = meta(stat); return m ? m.name + (stat.endsWith('R') && m.suffix === '%' && !m.name.endsWith('%') ? '%' : '') : stat }

/** 이 스탯 프리셋에 연결된 장비·어빌리티 + 슬롯 잠재의 스탯 합 ('출처|스탯' → 화면 수치) */
export function collect(store: StoreData, presetId: string): Record<string, number> {
  const preset = findPreset(store, 'stats', presetId)
  const out: Record<string, number> = {}
  const add = (src: string, stat: string, v: number) => { if (v) out[`${src}|${stat}`] = (out[`${src}|${stat}`] ?? 0) + v }
  for (const g of Object.values(store.gear ?? {})) for (const p of [g.pot, g.add]) for (const l of p?.lines ?? []) if (l) add('잠재', l.stat, l.value)
  for (const e of Object.values(gearOf(store, preset.links?.gear ?? ''))) {
    itemById.get(e.item!)?.main.forEach((oid, i) => add('장비', G.options[oid]?.stat, e.main?.[i] ?? 0))
    for (const l of e.sub ?? []) if (l) add('장비', l.stat, l.value) // 마법 부여 포함 값
  }
  // 동료: 장착(메인·서브) 효과 + 보유한 모든 동료의 보유 효과. 수치 = 레벨별 값
  const lv = store.inventory.companions
  const effect = (src: string, list: Comp['owned'], level: number) =>
    list.forEach(e => add(src, code(e.stat, e.unit), e.values[Math.min(level, e.values.length) - 1] ?? 0))
  // 장착 동료는 스탯창에 든 동료(스탯을 적을 때 낀 teamAt) 기준. 계산(worth.ts)도 이걸 빼고 연결 동료를 더하므로 같은 기준이어야 두 번 안 들어감
  const cp = findPreset<CompanionPreset>(store, 'companion', preset.links?.companion ?? '').data
  for (const id of (preset.data as StatsData).teamAt ?? [cp.main, ...cp.subs]) { const c = id ? compById.get(id) : undefined; if (c && lv[c.id]) effect('동료 장착', c.equipped, lv[c.id]) }
  for (const [id, level] of Object.entries(lv)) { const c = compById.get(id); if (c && level) effect('동료 보유', c.owned, level) }
  // 유물 보유 효과: '공격력 100 · 방어력 50' 같은 문구
  for (const [id, own] of Object.entries(store.inventory.relics)) {
    const r = relicById.get(id)
    const text = r?.awakenings[Math.min(own.awakening, r.awakenings.length - 1)]?.owned ?? ''
    for (const part of text.split(' · ')) {
      const m = part.match(/^(.+?) ([\d,.]+)(%?)$/)
      if (m) add('유물 보유', code(m[1], m[3]), +m[2].replace(/,/g, ''))
    }
  }
  // 유물 장착: 스탯을 연결된 유물을 낀 채로 적는 설정(기본)이면, 낀 유물의 잠재·고정 장착 효과도 출처로 (잠재를 바꾸면 차이만큼 반영).
  // ponytail: 크확→크뎀 같은 파생 장착 효과는 빠짐 (그런 유물의 각성을 바꾸면 스탯을 다시 적어야 정확)
  for (const id of statRelics(store, preset.data as StatsData, preset.links?.relic ?? '')) {
    const r = store.inventory.relics[id]
    for (const [k, v] of relicModel(id, r?.awakening ?? 0, true, r?.potentials).winCodes) add('유물 장착', k, v)
  }
  // 용사의 힘: 지금 단계 슬롯 수치 + 단계 보너스
  const st = stageOf(store)
  for (const sl of st.slots) add('용사의 힘', sl.stat, heroDisp(sl.stat, sl.baseRaw + sl.gainPerLevelRaw * Math.min(store.ability?.hero?.[sl.stat] ?? 0, sl.maxLevel)))
  for (const b of st.stageBonus) add('용사의 힘', b.stat, heroDisp(b.stat, b.valueRaw))
  const ab = findPreset<AbilityPreset>(store, 'ability', preset.links?.ability ?? '')
  for (const l of ab.data.lines.slice(0, store.ability?.slots ?? ABILITY_LINES)) if (l) add('어빌', l.key, l.value)
  return out
}

const NONLINEAR = new Set(['FinalDamage', 'AttackSpeed', 'PiercePower'])
/** 차이를 스탯에 더함. 계산기에 없는 스탯(HP·방어 등)은 건너뜀 */
export function applyDiff(s: Stats, diff: [string, number][], level: number): Stats {
  let n = s
  for (const [k, d] of diff) {
    const o = optionOf(k.split('|')[1], d, level, n.subStat)
    if (o) n = applyOption(n, o[0], o[1])
  }
  // 숫자 스탯만 반올림 (MP·전투력·스킬 추가 레벨 같은 객체·배열은 그대로)
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1000) / 1000 : v])) as unknown as Stats
}

/**
 * 최대 HP·MP (캐릭터 탭 '전투력 계산용' 값, MP는 보스 시뮬 MP에도 씀): 고정값은 % 배율 전에 더하고, %는 기록된 출처 % 합으로 배율만 바꿈.
 * 화면 값이 없으면(안 적음) 건너뜀. 일반 능력치 = (기본+고정 합)×(1+% 합), 최종 = 일반×(1+스킬 %) + 스킬 고정 (Codex 1.19.0 확인, docs/fox-feather-hp-mp.md).
 * 바이퍼는 최대 HP·MP 스킬 보정이 없어 이대로 맞음. ponytail: 팔라딘·히어로·다크나이트 등 스킬 %가 있는 직업은 그 %를 일반 %로 섞어 봐 조금 어긋남 → 직업 스킬 % 자료를 붙일 때 분리
 */
const POOLS = [['maxHp', 'MaxHp', 'MaxHpR'], ['maxMp', 'MaxMp', 'MaxMpR']] as const
const POOL_STATS = new Set<string>(POOLS.flatMap(([, f, p]) => [f, p]))
export function applyPools(s: StatsData, base: Record<string, number>, cur: Record<string, number>): StatsData {
  const sum = (o: Record<string, number>, stat: string) => Object.entries(o).reduce((t, [k, v]) => k.split('|')[1] === stat ? t + v : t, 0)
  const power = { ...s.power }
  for (const [key, flat, pct] of POOLS) {
    const v = power[key], df = sum(cur, flat) - sum(base, flat), r0 = sum(base, pct), r1 = sum(cur, pct)
    if (v == null || (!df && r0 === r1)) continue
    // 정보창은 소수점 이하 절사 (Codex 1.19.0, docs/fox-feather-hp-mp.md)
    power[key] = Math.trunc((v / (1 + r0 / 100) + df) * (1 + r1 / 100))
  }
  return { ...s, power }
}

/** 바뀐 게 없으면 안 보임 (캐릭터 탭 위에 둬서, 보일 때 = 할 일이 있을 때). onlyPending: 장비 탭처럼 다른 화면에 붙일 때 — 기준 없음 안내도 숨김 */
export default function StatSync({ store, update, presetId, onlyPending }: { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; presetId: string; onlyPending?: boolean }) {
  // 예전 동료 자료는 % 효과가 10배 작았음 → 그때 저장한 기준의 동료 % 값을 한 번만 10배로 (안 하면 차이로 잡혀 스탯이 잘못 바뀜)
  useEffect(() => {
    if (store.settings.companionFix) return
    const pct = new Set((companions as unknown as Comp[]).flatMap(c => [...c.equipped, ...c.owned]).filter(e => e.unit === '%').map(e => code(e.stat, e.unit)))
    update(d => {
      d.settings.companionFix = true
      for (const p of d.presets.stats) for (const k of Object.keys(p.basis ?? {}))
        if (/^동료 (장착|보유)\|/.test(k) && pct.has(k.split('|')[1])) p.basis![k] *= 10
    })
  }, [store.settings.companionFix]) // eslint-disable-line react-hooks/exhaustive-deps
  const preset = findPreset<Stats>(store, 'stats', presetId)
  const cur = collect(store, presetId)
  // 나중에 추가된 출처(동료·유물·용사의 힘)가 없는 예전 기준이면 그 출처는 지금 값을 기준으로 봄
  const NEW_SRC = ['동료 장착', '동료 보유', '유물 보유', '유물 장착', '용사의 힘']
  const src = (k: string) => k.split('|')[0]
  const has = new Set(Object.keys(preset.basis ?? {}).map(src))
  const base = preset.basis && { ...Object.fromEntries(Object.entries(cur).filter(([k]) => NEW_SRC.includes(src(k)) && !has.has(src(k)))), ...preset.basis }
  const save = (apply: boolean) => update(d => {
    const p = findPreset<Stats>(d, 'stats', presetId)
    // 곱연산·상한 스탯(최종뎀·공속·방관)은 차이가 아니라 '옛 합 빼기 → 새 합 더하기' (10%→20% 줄이 21%가 되던 것, A02)
    if (apply && base) p.data = applyPools(applyDiff(p.data, diff.flatMap(([k, dv]) => NONLINEAR.has(k.split('|')[1]) ? [[k, -(base[k] ?? 0)], [k, cur[k] ?? 0]] as [string, number][] : [[k, dv]]), d.profile.level), base, cur)
    p.basis = cur
  }, apply ? '스탯에 반영했어요' : '기준을 저장했어요')
  const diff = base ? [...new Set([...Object.keys(cur), ...Object.keys(base)])]
    .map(k => [k, (cur[k] ?? 0) - (base[k] ?? 0)] as [string, number]).filter(([, d]) => Math.abs(d) > 1e-9) : []

  if (base ? !diff.length : onlyPending) return null
  return (
    <Card title={onlyPending ? '스탯에 아직 반영 안 한 변경' : '세팅 변경 반영'} sub="스탯을 적은 뒤 장비·잠재 등이 바뀌면 그 차이만큼 스탯을 고쳐요">
      {!base ? <div className="stack">
        <p className="hint">아직 기준이 없어요. 지금 스탯이 지금 장비·어빌리티·동료·유물 기록과 맞으면 기준으로 저장하세요.</p>
        <Button onClick={() => save(false)}>지금 기록을 이 스탯의 기준으로 저장</Button>
      </div> : <div className="stack">
        {/* 출처별 태그 (한 줄씩 나열하면 카드가 길어지던 것). 계산 무관 스탯은 흐리게 */}
        {[...new Set(diff.map(([k]) => src(k)))].map(s => <div key={s} className="pot-sums">
          <h4>{s}</h4>
          <div className="pot-tags">{diff.filter(([k]) => src(k) === s).map(([k, d]) => {
            const stat = k.split('|')[1], known = !!optionOf(stat, 1, 1, 0) || POOL_STATS.has(stat)
            return <span key={k} className={known ? 'pot-tag' : 'pot-tag off'} title={known ? undefined : '계산 무관'}>
              {label(stat)} <b>{d > 0 ? '+' : ''}{+d.toFixed(3)}{meta(stat)?.suffix ?? ''}</b>
            </span>
          })}</div>
        </div>)}
        {/* 버튼 글은 짧게 (내 세팅 좁은 칸에서 두 줄로 커지던 것), 고르는 기준은 아래 설명으로 */}
        <div className="sync-acts">
          <Button variant="primary" onClick={() => save(true)}>스탯에 반영</Button>
          <Button onClick={() => save(false)}>기준만 갱신</Button>
        </div>
        {/* 이미 스탯창에 든 변경(기록만 늦게 고친 것)을 반영하면 두 번 들어감 (2026-12-15 어빌·용사의 힘 이중 반영) */}
        <p className="hint">스탯창이 아직 예전 값이면 <b>스탯에 반영</b>, 이미 들어 있으면(기록만 늦게 고침) <b>기준만 갱신</b> — 이때 반영하면 두 번 더해져요. 스킬 레벨 옵션은 반영 안 함</p>
      </div>}
    </Card>
  )
}
