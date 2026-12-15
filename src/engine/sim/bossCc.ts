// 챕터 보스가 나에게 거는 기절·빙결 구간 (B05). 자료: src/data/boss-cc.json (Codex 정리), 보스 스킬은 chapter-bosses.json
// 보스 AI: 준비된 액티브 중 하나를 시전, 시전 시간 동안 다음 행동 없음 (DLL UpdateManualSkill·UsingSkillInfo)
// ponytail: 무작위 선택 대신 먼저 준비된 것부터(같으면 목록 순), 초기 쿨은 중앙값, 이동·사거리·기본 공격은 안 봄.
// 디버프 내성 표(StatGapValueTable.DebuffResist)가 없어 지속 감소 없음, 내 디버프 면역(썬콜·불독·비숍·동료)도 안 봄
import cc from '../../data/boss-cc.json'
import cb from '../../data/chapter-bosses.json'
import { avoidChance, type AvoidCurve } from './damage'

type Pat = { skillId: number; sourceSkillId?: number | null; durationMs: number; queueMs: number; tickMs?: number[] | null }
type Sk = { durationMs: number | null; coolTimeMs: number | null; initialMinCoolTimeMs: number | null; initialMaxCoolTimeMs: number | null }
const SK = cb.skills as unknown as Record<string, Sk>
const ST = cb.stages as unknown as Record<string, { skills: { active: number[] }; accuracy: number }>
const PAT = cc.stages as unknown as Record<string, { ccPatterns: Pat[] }>

/** [시작, 끝] 합집합. avoid = 내 회피 (보스 명중과 비교해 맞을 확률만큼 지속 기대값). jumpMs = 점프로 피함: 맞을 때마다 그 시간만 못 때림 */
export function bossCc(stage: string, T: number, avoid = 0, curve?: AvoidCurve, jumpMs?: number): [number, number][] {
  const pats = PAT[stage]?.ccPatterns
  if (!pats?.length) return []
  const hit = 1 - avoidChance(ST[stage].accuracy, avoid, curve)
  const acts = ST[stage].skills.active.filter(id => SK[id])
  const ready = new Map(acts.map(id => {
    const s = SK[id], lo = s.initialMinCoolTimeMs ?? 0, hi = s.initialMaxCoolTimeMs ?? lo
    return [id, hi > lo ? Math.floor((lo + hi) / 2) : lo]
  }))
  const out: [number, number][] = []
  let t = 0
  while (t < T) {
    const id = acts.reduce<number | null>((a, x) => ready.get(x)! <= t && (a == null || ready.get(x)! < ready.get(a)!) ? x : a, null)
    if (id == null) { t = Math.min(...ready.values()); continue }
    const s = SK[id]
    ready.set(id, t + (s.coolTimeMs ?? T))
    for (const p of pats) if ((p.sourceSkillId ?? p.skillId) === id) {
      for (const k of p.tickMs ?? [0]) { // 작업 틱마다 (여러 번 때리는 패턴)
        const at = t + k + p.queueMs, d = jumpMs ?? p.durationMs * hit
        if (at < T && d > 0) out.push([at, at + d])
      }
    }
    t += Math.max(1, s.durationMs ?? 0)
  }
  // 겹친 구간은 합침 (장판이 겹쳐도 행동 불능은 한 번)
  out.sort((a, b) => a[0] - b[0])
  return out.reduce<[number, number][]>((m, x) => { const l = m[m.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else m.push([...x]); return m }, [])
}
