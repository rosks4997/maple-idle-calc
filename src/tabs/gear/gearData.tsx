// 장비 탭 공용: 장비·잠재 자료, 표시, 잠재 편집기, 줄 가치·큐브 전망
import gearJson from '../../data/gear-options.json'
import { cubeOutlook, sumDist } from '../../engine/growth/potential'
import type { GearLine, GearPot } from '../../state/store'
import { Field, Select, gradeStyle } from '../../app/ui'

// 자료 구조·규칙: docs/gear-data.md
export interface Item { id: number; code: string; part: string; source: string; grade: string; tier: number; main: number[]; fixedSub: number[]; randomSub: number[]; countP: number[]; disableChange?: boolean }
interface PotOpt { stat: string; raw: number; p: number }
export const G = gearJson as unknown as {
  grades: Record<string, string>; tiers: string[]
  stats: Record<string, { name: string; divisor: number; suffix: string }>
  items: Item[]; options: Record<string, { stat: string }>
  changeCosts: Record<string, Record<string, { stones: number; meso: number }[]>>
  inscriptionByStat: Record<string, number[]>; inscriptions: { id: number; stat: string; valuesRaw: number[] }[]
  potential: {
    byPart: Record<string, Record<string, PotOpt[][]>>
    upgrade: Record<'normal' | 'additional', Record<string, Record<string, { next: string | null; p: number; count: number | null; cost: Record<string, number> }>>>
  }
}
export const GEAR_GRADES = Object.keys(G.grades)
// 잠재 등급 Grade1~6 = 노말~미스틱 (장비 등급의 + 단계는 잠재에 없음)
export const POT_NAME: Record<string, string> = { Grade1: '노말', Grade2: '레어', Grade3: '에픽', Grade4: '유니크', Grade5: '레전드리', Grade6: '미스틱' }
export const SLOTS = 10 // 주문서 칸
export const show = (stat: string, v: number) => `${+v.toFixed(3)}${G.stats[stat]?.suffix ?? ''}`
// STR과 STR% 처럼 이름이 같은 고정·비율 스탯 구분
export const label = (stat: string) => { const s = G.stats[stat]; return s ? s.name + (stat.endsWith('R') && s.suffix === '%' && !s.name.endsWith('%') ? '%' : '') : stat }
export const disp = (stat: string, raw: number) => raw / (G.stats[stat]?.divisor ?? 1)
export const optStat = (id: number) => G.options[id]?.stat
export const itemById = new Map(G.items.map(i => [i.id, i]))
/** 등급·티어로 장비 고르기 (일반 장비 우선). 그 등급에 이 티어가 없으면 가장 가까운 티어 (포켓·귀고리 레전드리는 3·2티어부터) */
export function itemAt(part: string, grade: string, tier: number): Item | undefined {
  const all = G.items.filter(i => i.part === part && i.grade === grade)
  if (!all.length) return undefined
  const t = all.reduce((b, i) => Math.abs(i.tier - tier) < Math.abs(b - tier) ? i.tier : b, all[0].tier)
  const list = all.filter(i => i.tier === t)
  return list.find(i => i.source === '일반') ?? list[0]
}
export const ench = (stat: string) => [...new Set((G.inscriptionByStat[stat] ?? [])
  .flatMap(id => G.inscriptions.find(x => x.id === id)?.valuesRaw ?? []).map(r => disp(stat, r)))].sort((a, b) => a - b)
export const colorOf = (grade?: string) => grade ? gradeStyle(G.grades[grade].replace('+', '')) : undefined
/**
 * 사냥 비중 w만큼 일반 몬스터 상대 가치를 섞음: 일반 몹에겐 일몬뎀이 보뎀 자리, 보뎀은 0.
 * ponytail: 나머지 스탯은 보스전과 같은 가치로 봄 (사냥 시뮬 없음). pu에 AttackPowerToBoss가 있어야 함
 */
export function withHunt(pu: Map<string, number>, w: number) {
  const boss = pu.get('AttackPowerToBoss') ?? 0
  const hunt = (st: string) => st === 'AttackPowerExcludeBoss' ? boss : st === 'AttackPowerToBoss' ? 0 : pu.get(st) ?? 0
  return new Map([...new Set([...pu.keys(), 'AttackPowerExcludeBoss'])].map(st => [st, (1 - w) * (pu.get(st) ?? 0) + w * hunt(st)]))
}
export const potName = (g: string) => POT_NAME[g] ?? g
export const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

export const gainText = (v: number) => v > 0.0005 ? `+${v.toFixed(v < 0.1 ? 3 : 2)}%` : '—'
export const pct = (p: number) => `${(p * 100).toFixed(p < 0.01 ? 2 : 1)}%`
export const TOPS = [0.01, 0.05, 0.1, 0.2]
/** 줄 가치 (보스전 딜 증가 %) */
export type LineWorth = (stat: string, v: number) => number
export const potSum = (lw: LineWorth, p?: GearPot) => p?.lines.reduce((t, l) => t + (l ? lw(l.stat, l.value) : 0), 0) ?? 0
/** 부위·등급별 한 번 돌린 결과 분포 → 현재 대비 전망. 효율 = 목표 상승 ÷ 평균 개수 */
/** 이 부위·등급 잠재 한 번 돌린 결과의 가치 분포 (세 줄 합) */
export const distOf = (lw: LineWorth, part: string, p: GearPot) =>
  sumDist((G.potential.byPart[part]?.[p.grade] ?? []).map(r => r.map(o => ({ w: lw(o.stat, disp(o.stat, o.raw)), p: o.p }))))
export function look(lw: LineWorth, part: string, p: GearPot, tp: number, w = potSum(lw, p)) {
  return cubeOutlook(distOf(lw, part, p), w, tp)
}

export function PotEditor({ title, part, pot, locked, onChange }: { title: string; part: string; pot?: GearPot; locked: string; onChange: (p: GearPot | undefined) => void }) {
  const rows = pot ? G.potential.byPart[part]?.[pot.grade] ?? [] : []
  return (
    <Field label={title}>
      <div className="stack" style={{ gap: 'var(--sp-1)' }}>
        {locked && !pot && <small className="hint">{locked}</small>}
        <Select value={pot?.grade ?? ''} aria-label={`${title} 등급`} style={pot ? gradeStyle(potName(pot.grade)) : undefined}
          onChange={e => onChange(e.target.value ? { grade: e.target.value, lines: pot?.lines ?? [null, null, null] } : undefined)}>
          <option value="">없음</option>
          {Object.keys(POT_NAME).map(g => <option key={g} value={g}>{POT_NAME[g]}</option>)}
        </Select>
        {pot && pot.lines.map((l, i) => {
          const opts = rows[i] ?? []
          const stats = [...new Set(opts.map(o => o.stat))]
          const values = opts.filter(o => o.stat === l?.stat).map(o => disp(o.stat, o.raw)).sort((a, b) => a - b)
          const set = (nl: GearLine | null) => onChange({ ...pot, lines: pot.lines.map((x, j) => j === i ? nl : x) })
          return (
            <div key={i} className="pot pot2">
              <Select value={l?.stat ?? ''} aria-label="옵션" onChange={e => {
                const vs = opts.filter(o => o.stat === e.target.value).map(o => disp(o.stat, o.raw))
                set(vs.length ? { stat: e.target.value, value: Math.max(...vs) } : null)
              }}>
                <option value="">없음</option>
                {stats.map(k => <option key={k} value={k}>{label(k)}</option>)}
              </Select>
              <Select value={l?.value ?? ''} disabled={values.length < 2} aria-label="수치" onChange={e => l && set({ ...l, value: +e.target.value })}>
                {!l && <option value="">—</option>}
                {l && !values.includes(l.value) && <option value={l.value}>{show(l.stat, l.value)}</option>}
                {l && values.map(v => <option key={v} value={v}>{show(l.stat, v)}</option>)}
              </Select>
            </div>
          )
        })}
      </div>
    </Field>
  )
}
