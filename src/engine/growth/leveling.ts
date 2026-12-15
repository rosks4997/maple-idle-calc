// 레벨업 계산. 자료: src/data/leveling-calc.json (scripts/slim-leveling.mjs), 근거·미확인: docs/leveling.md
import L from '../../data/leveling-calc.json'

export const LV = L as unknown as { levels: (number | null)[]; maxLevel: number; stages: Record<string, [number, number, number | null]>; dungeon: number[]
  offline: { perMin: number; maxH: number; specialAddH: number; minMin: number }; burningPerBooster: number }

/** level·pct(현재 레벨 진행 %)에서 경험치 exp를 더 얻으면 몇 레벨 몇 %인지 (남는 경험치는 다음 레벨로 넘어감) */
export function addExp(level: number, pct: number, exp: number) {
  let lv = level, cur = (LV.levels[lv] ?? 0) * pct / 100 + exp
  while (lv < LV.maxLevel && cur >= (LV.levels[lv] ?? Infinity)) { cur -= LV.levels[lv]!; lv++ }
  const need = LV.levels[lv]
  return { level: lv, pct: need ? cur / need * 100 : 0 }
}

/** level·pct에서 target 레벨 0%까지 남은 경험치 */
export function expTo(level: number, pct: number, target: number) {
  let t = -(LV.levels[level] ?? 0) * pct / 100
  for (let l = level; l < Math.min(target, LV.maxLevel); l++) t += LV.levels[l] ?? 0
  return Math.max(0, t)
}

/** 하루 획득량이 매일 같다고 보고 목표까지 레벨별 도달 일수 (오늘=0일째, 소수 = 그날 안의 몫) */
export function levelDays(level: number, pct: number, target: number, perDay: number) {
  const out: { level: number; days: number }[] = []
  if (perDay <= 0) return out
  for (let l = level + 1; l <= Math.min(target, LV.maxLevel); l++) out.push({ level: l, days: expTo(level, pct, l) / perDay })
  return out
}
