import chapterBosses from '../../data/chapter-bosses.json'
import { Card, Fold } from '../../app/ui'
import { big } from './SimCharts'

// 보스 패턴 (src/data/chapter-bosses.json, Codex 정리). 피해 % = 보스 공격력 대비. 실제 AI 사용 순서·첫 피격 시각은 미확인
type BSkill = { actionName: string | null; triggerType: string | null; durationMs: number | null; coolTimeMs: number | null; initialMinCoolTimeMs: number | null; initialMaxCoolTimeMs: number | null
  connections: { kind: string; id: number }[]; damage: { coefficientRawLv1: number; hits: number; flags?: string[] }[]; raw?: { Operations?: ({ Type: string; Values?: unknown[]; DurationMs?: number } | null)[] } }
const CB = chapterBosses as unknown as { stages: Record<string, { attack: number; skills: { baseAttack: number; active: number[]; passive: number[] } }>; skills: Record<string, BSkill>; projectiles: Record<string, { SkillIndex: number[] }> }
const OPS: Record<string, string> = { Stun: '기절', State: '상태', ModStat: '스탯 변화', ModStatR: '스탯 변화', GetHealByMaxHpR: '회복', CreateShieldByMaxHpR: '보호막', SpawnCreatureByTarget: '소환', Frozen: '빙결', DashFromMyself: '돌진', GetDotR: '지속 피해', CreateProjectile: '투사체' }
export default function BossPattern({ stage }: { stage: string }) {
  const st = CB.stages[stage]
  if (!st) return null
  const sec = (ms: number | null) => ms == null ? '—' : `${+(ms / 1000).toFixed(1)}초`
  const rows = [['기본 공격', st.skills.baseAttack] as const, ...st.skills.active.map((id, i) => [`스킬 ${i + 1}`, id] as const), ...st.skills.passive.map(id => ['패시브', id] as const)].map(([kind, id]) => {
    const s = CB.skills[id]
    // 투사체로 때리는 스킬은 투사체의 피해 스킬까지
    const linked = (s?.connections ?? []).flatMap(c => c.kind === 'projectile' ? CB.projectiles[c.id]?.SkillIndex ?? [] : c.kind === 'skill' ? [c.id] : [])
    const dmg = [s, ...linked.map(x => CB.skills[x])].flatMap(x => x?.damage ?? [])
    const pct = dmg.reduce((a, d) => a + d.coefficientRawLv1 / 10 * d.hits, 0)
    const ops = [...new Set([s, ...linked.map(x => CB.skills[x])].flatMap(x => x?.raw?.Operations ?? []).flatMap(o => o && OPS[o.Type] ? [OPS[o.Type]] : []))]
    const warn = dmg.some(d => d.flags?.includes('ShowWarning'))
    return { kind, id, pct, ops, warn, s }
  })
  return (
    <Card title="보스 패턴" sub={`보스 공격력 ${big(st.attack)} · 1.5초마다 보스 데미지 +1%p (70초면 +46%p)`}>
      <Fold title={`스킬 ${rows.length}개 보기`}><div className="stack">
        {rows.map(r => (
          <div key={r.id} className="boss-skill">
            <b>{r.kind}{r.warn ? ' ⚠' : ''}</b>
            <span>{r.pct ? `공격력의 ${Math.round(r.pct).toLocaleString()}%` : r.kind === '패시브' ? '' : '피해 없음'}{r.ops.length ? ` · ${r.ops.join('·')}` : ''}</span>
            <small className="hint">{r.kind === '패시브' ? '전투 시작부터' : `첫 사용 ${r.s?.initialMinCoolTimeMs != null ? `${sec(r.s.initialMinCoolTimeMs)}~${sec(r.s.initialMaxCoolTimeMs)}` : '바로'} · 재사용 ${sec(r.s?.coolTimeMs ?? null)}`}</small>
          </div>
        ))}
        <small className="hint">⚠ = 경고 표시 · 피해 % = 보스 공격력 대비 합계 · 사용 순서는 미확인</small>
      </div></Fold>
    </Card>
  )
}
